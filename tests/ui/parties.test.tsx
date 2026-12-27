/**
 * Sender and recipients of an email in the inspector: which cards can take part is read from the metadata, the participants
 * are part of the exported plan, a line on the canvas shows them, and a run writes them with the email.
 */
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { createNoInvocation } from "../../src/adapters/browser/noInvocation";
import { createFakeDataverseClient } from "../../src/adapters/fake/fakeDataverseClient";
import { createFakeDataverseWriter } from "../../src/adapters/fake/fakeDataverseWriter";
import type { Collection } from "../../src/core/plan";
import { App } from "../../src/ui/App";
import { editCard } from "../support/inspector";
import { memoryClipboard } from "../support/memoryClipboard";
import { memoryFiles } from "../support/memoryFiles";
import { memoryLinks } from "../support/memoryLinks";
import { pick } from "../support/pick";

async function setup(tables = ["E-Mail", "Kontakt", "Anfrage"]) {
    const user = userEvent.setup();
    const { files, saved } = memoryFiles();
    render(
        <App
            invocation={createNoInvocation()}
            client={createFakeDataverseClient()}
            writer={createFakeDataverseWriter()}
            hostMode="light"
            locale="de"
            files={files}
            clipboard={memoryClipboard().clipboard}
            links={memoryLinks().links}
        />,
    );
    await screen.findByRole("list", { name: "Tabellen" });
    for (const table of tables) await user.click(await screen.findByRole("button", { name: `${table} zur Fläche hinzufügen` }));
    const exported = async () => {
        await user.click(screen.getByRole("button", { name: "Exportieren" }));
        await user.click(await screen.findByRole("menuitem", { name: "Als Sammlungsdatei speichern" }));
        return (JSON.parse(saved.at(-1)?.content ?? "") as Collection).scenarios[0]?.parties;
    };
    return { user, exported };
}

describe("participants of an email in the inspector", () => {
    it("offers every list of the email with the cards that can take part, and nothing for other cards", async () => {
        const { user } = await setup();
        expect(within(await editCard(user, "Kontakt")).queryByRole("combobox", { name: "Beteiligten hinzufügen" })).toBeNull();
        expect(within(await editCard(user, "Anfrage")).queryByRole("combobox", { name: "Beteiligten hinzufügen" })).toBeNull();
        const inspector = await editCard(user, "E-Mail");
        await user.click(within(inspector).getByRole("combobox", { name: "Beteiligten hinzufügen" }));
        const options = screen.getAllByRole("option").map((o) => o.textContent);
        // An inquiry cannot take part in an activity; a contact can, in every list.
        expect(options).toEqual(["+ Beteiligten hinzufügen …", "Blindkopie (BCC): Kontakt", "Kopie (CC): Kontakt", "Absender: Kontakt", "Empfänger: Kontakt"]);
    });

    it("tells what to do when no card can take part yet, and the hint goes once there is one", async () => {
        const { user } = await setup(["E-Mail"]);
        const inspector = await editCard(user, "E-Mail");
        expect(within(inspector).getByText(/Füge eine Karte für die Beteiligten hinzu/)).toBeTruthy();
        expect(within(inspector).queryByRole("combobox", { name: "Beteiligten hinzufügen" })).toBeNull();
        await user.click(await screen.findByRole("button", { name: "Kontakt zur Fläche hinzufügen" }));
        const again = await editCard(user, "E-Mail");
        expect(within(again).queryByText(/Füge eine Karte für die Beteiligten hinzu/)).toBeNull();
        expect(within(again).getByRole("combobox", { name: "Beteiligten hinzufügen" })).toBeTruthy();
    });

    it("puts a card in the list of recipients, writes it to the plan and takes it off again", async () => {
        const { user, exported } = await setup();
        expect(await exported()).toBeUndefined();
        await pick(user, within(await editCard(user, "E-Mail")).getByRole("combobox", { name: "Beteiligten hinzufügen" }), "Empfänger: Kontakt");
        const list = within(await editCard(user, "E-Mail")).getByRole("list", { name: "Absender und Empfänger" });
        expect(within(list).getByText("Empfänger: Kontakt")).toBeTruthy();
        expect(await exported()).toEqual([{ id: "p1", from: "n1", to: "n2", column: "to", mode: "all" }]);
        // The same card can go in another list too.
        await pick(user, within(await editCard(user, "E-Mail")).getByRole("combobox", { name: "Beteiligten hinzufügen" }), "Absender: Kontakt");
        expect((await exported())?.map((p) => p.column)).toEqual(["to", "from"]);

        await user.click(within(await editCard(user, "E-Mail")).getByRole("button", { name: "Kontakt aus Empfänger entfernen" }));
        expect((await exported())?.map((p) => p.column)).toEqual(["from"]);
    });

    it("lets the records take turns", async () => {
        const { user, exported } = await setup();
        await pick(user, within(await editCard(user, "E-Mail")).getByRole("combobox", { name: "Beteiligten hinzufügen" }), "Empfänger: Kontakt");
        await pick(
            user,
            within(await editCard(user, "E-Mail")).getByRole("combobox", { name: "Welche Datensätze von Kontakt in Empfänger kommen" }),
            "abwechselnd",
        );
        expect((await exported())?.[0]?.mode).toBe("turn");
    });

    it("shows the participants as a line on the canvas that the legend explains, and removes it with the link", async () => {
        const { user, exported } = await setup();
        expect(screen.queryAllByRole("term").map((t) => t.textContent)).not.toContain("Beteiligte");
        await pick(user, within(await editCard(user, "E-Mail")).getByRole("combobox", { name: "Beteiligten hinzufügen" }), "Empfänger: Kontakt");
        expect(screen.getAllByRole("term").map((t) => t.textContent)).toContain("Beteiligte");
        const line = await within(screen.getByRole("main", { name: "Plan" })).findByRole("group", { name: "Beteiligte E-Mail ← Kontakt (Empfänger)" });
        await user.click(line);
        const inspector = await screen.findByRole("complementary", { name: "Inspector" });
        expect(within(inspector).getByText("Kontakt nimmt an E-Mail teil")).toBeTruthy();
        await user.click(within(inspector).getByRole("button", { name: "Beteiligten entfernen" }));
        expect(await exported()).toBeUndefined();
    });
});
