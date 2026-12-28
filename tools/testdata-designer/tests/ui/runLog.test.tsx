/**
 * The "Letzte Läufe" tab: what each run created, kept across restarts of the tool.
 */
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { createNoInvocation } from "../../src/adapters/browser/noInvocation";
import { createFakeDataverseClient } from "../../src/adapters/fake/fakeDataverseClient";
import { createFakeDataverseWriter } from "../../src/adapters/fake/fakeDataverseWriter";
import { App } from "../../src/ui/App";
import { memoryClipboard } from "../support/memoryClipboard";
import { memoryFiles } from "../support/memoryFiles";
import { memoryLinks } from "../support/memoryLinks";
import { memoryPreferences } from "../support/memoryPreferences";
import { editCard } from "../support/inspector";

async function setup(
    preferences = memoryPreferences().preferences,
    writer = createFakeDataverseWriter(),
    board = memoryClipboard(),
    browser = memoryLinks(),
    client = createFakeDataverseClient(),
) {
    const user = userEvent.setup();
    const { clipboard, copied } = board;
    const { links, opened } = browser;
    const view = render(
        <App
            invocation={createNoInvocation()}
            client={client}
            writer={writer}
            hostMode="light"
            locale="de"
            files={memoryFiles().files}
            clipboard={clipboard}
            links={links}
            preferences={preferences}
        />,
    );
    await screen.findByRole("list", { name: "Tabellen" });
    const add = async (name: string) => user.click(await screen.findByRole("button", { name: `${name} zur Fläche hinzufügen` }));
    const addContacts = async (count: number) => {
        await add("Kontakt");
        const input = within(await editCard(user, "Kontakt")).getByRole("spinbutton", { name: "Anzahl" });
        await user.clear(input);
        await user.type(input, `${String(count)}{Enter}`);
        await within(await editCard(user, "Kontakt")).findByRole("combobox", { name: "Status" });
    };
    const run = async () => {
        await user.click(screen.getByRole("button", { name: "Lauf starten" }));
        await user.click(screen.getByRole("button", { name: "Anlegen" }));
        await screen.findByText(/^\d+ von \d+ angelegt$/);
        return /Lauf-ID (\S+)/.exec(screen.getByText(/^Lauf-ID/).textContent)?.[1] ?? "";
    };
    /** The runs of the log, newest first (the lists inside a run have list items of their own). */
    const entries = () => {
        const list = screen.getByRole("list", { name: "Letzte Läufe" });
        return within(list)
            .getAllByRole("listitem")
            .filter((item) => item.parentElement === list);
    };
    const openLog = () => user.click(screen.getByRole("tab", { name: /^Letzte Läufe/ }));
    return { user, writer, view, addContacts, run, entries, openLog, copied, opened };
}

describe("run tab", () => {
    it("opens a record it just created, and copies its link", async () => {
        const { user, writer, addContacts, run, copied, opened } = await setup();
        await addContacts(1);
        await run();
        const [id] = [...writer.records.keys()] as [string];
        const link = `https://contoso-dev.crm4.dynamics.com/main.aspx?pagetype=entityrecord&etn=contact&id=${id}`;
        const list = within(screen.getByRole("list", { name: "Zuletzt angelegt" }));
        await user.click(list.getByText(id));
        expect(opened).toEqual([link]);
        await user.click(list.getByRole("button", { name: /^Link zu TDG-.* kopieren$/ }));
        expect(copied).toEqual([link]);
        expect(await list.findByText("Link kopiert")).toBeTruthy();
    });
});

