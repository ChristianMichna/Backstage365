/** "Aus Datensatz": a plan from an existing record, put on the canvas in place of the current one. */
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { createNoInvocation } from "../../src/adapters/browser/noInvocation";
import { createFakeDataverseClient } from "../../src/adapters/fake/fakeDataverseClient";
import { createFakeDataverseWriter } from "../../src/adapters/fake/fakeDataverseWriter";
import type { DataverseClient } from "../../src/core/ports";
import { App } from "../../src/ui/App";
import { memoryClipboard } from "../support/memoryClipboard";
import { memoryFiles } from "../support/memoryFiles";
import { memoryLinks } from "../support/memoryLinks";
import { pick } from "../support/pick";

async function openDialog(client: DataverseClient = createFakeDataverseClient()) {
    const user = userEvent.setup();
    render(
        <App
            invocation={createNoInvocation()}
            client={client}
            writer={createFakeDataverseWriter()}
            hostMode="light"
            locale="de"
            files={memoryFiles().files}
            clipboard={memoryClipboard().clipboard}
            links={memoryLinks().links}
        />,
    );
    await screen.findByRole("list", { name: "Tabellen" });
    await user.click(screen.getByRole("button", { name: "Aus Datensatz" }));
    return { user, dialog: screen.getByRole("dialog", { name: "Vorhandenen Datensatz kopieren" }) };
}

async function openRequests(client?: DataverseClient) {
    const { user, dialog } = await openDialog(client);
    await user.type(within(dialog).getByRole("searchbox", { name: "Tabellen durchsuchen" }), "anfrage");
    await user.click(within(dialog).getByRole("button", { name: "Anfrage new_anfrage" }));
    return { user, dialog, search: within(dialog).getByRole("searchbox", { name: "In Anfrage suchen" }) };
}

describe("a plan from an existing record", () => {
    it("lists the records of the table and puts the chosen one and the record it is linked to on the canvas", async () => {
        const { user, dialog } = await openRequests();
        await user.click(await within(dialog).findByRole("radio", { name: /^Anfrage Beispiel/ }));
        await user.click(within(dialog).getByRole("button", { name: "Plan erstellen" }));

        const canvas = within(screen.getByRole("main", { name: "Plan" }));
        expect(await canvas.findByRole("group", { name: "Karte Anfrage" })).toBeTruthy();
        const contact = await canvas.findByRole("group", { name: "Karte Kontakt" });
        expect(within(contact).getByText("vorhanden")).toBeTruthy();
        expect(within(contact).getByText("Erika Beispiel")).toBeTruthy();
        expect(screen.getByRole<HTMLInputElement>("textbox", { name: "Name der Sammlung" }).value).toBe("Anfrage: Anfrage Beispiel");
    });

    it("searches while the user types and says when nothing is found", async () => {
        const { user, dialog, search } = await openRequests();
        await user.type(search, "Gibt es nicht");
        expect(await within(dialog).findByText("Kein Datensatz hat „Gibt es nicht“ in Name.")).toBeTruthy();
        expect(within(dialog).queryByRole("radio", { name: /^Anfrage Beispiel/ })).toBeNull();

        await user.clear(search);
        await user.type(search, "beispiel");
        expect(await within(dialog).findByRole("radio", { name: /^Anfrage Beispiel/ })).toBeTruthy();
    });

    it("creates nothing until a record is chosen", async () => {
        const { user, dialog } = await openRequests();
        const create = within(dialog).getByRole<HTMLButtonElement>("button", { name: "Plan erstellen" });
        expect(create.disabled).toBe(true);
        await user.click(await within(dialog).findByRole("radio", { name: /^Anfrage Beispiel/ }));
        expect(create.disabled).toBe(false);
    });

    // A modal dialog is drawn in the top layer, above everything else on the page: a list drawn outside it opens behind it, unseen.
    it("searches in another column, chosen from a list inside the dialog", async () => {
        const { user, dialog } = await openDialog();
        await user.click(within(dialog).getByRole("button", { name: "Kontakt contact" }));
        const column = await within(dialog).findByRole("combobox", { name: "Suchen in" });
        await user.click(column);
        expect(dialog.contains(screen.getByRole("listbox", { name: "Suchen in" }))).toBe(true);
        await user.keyboard("{Escape}");
        expect(dialog.hasAttribute("open")).toBe(true);

        await pick(user, column, "in E-Mail");
        await user.type(within(dialog).getByRole("searchbox", { name: "In Kontakt suchen" }), "erika@");
        expect(await within(dialog).findByRole("radio", { name: /^Erika Beispiel erika@example.invalid/ })).toBeTruthy();
    });

    it("goes back to the tables", async () => {
        const { user, dialog } = await openRequests();
        await user.click(within(dialog).getByRole("button", { name: "Andere Tabelle" }));
        expect(within(dialog).getByRole("searchbox", { name: "Tabellen durchsuchen" })).toBeTruthy();
    });

    it("moves through the tables with the arrow keys", async () => {
        const { user, dialog } = await openDialog();
        await user.tab();
        await user.keyboard("{End}");
        const tables = within(within(dialog).getByRole("list", { name: "Tabellen" })).getAllByRole("button");
        expect(document.activeElement).toBe(tables.at(-1));
        await user.tab();
        expect(document.activeElement).toBe(within(dialog).getByRole("button", { name: "Abbrechen" }));
    });

    it.each(["Andere Tabelle", "Abbrechen"])("leaves the canvas alone when the user leaves with “%s” while the record is read", async (way) => {
        const fake = createFakeDataverseClient();
        let answer = () => {};
        const late = new Promise<undefined>((resolve) => {
            answer = () => resolve(undefined);
        });
        const byId = "$filter=new_anfrageid eq";
        const { user, dialog } = await openRequests({
            ...fake,
            getJson: async (url) => {
                if (url.includes(byId)) await late;
                return fake.getJson(url);
            },
        });
        await user.click(await within(dialog).findByRole("radio", { name: /^Anfrage Beispiel/ }));
        await user.click(within(dialog).getByRole("button", { name: "Plan erstellen" }));
        await user.click(within(dialog).getByRole("button", { name: way }));
        answer();
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(within(screen.getByRole("main", { name: "Plan" })).queryByRole("group", { name: "Karte Anfrage" })).toBeNull();
        expect(dialog.hasAttribute("open")).toBe(way === "Andere Tabelle");
    });
});
