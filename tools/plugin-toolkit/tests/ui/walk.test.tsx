import { fireEvent, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import type { FakeWorld } from "../../src/adapters/fake/demoWorld";
import type { RawRecording } from "../../src/core/recording";
import { currentLine, details, openProject, result, value } from "../support/openWindow";

const breakpoint = (line: number) => screen.getByRole("button", { name: `Haltepunkt in Zeile ${line}` });
const way = () => within(screen.getByRole("group", { name: "Weg durch den Lauf" }));
const callers = () =>
    within(screen.getByRole("group", { name: "Offene Aufrufe" }))
        .getAllByRole("button")
        .map((call) => call.textContent);

/** A run that begins at a line. Without one it begins where it crashes, or with the class itself. */
async function openRun(record: "Framework 2027" | "Service contract", line: number | null = null, helper?: string) {
    const opened = await openProject((world) => {
        if (helper) world.helper = helper;
    });
    if (line !== null) await opened.user.click(await screen.findByRole("button", { name: `Haltepunkt in Zeile ${line}` }));
    await opened.start(record);
    return opened;
}

test("a run that has ended is in view at the first breakpoint, and the next one too", async () => {
    const { click, start, user } = await openRun("Framework 2027", 14);
    expect(result().getByRole("heading", { name: /^Absturz in Zeile 16/ })).toBeVisible();
    expect(currentLine()).toContain("GetAttributeValue");
    await click("Haltepunkt in Zeile 14");
    await user.click(breakpoint(20));
    // The one in view stays where it is.
    expect(currentLine()).toContain("GetAttributeValue");
    await start("Service contract");
    expect(currentLine()).toContain('Entity("task")');
});

test("without a breakpoint on its way a run is in view where it has crashed", async () => {
    await openRun("Framework 2027", 27);
    expect(currentLine()).toContain("value.Value");
    // There is none to go to.
    expect(way().queryByRole("button", { name: /Haltepunkt/ })).toBeNull();
});

test("goes on like a debugger: to the next line, into a method, out of it, and back", async () => {
    const { user } = await openRun("Framework 2027", 14);
    expect(way().getByRole("button", { name: "Hinein" })).toBeDisabled();
    await user.keyboard("{F10}");
    expect(currentLine()).toContain("ReadLimit(service)");
    // Over the method and back again, without a look inside.
    await user.keyboard("{F10}");
    expect(currentLine()).toContain("value.Value");
    await user.keyboard("{Shift>}{F10}{/Shift}");
    expect(currentLine()).toContain("ReadLimit(service)");
    await user.keyboard("{F11}");
    expect(currentLine()).toContain("new QueryExpression");
    expect(value("query")).toContain("con_setting");
    await user.keyboard("{Shift>}{F11}{/Shift}");
    expect(currentLine()).toContain("value.Value");
    // The crash leaves the method.
    await user.keyboard("{F10}");
    expect(screen.getByRole("group", { name: "Code von PluginBase.cs" })).toBeVisible();
});

test("the buttons go the same ways as the keys, and end where the run does", async () => {
    const { click, user } = await openRun("Service contract", 15);
    await click("Hinein");
    expect(currentLine()).toContain("new QueryExpression");
    await click("Zurück");
    expect(currentLine()).toContain("ReadLimit(service)");
    await click("Hinein");
    await click("Heraus");
    expect(currentLine()).toContain("value.Value");
    for (let left = 40; left > 0 && !way().getByRole("button", { name: "Nächste Zeile" }).hasAttribute("disabled"); left--) await user.keyboard("{F10}");
    expect(way().getByRole("button", { name: "Nächste Zeile" })).toBeDisabled();
    expect(way().getByRole("button", { name: "Heraus" })).toBeDisabled();
    const last = currentLine();
    await user.keyboard("{F10}");
    expect(currentLine()).toBe(last);
});

test("goes to every time a line with a breakpoint has run, and says which one it is", async () => {
    const { click, user } = await openRun("Service contract", 20);
    expect(value("step")).toBe("1");
    expect(details().getByText("nach Zeile 20, 1. von 2 Malen")).toBeVisible();
    expect(way().getByRole("button", { name: "Voriger Haltepunkt" })).toBeDisabled();
    await user.keyboard("{F5}");
    expect(value("step")).toBe("2");
    expect(details().getByText("nach Zeile 20, 2. von 2 Malen")).toBeVisible();
    expect(way().getByRole("button", { name: "Nächster Haltepunkt" })).toBeDisabled();
    await user.keyboard("{Shift>}{F5}{/Shift}");
    expect(value("step")).toBe("1");
    await click("Nächster Haltepunkt");
    expect(value("step")).toBe("2");
});

test("shows through which methods the code came here, and what they held", async () => {
    const { click, user } = await openRun("Framework 2027", 33);
    expect(callers()).toEqual(["PluginBase.Execute:16", "ApproveOpportunity.Run:15", "ApproveOpportunity.ReadLimit:33"]);
    expect(details().queryByText("deal")).toBeNull();
    await click("ApproveOpportunity.Run:15");
    expect(currentLine()).toContain("ReadLimit(service)");
    expect(value("deal")).toContain("Framework 2027");
    await user.keyboard("{F11}");
    expect(callers()).toHaveLength(3);
});

test("the slider goes to any moment of the run", async () => {
    await openRun("Service contract");
    fireEvent.change(screen.getByRole("slider", { name: "Weg durch den Lauf" }), { target: { value: "0" } });
    expect(way().getByText(/^Schritt 1\//)).toBeVisible();
    expect(way().getByRole("button", { name: "Zurück" })).toBeDisabled();
});

test("with a helper from before only the calling methods are missing, and the tool says so", async () => {
    const { click, user } = await openRun("Framework 2027", 14, "1.0.0.12");
    expect(screen.queryByRole("group", { name: "Offene Aufrufe" })).toBeNull();
    await user.keyboard("{F10}{F11}");
    expect(currentLine()).toContain("new QueryExpression");
    await user.keyboard("{Shift>}{F11}{/Shift}");
    expect(currentLine()).toContain("value.Value");
    await click("Offene Aufrufe mit dem neuen Helfer sehen");
    expect(await screen.findByRole("button", { name: "Helfer aktualisieren" })).toBeVisible();
});

test("a breakpoint counts although the build spells the path in another way than the disk", async () => {
    const { user, start } = await openProject((world) => {
        for (const run of world.runs) run.recording = run.recording.replaceAll("C:\\\\Source", "c:\\\\source");
        for (const [path, file] of [...world.files]) world.files.set(path.replace("C:\\Source", "c:\\source"), file);
    });
    await user.click(await screen.findByRole("button", { name: "Haltepunkt in Zeile 14" }));
    await start("Framework 2027");
    expect(currentLine()).toContain("GetAttributeValue");
    expect(breakpoint(14)).toHaveAttribute("aria-pressed", "true");
    await user.click(breakpoint(14));
    expect(breakpoint(14)).toHaveAttribute("aria-pressed", "false");
});

test("beside the code stands what the round of the loop in view has done", async () => {
    const { user } = await openRun("Service contract", 18);
    const task = () => screen.getAllByRole("listitem").find((line) => line.textContent.startsWith("20"))?.textContent;
    expect(value("step")).toBe("1");
    expect(task()).toMatch(/Create task, 117 ms$/);
    await user.keyboard("{F5}");
    expect(value("step")).toBe("2");
    expect(task()).toMatch(/Create task, 41 ms$/);
    // The loop ends here, without another round.
    await user.keyboard("{F5}");
    expect(value("step")).toBe("3");
    expect(task()).toMatch(/in diesem Durchlauf nicht gelaufen$/);
    await user.keyboard("{F10}");
    expect(task()).toMatch(/Create task, 41 ms$/);
});

/** Another build of ApproveOpportunity, with two more lines above line 13. */
function moveLines(world: FakeWorld) {
    const path = [...world.files.keys()].find((each) => each.endsWith("\\ApproveOpportunity.cs"))!;
    const file = world.files.get(path)!;
    const lines = file.text.split("\n");
    lines.splice(12, 0, "            // Two", "            // more lines");
    world.files.set(path, { ...file, text: lines.join("\n") });
    const recording = JSON.parse(world.runs[1]!.recording) as RawRecording;
    const own = recording.methods.findIndex((each) => each.name === "ApproveOpportunity.Run");
    const frame = recording.events.find((event) => event[0] === "e" && event[2] === own)![1];
    const move = (line: number) => (line > 12 ? line + 2 : line);
    recording.methods[own]!.lines = recording.methods[own]!.lines!.map(move);
    for (const event of recording.events) if (event[0] === "l" && event[1] === frame) event[2] = move(event[2]);
    world.runs[1]!.recording = JSON.stringify(recording);
    /** The code is newer than the build until then. */
    return {
        save: () => world.files.set(path, { ...world.files.get(path)!, changedAt: Date.now() + 60_000 }),
        build: () => world.files.set(path, { ...world.files.get(path)!, changedAt: file.changedAt }),
    };
}

test("a breakpoint stays at its statement when the next build has moved it", async () => {
    const { user, run, world } = await openRun("Service contract", 20);
    moveLines(world);
    await run();
    expect(currentLine()).toContain('Entity("task")');
    expect(screen.getByText("nach Zeile 22, 1. von 2 Malen", { exact: false })).toBeVisible();
    expect(breakpoint(22)).toHaveAttribute("aria-pressed", "true");
    expect(breakpoint(20)).toHaveAttribute("aria-pressed", "false");
    await user.click(breakpoint(22));
    expect(way().queryByRole("button", { name: /Haltepunkt/ })).toBeNull();
});

test("one click takes away two breakpoints that a build has brought together", async () => {
    const { user, start, world } = await openProject();
    await user.click(await screen.findByRole("button", { name: "Haltepunkt in Zeile 20" }));
    const code = moveLines(world);
    code.save();
    fireEvent.focus(window);
    await screen.findByText(/nach dem Build geändert/);
    // Before the build the first one keeps its number.
    await user.click(breakpoint(22));
    code.build();
    await start("Service contract");
    expect(breakpoint(22)).toHaveAttribute("aria-pressed", "true");
    await user.click(breakpoint(22));
    expect(breakpoint(22)).toHaveAttribute("aria-pressed", "false");
});