describe("run log tab", () => {
    it("tells that there is no run yet", async () => {
        const { openLog } = await setup();
        await openLog();
        expect(screen.getByText(/Noch kein Lauf/)).toBeTruthy();
    });

    it("shows what a run created, and opens a record or copies its link", async () => {
        const { user, writer, addContacts, run, entries, openLog, copied, opened } = await setup();
        await addContacts(2);
        const runId = await run();
        await openLog();

        expect(await screen.findByRole("tab", { name: /^Letzte Läufe\s*1$/ })).toBeTruthy();
        const [entry] = entries() as [HTMLElement];
        expect(
            within(entry)
                .getByRole("button", { name: new RegExp(`^Lauf ${runId}`) })
                .getAttribute("aria-expanded"),
        ).toBe("true");
        expect(entry.textContent).toContain("Contoso DEV (Demo)");
        expect(entry.textContent).toContain("2 angelegt");

        const records = within(within(entry).getByRole("list", { name: "Kontakt" })).getAllByRole("listitem");
        expect(records).toHaveLength(2);
        // The generator may give two records the same name, so the record is picked by its position and identified by the id shown beside it.
        const [first] = records as [HTMLElement];
        const id = first.querySelector("code")?.textContent ?? "";
        expect([...writer.records.keys()]).toContain(id);
        const link = `https://contoso-dev.crm4.dynamics.com/main.aspx?pagetype=entityrecord&etn=contact&id=${id}`;
        await user.click(within(first).getByText(id));
        expect(opened).toEqual([link]);
        expect(copied).toEqual([]);
        await user.click(within(first).getByRole("button", { name: /^Link zu .* kopieren$/ }));
        expect(copied).toEqual([link]);
        expect(opened).toEqual([link]);
        expect((await within(first).findByRole("status")).textContent).toBe("Link kopiert");
    });

    it("tells when the link could not be copied", async () => {
        const board = memoryClipboard();
        board.clipboard.copyText = () => Promise.reject(new Error("Kein Zugriff."));
        const { user, addContacts, run, openLog } = await setup(memoryPreferences().preferences, createFakeDataverseWriter(), board);
        await addContacts(1);
        await run();
        await openLog();
        await user.click(await screen.findByRole("button", { name: /^Link zu .* kopieren$/ }));
        expect((await screen.findByRole("alert")).textContent).toBe("Der Link konnte nicht kopiert werden: Kein Zugriff.");
    });

    it.each([
        ["refuses", () => Promise.reject(new Error("Kein Browser."))],
        [
            "does not know how",
            () => {
                throw new Error("Kein Browser.");
            },
        ],
    ])("tells when the browser could not be opened because the host %s", async (_, open) => {
        const links = { open };
        const { user, addContacts, run, openLog } = await setup(undefined, undefined, undefined, { links, opened: [] });
        await addContacts(1);
        await run();
        await openLog();
        await user.click(await screen.findByRole("button", { name: /^TDG-/ }));
        expect((await screen.findByRole("alert")).textContent).toBe("Der Datensatz konnte nicht geöffnet werden: Kein Browser.");
    });

    it("offers no link for a record that was saved without its id", async () => {
        // Runs before PR 110 saved activities with an empty id.
        const entry = {
            runId: "NCJKY",
            at: "2026-12-27T03:38:00.000Z",
            environment: { name: "CDX Dev", url: "https://org.crm3.dynamics.com" },
            outcome: "done",
            error: null,
            created: 1,
            failed: 0,
            skipped: 0,
            cards: [
                {
                    nodeId: "n1",
                    table: "email",
                    alias: null,
                    status: null,
                    createdCount: 1,
                    created: [{ number: 1, id: "", name: "TDG-NCJKY-Test" }],
                    failed: [],
                    skipped: 0,
                },
            ],
        };
        const { openLog } = await setup(memoryPreferences({ runLog: [entry] }).preferences);
        await openLog();
        expect(await screen.findByText("TDG-NCJKY-Test")).toBeTruthy();
        expect(screen.getByText("Kein Link: Die Id wurde nicht gespeichert.")).toBeTruthy();
        expect(screen.queryByRole("button", { name: /TDG-NCJKY-Test/ })).toBeNull();
    });

    it("marks an aborted run", async () => {
        const writer = createFakeDataverseWriter();
        const { user, addContacts, openLog } = await setup(memoryPreferences().preferences, writer);
        await addContacts(8);
        const release = writer.hold();
        await user.click(screen.getByRole("button", { name: "Lauf starten" }));
        await user.click(screen.getByRole("button", { name: "Anlegen" }));
        await user.click(await screen.findByRole("button", { name: "Lauf abbrechen" }));
        release();
        await screen.findByText("Abgebrochen");
        await openLog();
        expect(within((await screen.findAllByRole("button", { name: /^Lauf [2-9A-Z]{5}/ }))[0] as HTMLElement).getByText("Abgebrochen")).toBeTruthy();
    });

    it("shows an interrupted run of an unknown environment without links, and says how many records are not listed", async () => {
        const entry = {
            runId: "ABCDE",
            at: "2026-12-16T09:00:00.000Z",
            environment: null,
            outcome: "error",
            error: "Out of memory",
            created: 3,
            failed: 0,
            skipped: 0,
            cards: [
                {
                    nodeId: "n1",
                    table: "contact",
                    alias: null,
                    status: null,
                    createdCount: 3,
                    created: [{ number: 1, id: "id-1", name: "TDG-ABCDE-Test" }],
                    failed: [],
                    skipped: 0,
                },
            ],
        };
        const { openLog } = await setup(memoryPreferences({ runLog: [entry] }).preferences);
        await openLog();
        const head = await screen.findByRole("button", { name: /^Lauf ABCDE/ });
        expect(head.textContent).toContain("Umgebung unbekannt");
        expect(head.textContent).toContain("Unterbrochen");
        expect(screen.getByText("Der Lauf wurde unterbrochen: Out of memory")).toBeTruthy();
        expect(screen.getByText("TDG-ABCDE-Test")).toBeTruthy();
        expect(screen.queryByRole("button", { name: /TDG-ABCDE-Test/ })).toBeNull();
        expect(screen.getByText("und 2 weitere")).toBeTruthy();
    });

    it("keeps working when the host throws instead of rejecting while the saved runs are read", async () => {
        const throwing = {
            get: () => {
                throw new Error("Keine Einstellungen.");
            },
            set: () => Promise.resolve(),
        };
        const { openLog } = await setup(throwing);
        await openLog();
        expect((await screen.findByRole("alert")).textContent).toContain("Keine Einstellungen.");
    });

    it("tells when the saved runs could not be read", async () => {
        const unreadable = { get: () => Promise.reject(new Error("Gesperrt")), set: () => Promise.resolve() };
        const { openLog } = await setup(unreadable);
        await openLog();
        expect((await screen.findByRole("alert")).textContent).toContain("konnten nicht gelesen werden");
    });

    it("lists the newest run first, opened, and opens an older one on request", async () => {
        const { user, addContacts, run, entries, openLog } = await setup();
        await addContacts(1);
        const first = await run();
        const second = await run();
        await openLog();

        const logged = entries();
        expect(logged.map((e) => /^Lauf ([2-9A-HJ-NP-Z]{5})/.exec(within(e).getAllByRole("button")[0]?.textContent ?? "")?.[1])).toEqual([second, first]);
        const older = within(logged[1] as HTMLElement).getByRole("button", { name: new RegExp(`^Lauf ${first}`) });
        expect(older.getAttribute("aria-expanded")).toBe("false");
        await user.click(older);
        expect(older.getAttribute("aria-expanded")).toBe("true");
        expect(within(logged[1] as HTMLElement).getByRole("list", { name: "Kontakt" })).toBeTruthy();
    });

    it("keeps the runs when the tool is opened again", async () => {
        const { preferences } = memoryPreferences();
        const first = await setup(preferences);
        await first.addContacts(1);
        const runId = await first.run();
        await screen.findByRole("tab", { name: /^Letzte Läufe\s*1$/ });
        first.view.unmount();

        const again = await setup(preferences);
        await again.openLog();
        expect(await screen.findByRole("button", { name: new RegExp(`^Lauf ${runId}`) })).toBeTruthy();
    });

    it("names what went wrong in a run", async () => {
        const writer = createFakeDataverseWriter();
        const { addContacts, run, entries, openLog } = await setup(memoryPreferences().preferences, writer);
        await addContacts(2);
        writer.failNext("contact", "Ein Plug-in hat abgelehnt.");
        await run();
        await openLog();

        const [entry] = entries() as [HTMLElement];
        expect(entry.textContent).toContain("1 angelegt");
        expect(entry.textContent).toContain("1 fehlgeschlagen");
        // A plug-in is a class the tool knows, so the failure comes with what to do.
        expect(within(within(entry).getByRole("list", { name: "Fehler" })).getByRole("listitem").textContent).toContain(
            "): Ein Plug-in hat abgelehnt.Eigene Logik auf dieser Tabelle (ein Plug-in oder eine Geschäftsregel) hat den Datensatz abgelehnt. Lies ihre Meldung, passe die Werte an oder überspringe eigene Plug-ins in der Bestätigung.",
        );
    });

    it("tells when the runs could not be saved", async () => {
        const failing = { get: () => Promise.resolve(undefined), set: () => Promise.reject(new Error("Platte voll")) };
        const { addContacts, run, openLog } = await setup(failing);
        await addContacts(1);
        await run();
        await openLog();
        expect((await screen.findByRole("alert")).textContent).toContain("Platte voll");
        expect(screen.getByRole("list", { name: "Letzte Läufe" })).toBeTruthy();
    });

    it("deletes an older run after a restart, from the list of runs and from the cleanup tab", async () => {
        const { preferences } = memoryPreferences();
        const writer = createFakeDataverseWriter();
        const first = await setup(preferences, writer);
        await first.addContacts(2);
        const oldest = await first.run();
        const older = await first.run();
        const newest = await first.run();
        first.view.unmount();

        const { user, entries, openLog } = await setup(preferences, writer);
        await openLog();
        await user.click(await screen.findByRole("button", { name: new RegExp(oldest) }));
        await user.click(within(entries()[2] as HTMLElement).getByRole("button", { name: "Die 2 Datensätze dieses Laufs löschen" }));
        const dialog = within(screen.getByRole("dialog", { name: "Datensätze löschen?" }));
        expect(dialog.getByText(new RegExp(`^2 Datensätze von Lauf ${oldest} werden gelöscht`))).toBeTruthy();
        await user.click(dialog.getByRole("button", { name: "Löschen" }));
        expect(await within(entries()[2] as HTMLElement).findByText(new RegExp(`^2 Datensätze von Lauf ${oldest} gelöscht`))).toBeTruthy();
        expect(within(entries()[2] as HTMLElement).queryByRole("button", { name: /dieses Laufs löschen$/ })).toBeNull();

        await user.click(screen.getByRole("tab", { name: /^Aufräumen/ }));
        // The plan is empty in the new window, so there are no tables whose test data could go as a whole.
        expect(screen.getAllByRole("radio").map((r) => (r as HTMLInputElement).checked)).toEqual([true, false]);
        await user.click(screen.getByRole("radio", { name: new RegExp(`^${older}`) }));
        await user.click(screen.getByRole("button", { name: `2 Datensätze von ${older} löschen` }));
        await user.click(within(screen.getByRole("dialog", { name: "Datensätze löschen?" })).getByRole("button", { name: "Löschen" }));
        expect(await screen.findByText(new RegExp(`^2 Datensätze von Lauf ${older} gelöscht`))).toBeTruthy();
        // The newest run is still there, and it is not chosen by itself now.
        expect([...writer.records.values()]).toHaveLength(2);
        expect(screen.getByRole("radio", { name: new RegExp(`^${newest}`) })).toHaveProperty("checked", false);
        expect(screen.queryByRole("button", { name: /löschen$/ })).toBeNull();
    });

    it("still offers a job for a run whose known records are gone while others may be left", async () => {
        const { preferences } = memoryPreferences();
        const writer = createFakeDataverseWriter();
        writer.failNext("contact", "Die Antwort ging verloren");
        const { user, addContacts, run } = await setup(preferences, writer);
        await addContacts(2);
        const runId = await run();
        await user.click(screen.getByRole("tab", { name: /^Aufräumen/ }));
        await user.click(screen.getByRole("button", { name: `1 Datensatz von ${runId} löschen` }));
        await user.click(within(screen.getByRole("dialog", { name: "Datensätze löschen?" })).getByRole("button", { name: "Löschen" }));
        expect(await screen.findByText(new RegExp(`^1 Datensatz von Lauf ${runId} gelöscht`))).toBeTruthy();
        expect(screen.getByRole("radio", { name: new RegExp(`^${runId}.*vielleicht noch welche`) })).toHaveProperty("checked", true);
        expect(screen.queryByRole("button", { name: /löschen$/ })).toBeNull();
        await user.click(screen.getByRole("button", { name: "Massenlöschauftrag anlegen" }));
        await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Auftrag anlegen" }));
        expect(await screen.findByText(new RegExp(`Testdata cleanup ${runId}`))).toBeTruthy();
    });

    it("offers no job while the columns of a table cannot be read, says so and tries again", async () => {
        const { preferences } = memoryPreferences();
        const first = await setup(preferences);
        await first.addContacts(1);
        await first.run();
        first.view.unmount();

        const client = createFakeDataverseClient();
        let refused = true;
        const { user } = await setup(preferences, undefined, undefined, undefined, {
            ...client,
            getJson: (url) => (refused && url.includes("LogicalName='contact'") ? Promise.reject(new Error("Zu viele Anfragen")) : client.getJson(url)),
        });
        await user.click(screen.getByRole("tab", { name: /^Aufräumen/ }));
        expect((await screen.findByRole("alert")).textContent).toMatch(/Spalten von Kontakt nicht lesen ließen: .*Zu viele Anfragen/);
        const job = screen.getByRole<HTMLButtonElement>("button", { name: /Massenlöschauftrag anlegen/ });
        expect(job.disabled).toBe(true);
        refused = false;
        await user.click(screen.getByRole("button", { name: "Erneut versuchen" }));
        await waitFor(() => expect(job.disabled).toBe(false));
        expect(screen.queryByRole("alert")).toBeNull();
    });

    it("recognises its environment when the address is written differently", async () => {
        const { preferences, saved } = memoryPreferences();
        const first = await setup(preferences);
        await first.addContacts(1);
        await first.run();
        first.view.unmount();
        const [entry] = saved.get("runLog") as [{ environment: { name: string; url: string } }];
        saved.set("runLog", [{ ...entry, environment: { ...entry.environment, url: `${entry.environment.url.toUpperCase().replace("HTTPS", "https")}/` } }]);
        const { user } = await setup(preferences);
        await user.click(screen.getByRole("tab", { name: /^Aufräumen/ }));
        expect(await screen.findByRole("radio")).toHaveProperty("checked", true);
    });

    it("does not offer to delete a run of another environment", async () => {
        const { preferences, saved } = memoryPreferences();
        const first = await setup(preferences);
        await first.addContacts(1);
        await first.run();
        first.view.unmount();
        const [entry] = saved.get("runLog") as [Record<string, unknown>];
        saved.set("runLog", [{ ...entry, environment: { name: "Contoso TEST", url: "https://contoso-test.crm4.dynamics.com" } }]);

        const { user, openLog } = await setup(preferences);
        await openLog();
        expect(await screen.findByText("Contoso TEST")).toBeTruthy();
        expect(screen.queryByRole("button", { name: /dieses Laufs löschen$/ })).toBeNull();
        await user.click(screen.getByRole("tab", { name: /^Aufräumen/ }));
        expect(screen.queryByRole("radio")).toBeNull();
    });
});
