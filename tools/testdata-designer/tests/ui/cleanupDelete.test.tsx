/** Cleaning up from the cleanup tab: both buttons ask first, name the environment, and Cancel changes nothing. */
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { createNoInvocation } from "../../src/adapters/browser/noInvocation";
import type { DataverseWriter } from "../../src/core/ports";
import { App } from "../../src/ui/App";
import { CATALOGS } from "../../src/ui/i18n";
import { editCard } from "../support/inspector";
import { memoryClipboard } from "../support/memoryClipboard";
import { memoryFiles } from "../support/memoryFiles";
import { memoryLinks } from "../support/memoryLinks";
import { PROD, switchableHost } from "../support/switchableHost";

/** `use` changes the writer below the binding to the environment. */
async function setupAfterRun(count = 1, use?: (writer: DataverseWriter) => DataverseWriter) {
    const user = userEvent.setup();
    const { client, writer: bound, written: writer, connect } = switchableHost({ use, message: CATALOGS.de.otherEnvironment });
    render(
        <App
            invocation={createNoInvocation()}
            client={client}
            writer={bound}
            hostMode="light"
            locale="de"
            files={memoryFiles().files}
            clipboard={memoryClipboard().clipboard}
            links={memoryLinks().links}
        />,
    );
    await screen.findByRole("list", { name: "Tabellen" });
    await user.click(await screen.findByRole("button", { name: "Firma zur Fläche hinzufügen" }));
    const inspector = within(await editCard(user, "Firma"));
    await inspector.findByRole("combobox", { name: "Status" });
    const input = inspector.getByRole("spinbutton", { name: "Anzahl" });
    await user.clear(input);
    await user.type(input, `${String(count)}{Enter}`);
    await user.click(screen.getByRole("button", { name: "Lauf starten" }));
    const confirm = screen.getByRole("dialog", { name: "Datensätze anlegen?" });
    await waitFor(() => expect(within(confirm).getByRole<HTMLButtonElement>("button", { name: "Anlegen" }).disabled).toBe(false));
    await user.click(within(confirm).getByRole("button", { name: "Anlegen" }));
    await screen.findByText(/^\d+ von \d+ angelegt$/);
    await user.click(screen.getByRole("tab", { name: /^Aufräumen/ }));
    return { user, writer, connect };
}

