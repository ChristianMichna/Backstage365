/** After a build in Visual Studio the window shows the new code, also before anything has run with it. */
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { correct, ROOT, type FakeWorld } from "../../src/adapters/fake/demoWorld";
import { currentLine, openProject, result, runs } from "../support/openWindow";

const CORRECTED = /\(value\?\.Value \?\? 0\) > limit/;
const code = () => within(screen.getByRole("group", { name: "Code von ApproveOpportunity.cs" }));
const header = () => within(screen.getByRole("banner"));

const addProject = (world: FakeWorld) => {
    world.files.set("C:\\Source\\Contoso\\Service\\Contoso.Service.csproj", { text: "Microsoft.CrmSdk.CoreAssemblies", changedAt: 1 });
    world.files.set("C:\\Source\\Contoso\\Service\\bin\\Debug\\net462\\Contoso.Service.dll", { text: "Contoso.Service", changedAt: 1 });
    world.classes["Contoso.Service"] = ["Contoso.Service.CloseCase"];
};

test("one click loads the new build and shows its code, with the breakpoints and without a run", async () => {
    const { start, click, run, user, world } = await openProject();
    await user.click(await screen.findByRole("button", { name: "Haltepunkt in Zeile 16" }));
    await start("Framework 2027");
    expect(code().queryByText(CORRECTED)).toBeNull();
    const asked = world.asked.length;

    correct(world);
    await click("Aktualisieren");
    expect(await header().findByText("Neuer Build geladen")).toBeVisible();
    expect(await screen.findByText(CORRECTED)).toBeVisible();
    expect(result().getByRole("heading", { name: /^Noch kein Lauf mit dem Build von \d\d:\d\d$/ })).toBeVisible();
    expect(screen.getByRole("button", { name: "Haltepunkt in Zeile 16" })).toHaveAttribute("aria-pressed", "true");
    expect(currentLine()).toBeUndefined();
    expect(world.asked).toHaveLength(asked);

    // The inputs are still there.
    await run();
    expect(result().getByRole("heading", { name: "Ohne Fehler durchgelaufen" })).toBeVisible();
    expect(header().queryByText("Neuer Build geladen")).toBeNull();
});

test("a new build that the window finds by itself is announced above the old run", async () => {
    const { start, click, user, world } = await openProject();
    await start("Framework 2027");
    correct(world);
    fireEvent.focus(window);
    expect(await screen.findByText(/^Es gibt einen neuen Build von \d\d:\d\d\./)).toBeVisible();
    // Nothing moves under the eyes of the user.
    expect(result().getByRole("heading", { name: /^Absturz in Zeile 16/ })).toBeVisible();
    await click("Neuen Code zeigen");
    expect(await screen.findByText(CORRECTED)).toBeVisible();
    expect(screen.queryByText(/^Es gibt einen neuen Build/)).toBeNull();
    // The button is gone, so who uses the keyboard goes on at the title.
    expect(result().getByRole("heading", { name: /^Noch kein Lauf mit dem Build/ })).toHaveFocus();

    // The run is still there, and there is a way back from it.
    await click("Frühere Läufe");
    await user.click(runs()[0]!);
    expect(result().getByRole("heading", { name: /^Absturz in Zeile 16/ })).toBeVisible();
    await click("Neuen Code zeigen");
    expect(await screen.findByText(CORRECTED)).toBeVisible();
});

test("the old run does not come back with its class", async () => {
    const { start, click, choose, world } = await openProject();
    await start("Framework 2027");
    correct(world);
    await click("Aktualisieren");
    await screen.findByText(CORRECTED);
    await choose(/^PlanVisit/);
    await choose(/^ApproveOpportunity/);
    expect(await screen.findByText(CORRECTED)).toBeVisible();
    expect(result().getByRole("heading", { name: /^Noch kein Lauf mit dem Build/ })).toBeVisible();
});

test("says when there is nothing new, and why the own change is missing", async () => {
    const { start, click, world } = await openProject();
    await start("Framework 2027");
    await click("Aktualisieren");
    expect(await header().findByText("Das ist der neueste Build")).toBeVisible();
    expect(result().getByRole("heading", { name: /^Absturz in Zeile 16/ })).toBeVisible();

    world.files.get(`${ROOT}\\Sales\\ApproveOpportunity.cs`)!.changedAt = Date.now();
    await click("Aktualisieren");
    expect(await header().findByText("Geändert, aber noch nicht gebaut: ApproveOpportunity.cs")).toBeVisible();
});

