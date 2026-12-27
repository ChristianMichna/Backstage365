/**
 * Sender and recipients of an email: From, To, Cc and Bcc are columns of the card like all others, whose value is one card or
 * several. The participants are part of the exported plan and a line on the canvas shows them.
 */
import { render, screen, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, onTestFinished } from "vitest";
import { createNoInvocation } from "../../src/adapters/browser/noInvocation";
import { createFakeDataverseClient } from "../../src/adapters/fake/fakeDataverseClient";
import { createFakeDataverseWriter } from "../../src/adapters/fake/fakeDataverseWriter";
import type { Collection } from "../../src/core/plan";
import { App } from "../../src/ui/App";
import { editCard } from "../support/inspector";
import { bindLookup } from "../support/lookups";
import { memoryClipboard } from "../support/memoryClipboard";
import { memoryFiles } from "../support/memoryFiles";
import { memoryLinks } from "../support/memoryLinks";
import { pick } from "../support/pick";
import { installRemeasure } from "../support/remeasure";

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

const openList = async (user: UserEvent, card: string) => {
    const canvas = within(screen.getByRole("main", { name: "Plan" }));
    await user.click(within(await canvas.findByRole("group", { name: `Karte ${card}` })).getByRole("button", { name: `Spalten von ${card}` }));
    const list = await screen.findByRole("dialog", { name: `Spalten von ${card}` });
    await within(list).findAllByRole("checkbox");
    return list;
};
const cardRow = (name: RegExp) =>
    within(screen.getByRole("main", { name: "Plan" }))
        .queryAllByRole("listitem")
        .find((li) => name.test(li.textContent))?.textContent;

describe("participants of an email in the column list", () => {
    it("puts a list on the card and several cards in it, and takes them off with the column", async () => {
        const { user, exported } = await setup(["E-Mail", "Kontakt", "Firma", "Anfrage"]);
        const list = await openList(user, "E-Mail");
        const to = within(list).getByRole<HTMLInputElement>("checkbox", { name: /^Empfänger/ });
        await user.click(to);
        expect(cardRow(/^Empfänger/)).toBe("Empfängernicht verknüpft");
        // An inquiry cannot take part in an activity.
        expect(within(list).queryByRole("button", { name: "Empfänger mit Anfrage verknüpfen" })).toBeNull();
        await user.click(within(list).getByRole("button", { name: "Empfänger mit Kontakt verknüpfen" }));
        await user.click(within(list).getByRole("button", { name: "Empfänger mit Firma verknüpfen" }));
        // A linked card stays where it was in the list, pressed, so that a quick second click hits nothing else.
        const contact = within(list).getByRole("button", { name: "Empfänger mit Kontakt verknüpfen" });
        expect(contact.getAttribute("aria-pressed")).toBe("true");
        expect(cardRow(/^Empfänger/)).toBe("Empfänger→ Kontakt, Firma");
        expect(to.closest("li")?.textContent).toContain("→ Kontakt, Firma");
        expect((await exported())?.map((p) => [p.column, p.to, p.mode])).toEqual([
            ["to", "n2", "all"],
            ["to", "n3", "all"],
        ]);

        const again = await openList(user, "E-Mail");
        await user.click(within(again).getByRole("button", { name: "Empfänger mit Kontakt verknüpfen" }));
        expect(cardRow(/^Empfänger/)).toBe("Empfänger→ Firma");
        await user.click(within(again).getByRole("checkbox", { name: /^Empfänger/ }));
        expect(cardRow(/^Empfänger/)).toBeUndefined();
        expect(await exported()).toBeUndefined();
    });

    it("takes one card for the sender, the next one replaces it, and each choice is an undo step", async () => {
        const { user } = await setup(["E-Mail", "Kontakt", "Firma"]);
        const list = await openList(user, "E-Mail");
        await user.click(within(list).getByRole("checkbox", { name: /^Absender/ }));
        await user.click(within(list).getByRole("button", { name: "Absender mit Kontakt verknüpfen" }));
        await user.click(within(list).getByRole("button", { name: "Absender mit Firma verknüpfen" }));
        expect(cardRow(/^Absender/)).toBe("Absender→ Firma");
        await user.keyboard("{Control>}z{/Control}");
        expect(cardRow(/^Absender/)).toBe("Absender→ Kontakt");
        await user.keyboard("{Control>}z{/Control}{Control>}z{/Control}");
        expect(cardRow(/^Absender/)).toBeUndefined();
    });

    it("finds the four lists by who can be in them, like the lookup by its target", async () => {
        const { user } = await setup(["E-Mail"]);
        const list = await openList(user, "E-Mail");
        await user.type(within(list).getByRole("textbox", { name: "Spalten suchen" }), "kontakt");
        expect(within(list).getAllByRole("checkbox")).toHaveLength(5);
    });

    it("tells what to do when no card can take part yet, and the hint goes once there is one", async () => {
        const { user } = await setup(["E-Mail"]);
        const list = await openList(user, "E-Mail");
        await user.click(within(list).getByRole("checkbox", { name: /^Empfänger/ }));
        expect(within(list).getByText("Erst Karte hinzufügen: Kontakt, Firma oder Benutzer")).toBeTruthy();
        await user.click(await screen.findByRole("button", { name: "Kontakt zur Fläche hinzufügen" }));
        expect(within(await openList(user, "E-Mail")).queryByText(/Erst Karte hinzufügen/)).toBeNull();
    });
});