describe("cleaning up from the tool", () => {
    it("deletes the records of the last run only after the confirmation, and Cancel changes nothing", async () => {
        const { user, writer } = await setupAfterRun();
        const records = writer.records.size;
        expect(records).toBeGreaterThan(0);
        await user.click(screen.getByRole("button", { name: /Datens(atz|ätze) des letzten Laufs löschen$/ }));
        const dialog = screen.getByRole("dialog", { name: "Datensätze löschen?" });
        expect(within(dialog).getByText("Contoso DEV (Demo)")).toBeTruthy();
        // Enter alone must never delete: the focus is on Cancel.
        expect(document.activeElement).toBe(within(dialog).getByRole("button", { name: "Abbrechen" }));
        await user.click(within(dialog).getByRole("button", { name: "Abbrechen" }));
        expect(writer.records.size).toBe(records);

        await user.click(screen.getByRole("button", { name: /Datens(atz|ätze) des letzten Laufs löschen$/ }));
        await user.click(within(screen.getByRole("dialog", { name: "Datensätze löschen?" })).getByRole("button", { name: "Löschen" }));
        expect(await screen.findByText(new RegExp(`^${String(records)} Datens(?:atz|ätze) gelöscht\\.`))).toBeTruthy();
        expect(writer.records.size).toBe(0);
        // Nothing is left to delete, so the button is gone.
        expect(screen.queryByRole("button", { name: /Datens(atz|ätze) des letzten Laufs löschen$/ })).toBeNull();
    });

    it("says why it stopped when the ToolBox gives the window another connection on the way", async () => {
        let onDelete = () => {};
        const { user, writer, connect } = await setupAfterRun(20, (host) => ({
            ...host,
            delete: async (table, id) => {
                await host.delete(table, id);
                onDelete();
            },
        }));
        onDelete = () => connect(PROD);
        await user.click(await screen.findByRole("button", { name: "Die 20 Datensätze des letzten Laufs löschen" }));
        await user.click(within(screen.getByRole("dialog", { name: "Datensätze löschen?" })).getByRole("button", { name: "Löschen" }));
        const alert = await screen.findByRole("alert");
        expect(alert.textContent).toContain("Die ToolBox hat es inzwischen mit Contoso PROD verbunden.");
        expect(screen.getByText(/^Angehalten, \d+ Datensätze sind noch da\./)).toBeTruthy();
        expect(writer.records.size).toBeGreaterThan(10);
    });

    it("says on the run and in the recent runs that the records are gone", async () => {
        const { user } = await setupAfterRun();
        await user.click(screen.getByRole("button", { name: /Datens(atz|ätze) des letzten Laufs löschen$/ }));
        await user.click(within(screen.getByRole("dialog", { name: "Datensätze löschen?" })).getByRole("button", { name: "Löschen" }));
        await screen.findByText(/Dataverse hat es bestätigt/);
        await user.click(screen.getByRole("tab", { name: /^Letzte Läufe/ }));
        const runs = within(screen.getByRole("list", { name: "Letzte Läufe" }));
        expect(runs.getByRole("button", { name: /wieder gelöscht/ })).toBeTruthy();
        // A record that is gone has no form to open.
        expect(runs.queryByTitle("Im Browser öffnen")).toBeNull();
        await user.click(screen.getByRole("tab", { name: "Lauf" }));
        expect(screen.getByText(/^Die Datensätze, .* wurden im Reiter Aufräumen gelöscht\.$/)).toBeTruthy();
        expect(screen.queryByTitle("Im Browser öffnen")).toBeNull();
        expect(screen.queryByRole("button", { name: "Diesen Lauf aufräumen" })).toBeNull();
    });

    it("says how many records are left when it was stopped", async () => {
        const { user, writer } = await setupAfterRun(100);
        const release = writer.hold();
        await user.click(screen.getByRole("button", { name: /Datens(atz|ätze) des letzten Laufs löschen$/ }));
        await user.click(within(screen.getByRole("dialog", { name: "Datensätze löschen?" })).getByRole("button", { name: "Löschen" }));
        await user.click(await screen.findByRole("button", { name: "Anhalten" }));
        release();
        const message = (await screen.findByText(/^Angehalten, /)).textContent;
        expect(writer.records.size).toBeGreaterThan(1);
        expect(message).toContain(`${String(writer.records.size)} Datensätze sind noch da`);
        expect(message).not.toContain("bestätigt");
    });

    it("does not claim on the run that records are gone when Dataverse refused to delete them", async () => {
        const { user, writer } = await setupAfterRun();
        writer.failNext("account", "Principal user is missing prvDelete", "delete");
        await user.click(screen.getByRole("button", { name: /Datens(atz|ätze) des letzten Laufs löschen$/ }));
        await user.click(within(screen.getByRole("dialog", { name: "Datensätze löschen?" })).getByRole("button", { name: "Löschen" }));
        await screen.findByText(/^0 gelöscht, 1 konnten nicht gelöscht werden/);
        await user.click(screen.getByRole("tab", { name: "Lauf" }));
        expect(screen.queryByText(/im Reiter Aufräumen gelöscht/)).toBeNull();
        expect(screen.getByTitle("Im Browser öffnen")).toBeTruthy();
        expect(screen.getByRole("button", { name: "Diesen Lauf aufräumen" })).toBeTruthy();
    });

    it("creates the bulk-delete job after the confirmation and says where to follow it", async () => {
        const { user, writer } = await setupAfterRun();
        await user.click(screen.getByRole("button", { name: "Massenlöschauftrag anlegen" }));
        expect(writer.bulkDeleteJobs).toEqual([]);
        await user.click(within(screen.getByRole("dialog", { name: "Massenlöschauftrag anlegen?" })).getByRole("button", { name: "Auftrag anlegen" }));
        expect(await screen.findByText(/^Auftrag „Testdata cleanup \w+“ wurde angelegt/)).toBeTruthy();
        expect(writer.bulkDeleteJobs).toHaveLength(1);
        expect(writer.bulkDeleteJobs[0]?.queries.map((q) => q.table)).toEqual(["account"]);
    });
});