test("a look that finds nothing new leaves a comparison open", async () => {
    const { start, compare, click } = await openProject();
    await start("Service contract");
    await start("Service contract");
    await compare();
    await click("Aktualisieren");
    expect(await header().findByText("Das ist der neueste Build")).toBeVisible();
    expect(screen.getByRole("button", { name: "Zurück zum Lauf" })).toBeVisible();
});

test("what came of a look stays with its project", async () => {
    const { click, world } = await openProject(addProject, "Contoso.Sales");
    for (const path of [...world.files.keys()]) if (path.endsWith("Contoso.Sales.dll")) world.files.delete(path);
    await click("Aktualisieren");
    expect(await screen.findByText("Der Build ließ sich nicht laden")).toBeVisible();
    await click(/^Contoso\.Sales\.dll/);
    await click(/^Contoso\.Service/);
    await click("Weiter");
    expect(await screen.findByRole("heading", { name: "CloseCase" })).toBeVisible();
    expect(screen.queryByText("Der Build ließ sich nicht laden")).toBeNull();
});

type Opened = Awaited<ReturnType<typeof openProject>>;

const goTo = async ({ click }: Opened, project: string) => {
    await click(/^Contoso\.\w+\.dll/);
    await click(new RegExp(`^${project}`));
    await click("Weiter");
};

const hold = () => {
    let goOn = () => {};
    const held = new Promise<void>((resolve) => (goOn = resolve));
    return { held, goOn: () => act(() => Promise.resolve(goOn())) };
};