describe("a link drawn from card to card", () => {
    // jsdom has no layout, so nothing is found at a point and React Flow takes the port that was clicked.
    beforeEach(() => void (document.elementFromPoint = () => null));
    afterEach(() => void Reflect.deleteProperty(document, "elementFromPoint"));

    // Clicking one port and then another draws a link like dragging does.
    const draw = async (user: UserEvent, from: string, to: string) => {
        const canvas = within(screen.getByRole("main", { name: "Plan" }));
        await user.click(canvas.getByRole("img", { name: from }));
        await user.click(canvas.getByRole("img", { name: to }));
    };

    it.each([
        ["Verweisanfang von E-Mail", "Verweisziel von Kontakt"],
        ["Verweisanfang von Kontakt", "Verweisziel von E-Mail"],
    ])("asks what the contact is in the email (%s to %s)", async (from, to) => {
        const { user, exported } = await setup();
        await draw(user, from, to);
        const menu = await screen.findByRole("menu", { name: "Kontakt in E-Mail als …" });
        expect(within(menu).getByText("Kontakt in E-Mail als …")).toBeTruthy();
        await user.click(within(menu).getByRole("menuitem", { name: "Absender" }));
        expect(await exported()).toMatchObject([{ from: "n1", to: "n2", column: "from" }]);
    });

    it("offers the lookups of the email too", async () => {
        const { user, exported } = await setup();
        await draw(user, "Verweisanfang von E-Mail", "Verweisziel von Kontakt");
        await user.click(await screen.findByRole("menuitem", { name: "Betrifft" }));
        expect(cardRow(/^Betrifft/)).toContain("→ Kontakt");
        expect(await exported()).toBeUndefined();
    });

    it("keeps the list on the card when its only card is taken out again", async () => {
        const { user } = await setup();
        await draw(user, "Verweisanfang von E-Mail", "Verweisziel von Kontakt");
        await user.click(await screen.findByRole("menuitem", { name: "Empfänger" }));
        const list = await openList(user, "E-Mail");
        const chip = within(list).getByRole("button", { name: "Empfänger mit Kontakt verknüpfen" });
        await user.click(chip);
        expect(cardRow(/^Empfänger/)).toBe("Empfängernicht verknüpft");
        expect(document.activeElement).toBe(chip);
        await user.keyboard("{Control>}z{/Control}");
        expect(cardRow(/^Empfänger/)).toBe("Empfänger→ Kontakt");
        // The same in the inspector.
        await user.click(within(await editCard(user, "E-Mail")).getByRole("button", { name: "Kontakt aus Empfänger entfernen" }));
        expect(document.activeElement).toBe(screen.getByRole("combobox", { name: "Ziel von Empfänger" }));
    });

    it("leaves the rows of the card where they are when a card is taken out of one list", async () => {
        const { user } = await setup();
        for (const list of ["Kopie (CC)", "Empfänger"]) {
            await draw(user, "Verweisanfang von E-Mail", "Verweisziel von Kontakt");
            await user.click(await screen.findByRole("menuitem", { name: list }));
        }
        const rows = () =>
            within(screen.getByRole("group", { name: "Karte E-Mail" }))
                .getAllByRole("listitem")
                .map((li) => li.textContent);
        expect(rows()).toEqual(["Kopie (CC)→ Kontakt", "Empfänger→ Kontakt"]);
        await user.click(within(await openList(user, "E-Mail")).getByRole("button", { name: "Empfänger mit Kontakt verknüpfen" }));
        expect(rows()).toEqual(["Kopie (CC)→ Kontakt", "Empfängernicht verknüpft"]);
    });

    it("does not ask where only a lookup fits", async () => {
        const { user } = await setup();
        await draw(user, "Verweisanfang von Anfrage", "Verweisziel von Kontakt");
        expect(screen.queryByRole("menu")).toBeNull();
        expect(within(screen.getByRole("main", { name: "Plan" })).getByText("→ Kontakt")).toBeTruthy();
    });
});

