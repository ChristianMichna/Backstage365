/**
 * Sender and recipients of an email: From, To, Cc and Bcc are columns of the card like all others, whose value is one card or
 * several. The participants are part of the exported plan and a line on the canvas shows them.
 */
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { createNoInvocation } from "../../src/adapters/browser/noInvocation";
import { createFakeDataverseClient } from "../../src/adapters/fake/fakeDataverseClient";
import { createFakeDataverseWriter } from "../../src/adapters/fake/fakeDataverseWriter";
import { addNode, createCollection, emptyScenario, serializeCollection, type Collection } from "../../src/core/plan";
import type { DataverseClient } from "../../src/core/ports";
import { App } from "../../src/ui/App";
import { editCard } from "../support/inspector";
import { bindLookup } from "../support/lookups";
import { memoryClipboard } from "../support/memoryClipboard";
import { memoryFiles } from "../support/memoryFiles";
import { memoryLinks } from "../support/memoryLinks";
import { pick } from "../support/pick";
import { installRemeasure } from "../support/remeasure";

/** `opens` are the files the user picks one after the other when importing. */
async function setup(tables = ["E-Mail", "Kontakt", "Anfrage"], client: DataverseClient = createFakeDataverseClient(), opens: string[] = []) {
    const user = userEvent.setup();
    const { files, saved } = memoryFiles();
    files.openText = () => Promise.resolve(opens.shift() ?? null);
    render(
        <App
            invocation={createNoInvocation()}
            client={client}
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

    it("never takes the last list that is left unasked", async () => {
        const { user, exported } = await setup();
        for (const column of ["Betrifft", "Absender", "Kopie (CC)", "Blindkopie (BCC)"]) {
            await draw(user, "Verweisanfang von E-Mail", "Verweisziel von Kontakt");
            await user.click(await screen.findByRole("menuitem", { name: column }));
        }
        await draw(user, "Verweisanfang von E-Mail", "Verweisziel von Kontakt");
        const menu = await screen.findByRole("menu", { name: "Kontakt in E-Mail als …" });
        expect(within(menu).getByRole("menuitem", { name: "Empfänger" })).toBeTruthy();
        await user.keyboard("{Escape}");
        expect((await exported())?.map((p) => p.column)).toEqual(["from", "cc", "bcc"]);
    });

    it("asks for the lookup where no list fits", async () => {
        const { user } = await setup();
        await draw(user, "Verweisanfang von Anfrage", "Verweisziel von Kontakt");
        const menu = await screen.findByRole("menu", { name: "Welcher Verweis verknüpft die beiden Karten?" });
        await user.click(within(menu).getByRole("menuitem", { name: /^Vermittler/ }));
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
        expect(within(inspector).queryByText(/^Pflichtspalten werden automatisch gefüllt/)).toBeNull();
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
        expect(screen.queryAllByRole("term").map((t) => t.textContent)).not.toContain("Nimmt teil");
        await bindLookup(user, await editCard(user, "E-Mail"), "Empfänger", "Kontakt");
        // The line starts at the row of the list, which the canvas has to measure first.
        measure.remeasure();
        expect(screen.getAllByRole("term").map((t) => t.textContent)).toContain("Nimmt teil");
        const line = await within(screen.getByRole("main", { name: "Plan" })).findByRole("group", { name: "Kontakt nimmt an E-Mail teil (Empfänger)" });
        await user.click(line);
        const inspector = await screen.findByRole("complementary", { name: "Inspector" });
        expect(within(inspector).getByText("Kontakt nimmt an E-Mail teil")).toBeTruthy();
        await user.click(within(inspector).getByRole("button", { name: "Verknüpfung entfernen" }));
        expect(await exported()).toBeUndefined();
    });
});

describe("an opened plan", () => {
    /** An email (n1) with the contact (n2) in the first list and the account (n3) in the second. */
    const mail = (first: string, second: string): string => {
        let s = emptyScenario();
        for (const [i, table] of ["email", "contact", "account"].entries()) s = addNode(s, table, { x: i * 300, y: 0 }).scenario;
        const parties = [first, second].map((column, i) => ({ id: `p${i + 1}`, from: "n1", to: `n${i + 2}`, column, mode: "all" as const }));
        return serializeCollection(createCollection("Mails", [{ ...s, parties }]));
    };
    const importPlan = (user: UserEvent) => user.click(screen.getByRole("button", { name: "Importieren" }));
    const line = (to: string, list: string) =>
        within(screen.getByRole("main", { name: "Plan" })).findByRole("group", { name: `${to} nimmt an E-Mail teil (${list})` });

    it("draws the lines from the rows of their lists, also once the metadata has put the rows in order", async () => {
        // jsdom has no layout: the rows of a card are 20 px high.
        const bounds = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
            const row = this.closest("li");
            const y = row?.parentElement && this.matches(".react-flow__handle") ? [...row.parentElement.children].indexOf(row) * 20 : 0;
            return { width: 0, height: 0, x: 0, y, top: y, left: 0, right: 0, bottom: y, toJSON: () => ({}) };
        });
        onTestFinished(() => bounds.mockRestore());
        const fake = createFakeDataverseClient();
        let release = () => {};
        const gate = new Promise<void>((resolve) => (release = resolve));
        const slow: DataverseClient = {
            getEnvironment: () => fake.getEnvironment(),
            getJson: async (url) => {
                if (url.includes("'email'")) await gate;
                return fake.getJson(url);
            },
        };
        const { user } = await setup([], slow, [mail("to", "cc")]);
        const startY = async (to: string, list: string) =>
            Number(/^M\s*[-\d.]+[ ,]([-\d.]+)/.exec((await line(to, list)).querySelector("path")?.getAttribute("d") ?? "")?.[1]);
        await importPlan(user);
        expect((await startY("Firma", "cc")) - (await startY("Kontakt", "to"))).toBe(20);
        // Nobody knows yet whether the environment has the lists, so nothing calls them unknown.
        expect(within(await editCard(user, "E-Mail")).queryByText("unbekannt")).toBeNull();
        release();
        await line("Kontakt", "Empfänger");
        await waitFor(async () => expect((await startY("Kontakt", "Empfänger")) - (await startY("Firma", "Kopie (CC)"))).toBe(20));
    });

    it("draws the lines of the next plan, whose card has other lists", async () => {
        const { user } = await setup([], undefined, [mail("to", "cc"), mail("bcc", "from")]);
        await importPlan(user);
        await line("Kontakt", "Empfänger");
        await importPlan(user);
        await user.click(screen.getByRole("button", { name: "Verwerfen und importieren" }));
        expect(await line("Kontakt", "Blindkopie (BCC)")).toBeTruthy();
        expect(await line("Firma", "Absender")).toBeTruthy();
    });

    it("lets a list go that the environment does not know, and keeps the focus in the inspector", async () => {
        const { user, exported } = await setup([], undefined, [mail("gone", "to")]);
        await importPlan(user);
        const inspector = await editCard(user, "E-Mail");
        expect(await within(inspector).findByText("unbekannt")).toBeTruthy();
        await user.click(within(inspector).getByRole("button", { name: "Kontakt aus gone entfernen" }));
        expect(document.activeElement).toBe(within(inspector).getByRole("combobox", { name: "Spalte hinzufügen" }));
        expect((await exported())?.map((p) => p.column)).toEqual(["to"]);
    });
});
