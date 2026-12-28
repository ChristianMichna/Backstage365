import { act, fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import type { FakeWorld } from "../../src/adapters/fake/fakeDataverseClient";
import { bar, openWindow, type, undo } from "../support/openWindow";
import { BUSY } from "../support/publishing";

type Window = Awaited<ReturnType<typeof openWindow>>;
const click = async ({ user }: Window, name: string | RegExp) => user.click(await screen.findByRole("button", { name }));
const heading = (name: string | RegExp) => screen.findByRole("heading", { level: 1, name });
const region = (name: string) => within(screen.getByRole("region", { name }));
const rowsOf = (part: string) =>
    within(screen.getByRole("table", { name: part }))
        .getAllByRole("row")
        .map((row) =>
            within(row)
                .getAllByRole("cell")
                .map((cell) => cell.textContent.trim()),
        );
const LABEL_PART = "LocLabel cmdkit.lab.R1.Label";

/** The window with a new label for the first button. */
async function renamed(change?: (world: FakeWorld) => void) {
    const window = await openWindow(/^Formular/, change);
    await type(window.user, "Beschriftung", "Uno & <Zwei>{Enter}");
    return window;
}
const send = async (window: Window) => {
    await click(window, /^Prüfen und veröffentlichen/);
    await click(window, "In Contoso veröffentlichen");
};
/** Somebody else changes a text in the environment. */
const meddle = ({ world }: Window, id: string, from: string, to: string) => {
    const row = world.tables.ribbondiffs!.find(({ diffid }) => diffid === id)!;
    row.rdx = String(row.rdx).replace(from, to);
};

describe("before the publish", () => {
    it("shows the changes in words and in the XML", async () => {
        const window = await renamed();
        await click(window, "Prüfen und veröffentlichen 1");
        expect(await heading("1 Änderung")).toBeVisible();
        expect(screen.getByRole("button", { name: /^Uno & <Zwei>/ })).toHaveTextContent(
            "Beschriftung, Tooltip-Titel, Tooltip-Beschreibung: „Eins & <Zwei>“ ist jetzt „Uno & <Zwei>“",
        );
        const lines = rowsOf(LABEL_PART);
        expect(lines).toHaveLength(5);
        const [oldNumber, oldText, newNumber, newText] = lines[2]!;
        expect(oldNumber).toMatch(/^\d+−$/);
        expect(newNumber).toMatch(/^\d+\+$/);
        expect(oldText).toBe('<Title description="Eins &amp; &lt;Zwei&gt;" languagecode="1033" />');
        expect(newText).toBe('<Title description="Uno &amp; &lt;Zwei&gt;" languagecode="1033" />');
        await click(window, "Untereinander");
        expect(rowsOf(LABEL_PART).map(([, text]) => text)).toEqual([
            '<LocLabel Id="cmdkit.lab.R1.Label">',
            "<Titles>",
            oldText,
            newText,
            "</Titles>",
            "</LocLabel>",
        ]);
        expect(region("Geprüft").getByText("Alle Verweise sind vorhanden")).toBeVisible();
    });

    it("says how much of the XML has not changed, and shows all of it", async () => {
        const window = await renamed();
        await click(window, "Prüfen und veröffentlichen 1");
        const rows = () =>
            screen.getAllByRole<HTMLTableElement>("table").map((table) => [...table.rows].map((row) => [...row.cells].map((cell) => cell.textContent)));
        const hidden = Number.parseInt((await screen.findByText(/^\d+ unveränderte Zeilen ausgeblendet$/)).textContent);
        const shown = rows().flat().length;
        const scroll = vi.spyOn(Element.prototype, "scrollIntoView");
        await click(window, "Ganzes XML");
        expect(scroll.mock.contexts[0]).toHaveTextContent("Uno &amp; &lt;Zwei&gt;");
        expect(screen.queryByText(/ausgeblendet$/)).toBeNull();
        expect(rows().flat()).toHaveLength(hidden + shown);
        const lines = rows()[0]!;
        expect(lines.map(([number]) => Number.parseInt(number!))).toEqual(lines.map((_, index) => index + 1));
        // The label and the tooltip.
        expect(lines.filter(([number]) => number!.endsWith("−"))).toHaveLength(2);
        expect(lines[0]).toEqual(["1", "<RibbonDiffXml>", "1", "<RibbonDiffXml>"]);
        // The list of changes still leads to the change.
        await click(window, /^Uno & <Zwei>/);
        expect(document.activeElement).toHaveTextContent("Uno &amp; &lt;Zwei&gt;");
        await click(window, "Nur Änderungen");
        expect(rowsOf(LABEL_PART)).toHaveLength(5);
    });

    it("shows both states below each other where two columns do not fit, and offers nothing else", async () => {
        onTestFinished(() => void vi.unstubAllGlobals());
        let resizeTo: (width: number) => void = () => {};
        vi.stubGlobal(
            "ResizeObserver",
            class {
                constructor(onResize: (entries: unknown[]) => void) {
                    resizeTo = (width) => act(() => onResize([{ contentRect: { width } }]));
                }
                observe() {}
                disconnect() {}
            },
        );
        const window = await renamed();
        await click(window, "Prüfen und veröffentlichen 1");
        const isOffered = () => screen.queryByRole("button", { name: "Nebeneinander" }) !== null;
        expect(isOffered()).toBe(true);
        resizeTo(590);
        expect(isOffered()).toBe(false);
        expect(rowsOf(LABEL_PART)).toHaveLength(6);
        // The scrollbar that has gone with the second column must not bring it back.
        resizeTo(605);
        expect(isOffered()).toBe(false);
        resizeTo(660);
        expect(isOffered()).toBe(true);
    });

    it("shows modern buttons apart from the whole XML, because they are no part of it", async () => {
        const window = await openWindow(/^Formular/);
        await click(window, "Neuer Button");
        await window.user.keyboard("Freigeben{Enter}");
        await click(window, "Prüfen und veröffentlichen 1");
        await click(window, "Ganzes XML");
        expect(screen.getByRole("table", { name: "RibbonDiffXml" })).not.toHaveTextContent("Freigeben");
        expect(screen.getByRole("heading", { name: "Moderne Buttons (nicht im RibbonDiffXml)" })).toBeVisible();
        expect(screen.getByRole("table", { name: "Moderne Buttons (nicht im RibbonDiffXml)" })).toHaveTextContent("Freigeben");
    });

    it("names a new button that does nothing yet, and lets the user discard everything and take that back", async () => {
        const window = await openWindow(/^Formular/);
        expect(screen.getByRole("button", { name: "Prüfen und veröffentlichen" })).toBeDisabled();
        await click(window, "Neuer Button");
        await window.user.keyboard("Freigeben{Enter}");
        await click(window, "Prüfen und veröffentlichen 1");
        expect(region("Geprüft").getByText("„Freigeben“: noch keine Aktion")).toBeVisible();
        await click(window, "Alles verwerfen");
        expect(screen.getByText(/^Es gibt nichts zu veröffentlichen/)).toBeVisible();
        expect(screen.getByRole("button", { name: "In Contoso veröffentlichen" })).toBeDisabled();
        await click(window, "Zurück zum Entwurf");
        await screen.findByRole("group", { name: "Leiste" });
        expect(bar()).not.toContain("Freigeben");
        await window.user.click(undo());
        expect(bar()).toContain("Freigeben");
    });

    it("lets the user take one change back and keep the others", async () => {
        const window = await renamed();
        await window.user.click(within(screen.getByRole("article", { name: "Drei" })).getAllByRole("button")[0]!);
        await window.user.keyboard("{Delete}");
        await click(window, "Prüfen und veröffentlichen 2");
        await click(window, "Zurücknehmen: Drei");
        expect(await heading("1 Änderung")).toBeVisible();
        expect(screen.queryByRole("button", { name: "Zurücknehmen: Drei" })).toBeNull();
        expect(screen.getByRole("button", { name: /^Uno/ })).toBeVisible();
        await click(window, "Zurück zum Entwurf");
        expect(await screen.findByRole("article", { name: "Drei" })).toBeVisible();
    });

    it("does not take the next change back with the second half of a double click", async () => {
        const window = await renamed();
        await window.user.click(within(screen.getByRole("article", { name: "Drei" })).getAllByRole("button")[0]!);
        await window.user.keyboard("{Delete}");
        await click(window, "Prüfen und veröffentlichen 2");
        await click(window, "Zurücknehmen: Drei");
        // The list has closed up, so the pointer is over the next one.
        fireEvent.click(await screen.findByRole("button", { name: /^Zurücknehmen: Uno/ }), { detail: 2 });
        expect(await heading("1 Änderung")).toBeVisible();
    });

    it("counts only what the user has done, not the buttons that make room for it", async () => {
        const window = await openWindow(/^Formular/);
        await window.user.click(within(screen.getByRole("article", { name: "F1" })).getAllByRole("button")[0]!);
        await click(window, "Neuer Button");
        await window.user.keyboard("Freigeben{Enter}");
        await click(window, "Prüfen und veröffentlichen 1");
        expect(await heading("1 Änderung")).toBeVisible();
        expect(screen.getByText(/^15 weitere Buttons bekommen nur eine neue Nummer/)).toBeVisible();
        await click(window, "Zurücknehmen: Freigeben");
        expect(await screen.findByText(/^Es gibt nichts zu veröffentlichen/)).toBeVisible();
    });

    it("says why nothing can be sent while the connection is not known, and asks again", async () => {
        const window = await openWindow(/^Formular/, undefined, () => Promise.reject(new Error("no connection")));
        await type(window.user, "Beschriftung", "Uno{Enter}");
        await click(window, "Prüfen und veröffentlichen 1");
        expect(screen.getByRole("alert")).toHaveTextContent("Das Tool weiß nicht, mit welcher Umgebung es verbunden ist.");
        expect(screen.getByRole("button", { name: "Veröffentlichen" })).toBeDisabled();
        await click(window, "Nochmal versuchen");
        expect(await screen.findByRole("button", { name: "In Contoso veröffentlichen" })).toBeEnabled();
        expect(screen.queryByRole("alert")).toBeNull();
    });

    it("does not let a broken ribbon out, whoever broke it", async () => {
        const window = await renamed((world) => {
            const row = world.tables.ribbondiffs!.find(({ diffid }) => diffid === "cmdkit.lab.R3.CustomAction")!;
            row.rdx = String(row.rdx).replace("cmdkit.lab.R3.Command", "cmdkit.lab.Gone");
        });
        await click(window, "Prüfen und veröffentlichen 1");
        const problems = region("Geprüft");
        expect(problems.getByText(/Drei \(CustomAction\)/)).toHaveTextContent("Den Command „cmdkit.lab.Gone“ gibt es nicht.");
        expect(problems.queryByText("Alle Verweise sind vorhanden")).toBeNull();
        expect(screen.getByRole("button", { name: "In Contoso veröffentlichen" })).toBeDisabled();
    });
});

describe("after the publish", () => {
    it("says that everything has arrived, and offers the way back", async () => {
        const window = await renamed();
        await send(window);
        expect(await heading(/^Veröffentlicht, nach .+ s$/)).toHaveFocus();
        expect(screen.getAllByRole("listitem").map((step) => step.textContent)).toHaveLength(6);
        for (const place of ["Umgebung", "Solution", "App"]) expect(screen.getByRole("region", { name: place })).toBeVisible();
        expect(region("App").getByText("Die Leiste enthält alle deine Änderungen.")).toBeVisible();
        expect(screen.queryByRole("button", { name: "Nochmal versuchen" })).toBeNull();

        await click(window, "Veröffentlichung zurücknehmen");
        expect(await heading("1 Änderung")).toBeVisible();
        expect(screen.getByRole("button", { name: /^Eins & <Zwei>/ })).toHaveTextContent("„Uno & <Zwei>“ ist jetzt „Eins & <Zwei>“");
        await vi.waitFor(() => expect(screen.getByRole("button", { name: "In Contoso veröffentlichen" })).toBeEnabled());
        await click(window, "In Contoso veröffentlichen");
        expect(await heading(/^Veröffentlicht, nach/)).toBeVisible();
        await click(window, "Weiterarbeiten");
        expect(await screen.findByRole("button", { name: "Prüfen und veröffentlichen" })).toBeDisabled();
        await screen.findByRole("group", { name: "Leiste" });
        expect(bar()).toContain("Eins & <Zwei>");
    });

    it("never calls it a success when the app does not show it, and says what is missing where", async () => {
        const window = await renamed((world) => (world.appRefreshes = false));
        await send(window);
        expect(await heading("Veröffentlicht, aber in der App nicht bestätigt")).toBeVisible();
        expect(region("Umgebung").getByText("Der veröffentlichte Stand ist gleich deinem Entwurf.")).toBeVisible();
        expect(region("App").getByText("cmdkit.lab.R1.Label (LocLabel)")).toBeVisible();
        window.world.appRefreshes = true;
        await click(window, "Nochmal versuchen");
        expect(await heading(/^Veröffentlicht, nach/)).toBeVisible();
    });

    it("says what went wrong, and keeps the draft", async () => {
        const window = await renamed();
        const execute = vi.spyOn(window.fake.actions, "execute").mockRejectedValue(new Error("The import was refused."));
        await send(window);
        expect(await heading("Das Veröffentlichen hat nicht geklappt")).toBeVisible();
        expect(screen.getByRole("alert")).toHaveTextContent("The import was refused.");
        execute.mockRestore();
        await click(window, "Zurück zum Entwurf");
        expect(await screen.findByRole("button", { name: "Prüfen und veröffentlichen 1" })).toBeEnabled();
    });

    it("lets the user go on working, and calls them back to the result", async () => {
        const window = await renamed();
        window.world.tables.solutions!.push({ solutionid: "helper", uniquename: "cmdkit_transport", ismanaged: false });
        const { actions } = window.fake;
        vi.spyOn(actions, "remove").mockRejectedValueOnce(new Error(BUSY));
        await click(window, "Einstellungen");
        await click(window, "Hilfs-Solution entfernen");
        expect(await screen.findByRole("button", { name: "Nochmal versuchen" })).toBeVisible();
        await click(window, "Fertig");
        const execute = actions.execute.bind(actions);
        let release = () => {};
        const held = new Promise<void>((resolve) => (release = resolve));
        vi.spyOn(actions, "execute").mockImplementation((name, parameters) => held.then(() => execute(name, parameters)));
        await send(window);
        expect(await heading("Wird in Contoso veröffentlicht")).toBeVisible();
        await click(window, "Weiterarbeiten");
        expect(await screen.findByRole("button", { name: "Wird veröffentlicht …" })).toBeVisible();
        await type(window.user, "Tooltip-Titel", "Neu{Enter}");
        // The publish needs its helper solution.
        await click(window, "Einstellungen");
        expect(await screen.findByRole("button", { name: "Hilfs-Solution entfernen" })).toBeDisabled();
        expect(screen.queryByRole("button", { name: "Nochmal versuchen" })).toBeNull();
        release();
        await click(window, "Ergebnis ansehen");
        expect(await heading(/^Veröffentlicht, nach/)).toBeVisible();
        await click(window, "Weiterarbeiten");
        expect(await screen.findByRole("button", { name: "Prüfen und veröffentlichen 1" })).toBeEnabled();
    });

    it("says where to publish modern buttons when this ToolBox cannot send them all at once", async () => {
        const window = await openWindow(/^Formular/, () => {});
        window.fake.actions.transact = null;
        await window.user.click(within(screen.getByRole("region", { name: "Eigene Buttons" })).getByRole("button", { name: /^Modern M1/ }));
        await type(window.user, "Beschriftung", "Uno{Enter}");
        await send(window);
        expect(await screen.findByRole("alert")).toHaveTextContent(/Nichts wurde gesendet\. Veröffentliche in der Desktop-App der Power Platform ToolBox\./);
    });

    it("says so when Dataverse is busy with another solution", async () => {
        const window = await renamed();
        vi.spyOn(window.fake.actions, "execute").mockRejectedValue(new Error(BUSY));
        await send(window);
        expect(await screen.findByRole("alert")).toHaveTextContent(
            `Dataverse installiert oder entfernt gerade eine andere Solution und nimmt solange keine zweite an. Versuch es in einer Minute nochmal.${BUSY}`,
        );
        expect(screen.getByRole("button", { name: "Nochmal versuchen" })).toBeVisible();
    });
});

describe("when somebody else has published", () => {
    it("shows what they have changed, and puts the own changes on top", async () => {
        const window = await renamed();
        meddle(window, "cmdkit.lab.R3.Label", "Drei", "Tre");
        await send(window);
        expect(await heading("Nichts gesendet: Jemand anderes hat veröffentlicht")).toBeVisible();
        expect(rowsOf("LocLabel cmdkit.lab.R3.Label")[2]![3]).toContain('description="Tre"');
        await click(window, "Meine Änderungen daraufsetzen");
        // The user sees what goes out now, and can send it at once.
        expect(await heading("1 Änderung")).toBeVisible();
        expect(screen.getByRole("button", { name: "In Contoso veröffentlichen" })).toBeVisible();
        await click(window, "Zurück zum Entwurf");
        await screen.findByRole("group", { name: "Leiste" });
        await vi.waitFor(() => expect(screen.getByRole("article", { name: "Tre" })).toBeVisible());
        expect(screen.getByRole("article", { name: "Uno & <Zwei>" })).toBeVisible();
        expect(screen.getByRole("button", { name: "Prüfen und veröffentlichen 1" })).toBeEnabled();
    });

    it("offers to bring the old state back when a publish broke off and the user has taken the change back", async () => {
        const window = await renamed();
        const { actions } = window.fake;
        const execute = actions.execute.bind(actions);
        let arrive = () => Promise.resolve();
        const broken = vi.spyOn(actions, "execute").mockImplementation((name, parameters) => {
            if (name !== "PublishXml") return execute(name, parameters);
            arrive = () => execute(name, parameters).then(() => undefined);
            return Promise.reject(new Error("504"));
        });
        await send(window);
        await click(window, "Zurück zum Entwurf");
        broken.mockRestore();
        await arrive();
        await screen.findByRole("group", { name: "Leiste" });
        await window.user.click(undo());
        await click(window, "Prüfen und veröffentlichen");
        expect(screen.getByText(/was er gesendet hat, kann aktiv sein/)).toBeVisible();
        expect(screen.queryByText(/^Es gibt nichts zu veröffentlichen/)).toBeNull();
        await click(window, "In Contoso veröffentlichen");
        expect(await heading(/^Veröffentlicht, nach/)).toBeVisible();
        expect(window.world.tables.ribbondiffs!.find(({ diffid }) => diffid === "cmdkit.lab.R1.Label")!.rdx).toContain("Eins");
        expect(screen.queryByRole("button", { name: "Veröffentlichung zurücknehmen" })).toBeNull();
        await click(window, "Weiterarbeiten");
        expect(await screen.findByRole("button", { name: "Prüfen und veröffentlichen" })).toBeDisabled();
    });

    it.each([
        ["", "Prüfen und veröffentlichen"],
        ["and changed once more", "Prüfen und veröffentlichen 1"],
    ])("does not blame them for the own change that has arrived %s", async (again, left) => {
        const window = await renamed();
        const { actions } = window.fake;
        const execute = actions.execute.bind(actions);
        let release = () => {};
        const held = new Promise<void>((resolve) => (release = resolve));
        // They publish right after the own publish, before anybody has looked.
        let publishes = 0;
        vi.spyOn(actions, "execute").mockImplementation(async (name, parameters) => {
            await held;
            await execute(name, parameters);
            if (name === "PublishXml" && !publishes++) meddle(window, "cmdkit.lab.R3.Label", "Drei", "Tre");
        });
        await send(window);
        await click(window, "Weiterarbeiten");
        const label = again ? "Due" : "Uno & <Zwei>";
        if (again) await type(window.user, "Beschriftung", `${label}{Enter}`);
        release();
        await click(window, "Ergebnis ansehen");
        expect(await heading("Die Umgebung hat einen anderen Stand als dein Entwurf")).toBeVisible();
        await click(window, "Zurück zum Entwurf");
        await click(window, "Prüfen und veröffentlichen 1");
        await click(window, "In Contoso veröffentlichen");
        expect(await heading("Nichts gesendet: Jemand anderes hat veröffentlicht")).toBeVisible();
        expect(screen.getAllByRole("table")).toHaveLength(1);
        expect(rowsOf("LocLabel cmdkit.lab.R3.Label")[2]![3]).toContain('description="Tre"');
        expect(screen.getByText("Von deinen eigenen Änderungen ist schon aktiv: Uno & <Zwei>.")).toBeVisible();
        expect(screen.queryByText(/^Ihr habt denselben Teil geändert/)).toBeNull();
        await click(window, "Meine Änderungen daraufsetzen");
        if (again) await click(window, "Zurück zum Entwurf");
        expect(await screen.findByRole("article", { name: "Tre" })).toBeVisible();
        expect(screen.getByRole("article", { name: label })).toBeVisible();
        expect(screen.getByRole("button", { name: left })).toBeVisible();
    });

    it("says so when what was changed meanwhile does not fit on top", async () => {
        const window = await renamed();
        meddle(window, "cmdkit.lab.R3.Label", "Drei", "Tre");
        const release = window.hold("solutioncomponents");
        await send(window);
        await click(window, "Weiterarbeiten");
        await window.user.click(within(await screen.findByRole("article", { name: "Drei" })).getByRole("button", { name: /^Drei/ }));
        await type(window.user, "Beschriftung", "Three{Enter}");
        release();
        await click(window, "Ergebnis ansehen");
        await click(window, "Meine Änderungen daraufsetzen");
        expect(await screen.findByText(/^Ihr habt denselben Teil geändert/)).toBeVisible();
        await click(window, "Zurück zum Entwurf");
        expect(await screen.findByRole("article", { name: "Three" })).toBeVisible();
    });

    it("only offers to discard the own changes when both have changed the same", async () => {
        const window = await renamed();
        meddle(window, "cmdkit.lab.R1.Label", "Eins", "One");
        await send(window);
        expect(await screen.findByText(/^Ihr habt denselben Teil geändert/)).toBeVisible();
        expect(screen.queryByRole("button", { name: "Meine Änderungen daraufsetzen" })).toBeNull();
        await click(window, "Meine Änderungen verwerfen");
        expect(await screen.findByRole("article", { name: "One & <Zwei>" })).toBeVisible();
        expect(screen.getByRole("button", { name: "Prüfen und veröffentlichen" })).toBeDisabled();
    });
});