test("a look that ends after the user has gone to another project leaves nothing behind", async () => {
    const opened = await openProject(addProject, "Contoso.Sales");
    const { click, host, world } = opened;
    correct(world);
    const { execute } = host.actions;
    const { held, goOn } = hold();
    host.actions.execute = (...order) => held.then(() => execute(...order));
    await click("Aktualisieren");
    expect(await header().findByText("Lädt …")).toBeVisible();
    // The other project is not ready either until then.
    await click(/^Contoso\.Sales\.dll/);
    await click(/^Contoso\.Service/);
    await goOn();
    await click("Weiter");
    expect(await screen.findByRole("heading", { name: "CloseCase" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Aktualisieren" })).toBeEnabled();
    await goTo(opened, "Contoso.Sales");
    expect(await screen.findByRole("heading", { name: "ApproveOpportunity" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Aktualisieren" })).toBeEnabled();
    expect(header().queryByText("Lädt …")).toBeNull();
});

/** The user looks for a build of one project, and goes to the other one while the tool still looks at the source files. */
async function leaveWhileLooking() {
    const opened = await openProject((world) => {
        addProject(world);
        world.files.set("C:\\Source\\Contoso\\Service\\CloseCase.cs", { text: "class CloseCase { }", changedAt: 1 });
    }, "Contoso.Sales");
    await opened.start("Framework 2027");
    await goTo(opened, "Contoso.Service");
    await screen.findByRole("heading", { name: "CloseCase" });
    const changedAt = opened.host.files.changedAt.bind(opened.host.files);
    const { held, goOn } = hold();
    let isLooking = false;
    opened.host.files.changedAt = (path) => {
        if (!path.endsWith("CloseCase.cs")) return changedAt(path);
        isLooking = true;
        return held.then(() => changedAt(path));
    };
    await opened.click("Aktualisieren");
    await waitFor(() => expect(isLooking).toBe(true));
    await goTo(opened, "Contoso.Sales");
    await screen.findByRole("heading", { name: "ApproveOpportunity" });
    return { ...opened, goOn };
}

test("a late look does not put aside the run of another project", async () => {
    const { world, goOn } = await leaveWhileLooking();
    correct(world);
    fireEvent.focus(window);
    await screen.findByText(/^Es gibt einen neuen Build/);
    await goOn();
    expect(result().getByRole("heading", { name: /^Absturz in Zeile 16/ })).toBeVisible();
});

test("a late look does not take away what another project was told", async () => {
    const { click, goOn } = await leaveWhileLooking();
    await click("Aktualisieren");
    expect(await header().findByText("Das ist der neueste Build")).toBeVisible();
    await goOn();
    expect(header().getByText("Das ist der neueste Build")).toBeVisible();
});

test("calls a build new until the user has seen its code", async () => {
    const { start, run, click, user, world } = await openProject();
    await start("Framework 2027");
    correct(world);
    fireEvent.focus(window);
    await screen.findByText(/^Es gibt einen neuen Build/);
    await click("Aktualisieren");
    expect(await header().findByText("Neuer Build geladen")).toBeVisible();

    await run();
    await click("Frühere Läufe");
    await user.click(runs()[1]!);
    expect(result().getByRole("heading", { name: /^Absturz in Zeile 16/ })).toBeVisible();
    await click("Aktualisieren");
    expect(await header().findByText("Das ist der neueste Build")).toBeVisible();
    expect(result().getByRole("heading", { name: "Ohne Fehler durchgelaufen" })).toBeVisible();
});

test("still warns that data may have been written", async () => {
    const { pickRecord, click, user, host, world } = await openProject();
    await pickRecord("Target", "Framework 2027");
    await user.click(screen.getByRole("checkbox", { name: "Daten behalten" }));
    await user.click(screen.getByRole("checkbox", { name: /dauerhaft/ }));
    const { execute } = host.actions;
    host.actions.execute = () => Promise.reject(new Error("The connection was lost"));
    await click("Ausführen und Daten behalten");
    expect(await screen.findByText(/können seine Daten in der Umgebung sein/)).toBeVisible();
    host.actions.execute = execute;
    correct(world);
    await click("Aktualisieren");
    expect(await header().findByText("Neuer Build geladen")).toBeVisible();
    expect(screen.getByText(/können seine Daten in der Umgebung sein/)).toBeVisible();
});

test("a look in one class does not hide why another one did not run", async () => {
    const { pickRecord, choose, click, host, world } = await openProject();
    await pickRecord("Target", "Framework 2027");
    const { execute } = host.actions;
    host.actions.execute = () => Promise.reject(new Error("The sandbox is busy"));
    await click("Starten");
    expect(await screen.findByText("The sandbox is busy")).toBeVisible();
    host.actions.execute = execute;
    await choose(/^PlanVisit/);
    correct(world);
    await click("Aktualisieren");
    expect(await header().findByText("Neuer Build geladen")).toBeVisible();
    await choose(/^ApproveOpportunity/);
    expect(screen.getByText("The sandbox is busy")).toBeVisible();
});

test("also looks for what has been registered since", async () => {
    const { click, world } = await openProject();
    world.customApis[0]!.uniquename = "con_Approve";
    await click("Aktualisieren");
    expect(await screen.findByText(/Custom API con_Approve\./)).toBeVisible();
});

test("keeps why this build did not run", async () => {
    const { pickRecord, click, host } = await openProject();
    await pickRecord("Target", "Framework 2027");
    host.actions.execute = () => Promise.reject(new Error("The sandbox is busy"));
    await click("Starten");
    expect(await screen.findByText("The sandbox is busy")).toBeVisible();
    await click("Aktualisieren");
    expect(await header().findByText("Das ist der neueste Build")).toBeVisible();
    expect(screen.getByText("The sandbox is busy")).toBeVisible();
});

test("a start that found no build is forgotten once there is one", async () => {
    const { pickRecord, click, world } = await openProject();
    const built = [...world.files].filter(([path]) => path.includes("\\bin\\"));
    for (const [path] of built) world.files.delete(path);
    await pickRecord("Target", "Framework 2027");
    await click("Starten");
    expect(await screen.findByText(/^Dieses Projekt hat keinen Build/)).toBeVisible();
    for (const [path, file] of built) world.files.set(path, file);
    await click("Aktualisieren");
    await waitFor(() => expect(screen.queryByText(/^Dieses Projekt hat keinen Build/)).toBeNull());
});

test("keeps what is in view while there is no build to load", async () => {
    const { start, click, world } = await openProject();
    await start("Framework 2027");
    const built = [...world.files].filter(([path]) => path.includes("\\bin\\"));
    for (const [path] of built) world.files.delete(path);
    await click("Aktualisieren");
    expect(await screen.findByText(/^Dieses Projekt hat keinen Build/)).toBeVisible();
    expect(result().getByRole("heading", { name: /^Absturz in Zeile 16/ })).toBeVisible();

    for (const [path, file] of built) world.files.set(path, file);
    correct(world);
    await click("Aktualisieren");
    expect(await screen.findByText(CORRECTED)).toBeVisible();
    await waitFor(() => expect(screen.queryByText(/^Dieses Projekt hat keinen Build/)).toBeNull());
});
