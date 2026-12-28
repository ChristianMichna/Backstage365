/** Running as another user: found by full name before anything is written, sent as MSCRMCallerID with every request. */
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { createNoInvocation } from "../../src/adapters/browser/noInvocation";
import { createFakeDataverseClient } from "../../src/adapters/fake/fakeDataverseClient";
import { createFakeDataverseWriter } from "../../src/adapters/fake/fakeDataverseWriter";
import { App } from "../../src/ui/App";
import { editCard } from "../support/inspector";
import { memoryClipboard } from "../support/memoryClipboard";
import { memoryFiles } from "../support/memoryFiles";
import { memoryLinks } from "../support/memoryLinks";

async function openConfirmation() {
    const user = userEvent.setup();
    const writer = createFakeDataverseWriter();
    render(
        <App
            invocation={createNoInvocation()}
            client={createFakeDataverseClient()}
            writer={writer}
            hostMode="light"
            locale="de"
            files={memoryFiles().files}
            clipboard={memoryClipboard().clipboard}
            links={memoryLinks().links}
        />,
    );
    await screen.findByRole("list", { name: "Tabellen" });
    await user.click(await screen.findByRole("button", { name: "Firma zur Fläche hinzufügen" }));
    await within(await editCard(user, "Firma")).findByRole("combobox", { name: "Status" });
    await user.click(screen.getByRole("button", { name: "Lauf starten" }));
    const dialog = screen.getByRole("dialog", { name: "Datensätze anlegen?" });
    await waitFor(() => expect(within(dialog).getByRole<HTMLButtonElement>("button", { name: "Anlegen" }).disabled).toBe(false));
    return { user, writer, dialog };
}

describe("run as another user", () => {
    it("sends the id of the user with every request of the run", async () => {
        const { user, writer, dialog } = await openConfirmation();
        await user.type(within(dialog).getByRole("textbox", { name: "Als Benutzer ausführen (optional)" }), "Anna Admin");
        await user.click(within(dialog).getByRole("button", { name: "Anlegen" }));
        await screen.findByText(/^\d+ von \d+ angelegt$/);
        expect(writer.requests.length).toBeGreaterThan(0);
        expect(writer.requests.every((r) => r.headers?.MSCRMCallerID === "00000000-0000-4000-8000-0000000000b1")).toBe(true);
    });

    it("says who the records belong to, and proposes the same user for the next run in plain sight", async () => {
        const { user, writer, dialog } = await openConfirmation();
        await user.type(within(dialog).getByRole("textbox", { name: "Als Benutzer ausführen (optional)" }), "Anna Admin");
        await user.click(within(dialog).getByRole("button", { name: "Anlegen" }));
        await screen.findByText(/^\d+ von \d+ angelegt$/);
        expect(screen.getByText("als Anna Admin")).toBeTruthy();
        await user.click(screen.getByRole("tab", { name: /^Letzte Läufe/ }));
        expect(await screen.findByText("als Anna Admin")).toBeTruthy();

        await user.click(screen.getByRole("button", { name: "Lauf starten" }));
        const again = within(screen.getByRole("dialog", { name: "Datensätze anlegen?" }));
        const field = again.getByRole<HTMLInputElement>("textbox", { name: "Als Benutzer ausführen (optional)" });
        expect(field.value).toBe("Anna Admin");
        expect(field.closest("details")?.open).toBe(true);
        // Emptying the field goes back to the signed-in user.
        await user.clear(field);
        const before = writer.requests.length;
        await user.click(await again.findByRole("button", { name: "Anlegen" }));
        await waitFor(() => expect(writer.requests.length).toBeGreaterThan(before));
        expect(writer.requests.at(-1)?.headers).toBeUndefined();
        expect(screen.queryByText("als Anna Admin")).toBeNull();
    });

    it("stops before anything is created when nobody has that name", async () => {
        const { user, writer, dialog } = await openConfirmation();
        await user.type(within(dialog).getByRole("textbox", { name: "Als Benutzer ausführen (optional)" }), "Niemand");
        await user.click(within(dialog).getByRole("button", { name: "Anlegen" }));
        expect(await screen.findByText(/No user named "Niemand" was found/)).toBeTruthy();
        expect(writer.requests).toEqual([]);
        // Nothing began, and continuing without the user would run as the signed-in one: no way to continue.
        expect(screen.queryByRole("button", { name: "Lauf fortsetzen" })).toBeNull();
    });

    it("continues a run as the same user", async () => {
        const { user, writer, dialog } = await openConfirmation();
        writer.failNext("account", "Der Datensatz ist gesperrt.");
        await user.type(within(dialog).getByRole("textbox", { name: "Als Benutzer ausführen (optional)" }), "Anna Admin");
        await user.click(within(dialog).getByRole("button", { name: "Anlegen" }));
        await screen.findByText("0 von 1 angelegt");
        await user.click(screen.getByRole("button", { name: "Lauf fortsetzen" }));
        await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Fortsetzen" }));
        await screen.findByText("1 von 1 angelegt");
        expect(writer.records.size).toBe(1);
        expect(writer.requests.length).toBe(2);
        expect(writer.requests.every((r) => r.headers?.MSCRMCallerID === "00000000-0000-4000-8000-0000000000b1")).toBe(true);
    });

    it("runs as the signed-in user when the field stays empty", async () => {
        const { user, writer, dialog } = await openConfirmation();
        await user.click(within(dialog).getByRole("button", { name: "Anlegen" }));
        await screen.findByText(/^\d+ von \d+ angelegt$/);
        expect(writer.requests.every((r) => r.headers === undefined)).toBe(true);
    });
});