describe("participants of an email in the inspector", () => {
    it("are columns like all others", async () => {
        const { user, exported } = await setup();
        const inspector = await editCard(user, "E-Mail");
        await bindLookup(user, inspector, "Empfänger", "Kontakt");
        const list = within(inspector).getByRole("list", { name: "Spalten der Karte" });
        expect(within(list).getByText("→ Kontakt")).toBeTruthy();
        expect(await exported()).toEqual([{ id: "p1", from: "n1", to: "n2", column: "to", mode: "all" }]);
        // The same card can go in another list too.
        await bindLookup(user, await editCard(user, "E-Mail"), "Absender", "Kontakt");
        // No further card fits, so the dropdown is gone; the focus is on how the records of the new card take part.
        expect(document.activeElement).toBe(screen.getByRole("combobox", { name: "Welche Datensätze von Kontakt in Absender kommen" }));
        expect((await exported())?.map((p) => p.column)).toEqual(["to", "from"]);

        // One card out of the list leaves the column on the card, the column takes its cards with it.
        await user.click(within(await editCard(user, "E-Mail")).getByRole("button", { name: "Kontakt aus Empfänger entfernen" }));
        expect((await exported())?.map((p) => p.column)).toEqual(["from"]);
        expect(within(await editCard(user, "E-Mail")).getByRole("combobox", { name: "Ziel von Empfänger" })).toBeTruthy();
        await user.click(within(await editCard(user, "E-Mail")).getByRole("button", { name: "Spalte Absender entfernen" }));
        expect(await exported()).toBeUndefined();
    });

    it("lets the records take turns", async () => {
        const { user, exported } = await setup();
        await bindLookup(user, await editCard(user, "E-Mail"), "Empfänger", "Kontakt");
        await pick(
            user,
            within(await editCard(user, "E-Mail")).getByRole("combobox", { name: "Welche Datensätze von Kontakt in Empfänger kommen" }),
            "abwechselnd",
        );
        expect((await exported())?.[0]?.mode).toBe("turn");
    });

    it("shows the participants as a line on the canvas that the legend explains, and removes it with the link", async () => {
        const measure = installRemeasure();
        onTestFinished(measure.restore);
        const { user, exported } = await setup();
        expect(screen.queryAllByRole("term").map((t) => t.textContent)).not.toContain("Beteiligte");
        await bindLookup(user, await editCard(user, "E-Mail"), "Empfänger", "Kontakt");
        // The line starts at the row of the list, which the canvas has to measure first.
        measure.remeasure();
        expect(screen.getAllByRole("term").map((t) => t.textContent)).toContain("Beteiligte");
        const line = await within(screen.getByRole("main", { name: "Plan" })).findByRole("group", { name: "Beteiligte E-Mail ← Kontakt (Empfänger)" });
        await user.click(line);
        const inspector = await screen.findByRole("complementary", { name: "Inspector" });
        expect(within(inspector).getByText("Kontakt nimmt an E-Mail teil")).toBeTruthy();
        await user.click(within(inspector).getByRole("button", { name: "Beteiligten entfernen" }));
        expect(await exported()).toBeUndefined();
    });
});
