/**
 * The list of columns beside a card: every column of the table that a record can be created with, lookups and other
 * columns together, ticked on and off without opening the inspector.
 */
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { createNoInvocation } from "../../src/adapters/browser/noInvocation";
import { createFakeDataverseClient } from "../../src/adapters/fake/fakeDataverseClient";
import { createFakeDataverseWriter } from "../../src/adapters/fake/fakeDataverseWriter";
import type { Collection } from "../../src/core/plan";
import type { DataverseClient } from "../../src/core/ports";
import { App } from "../../src/ui/App";
import { editCard, focusCard } from "../support/inspector";
import { memoryClipboard } from "../support/memoryClipboard";
import { memoryFiles } from "../support/memoryFiles";
import { memoryLinks } from "../support/memoryLinks";

async function setup(client: DataverseClient = createFakeDataverseClient()) {
    const user = userEvent.setup();
    const { files, saved } = memoryFiles();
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
    const add = async (name: string) => user.click(await screen.findByRole("button", { name: `${name} zur Fläche hinzufügen` }));
    const canvas = () => within(screen.getByRole("main", { name: "Plan" }));
    const card = (name: string) => canvas().findByRole("group", { name: `Karte ${name}` });
    const opener = async (name: string) => within(await card(name)).getByRole("button", { name: `Spalten von ${name}` });
    const openList = async (name: string) => {
        await user.click(await opener(name));
        const list = await screen.findByRole("dialog", { name: `Spalten von ${name}` });
        await within(list).findAllByRole("checkbox");
        return list;
    };
    const scenario = async () => {
        await user.click(screen.getByRole("button", { name: "Exportieren" }));
        await user.click(await screen.findByRole("menuitem", { name: "Als Sammlungsdatei speichern" }));
        return (JSON.parse(saved.at(-1)?.content ?? "") as Collection).scenarios[0]!;
    };
    /** The columns on the card, as the canvas shows them. */
    const rowsOf = async (name: string) =>
        within(await card(name))
            .queryAllByRole("listitem")
            .map((li) => li.textContent);
    return { user, add, canvas, card, opener, openList, scenario, rowsOf };
}

const box = (list: HTMLElement, name: string | RegExp) => within(list).getByRole<HTMLInputElement>("checkbox", { name });
const search = (list: HTMLElement) => within(list).getByRole("textbox", { name: "Spalten suchen" });

describe("the column list of a card", () => {
    it("ticks lookups and other columns on and off in one list and stays open meanwhile", async () => {
        const { user, add, openList, rowsOf, scenario } = await setup();
        await add("Anfrage");
        const list = await openList("Anfrage");
        await user.click(box(list, /^Volumen/));
        await user.click(box(list, /^Vermittler/));
        expect(await rowsOf("Anfrage")).toEqual([
            expect.stringMatching(/^Kunde/),
            expect.stringMatching(/^Vermittlernicht verknüpft/),
            expect.stringMatching(/^Volumenautomatisch/),
        ]);
        expect(box(list, /^Vermittler/).checked).toBe(true);

        await user.click(box(list, /^Vermittler/));
        await user.click(box(list, /^Volumen/));
        expect(await rowsOf("Anfrage")).toEqual([expect.stringMatching(/^Kunde/)]);
        expect((await scenario()).nodes[0]?.fields).toEqual({});
    });

    it("lists only columns a record can be created with, and keeps a required lookup on the card", async () => {
        const { user, add, openList } = await setup();
        await add("Anfrage");
        const list = await openList("Anfrage");
        // Filled or worked out by Dataverse, set through the status of the card, or the id.
        for (const name of [/^Erstellt von/, /^Titel/, /^Positionen/, /^Status/, /new_anfrageid/]) {
            expect(within(list).queryByRole("checkbox", { name })).toBeNull();
        }
        const kunde = box(list, /^Kunde.*Pflicht/);
        expect(kunde.checked).toBe(true);
        expect(kunde.getAttribute("aria-disabled")).toBe("true");
        expect(document.getElementById(kunde.getAttribute("aria-describedby") ?? "")?.textContent).toContain("Ohne diesen Verweis");
        await user.click(kunde);
        expect(box(list, /^Kunde/).checked).toBe(true);
    });

    it("finds a column by its name, its logical name or the table a lookup points to; Enter ticks the first match", async () => {
        const { user, add, openList, rowsOf } = await setup();
        await add("Anfrage");
        const list = await openList("Anfrage");
        expect(document.activeElement).toBe(search(list));
        await user.keyboard("volu{Enter}");
        expect(await rowsOf("Anfrage")).toContainEqual(expect.stringMatching(/^Volumen/));
        // The word is marked, so the next one replaces it.
        await user.keyboard("benutzer");
        expect(
            within(list)
                .getAllByRole("checkbox")
                .map((c) => c.closest("label")?.textContent),
        ).toEqual([expect.stringMatching(/^Besitzer/)]);
        // Enter pressed twice, or held, neither takes the column off again nor adds the next match.
        await user.clear(search(list));
        await user.keyboard("be");
        const [firstMatch, ...others] = within(list).getAllByRole<HTMLInputElement>("checkbox");
        const checked = others.filter((o) => o.checked).length;
        expect(others.length).toBeGreaterThan(0);
        await user.keyboard("{Enter}{Enter}{Enter}");
        expect(firstMatch?.checked).toBe(true);
        expect(others.filter((o) => o.checked)).toHaveLength(checked);
        await user.clear(search(list));
        await user.keyboard("gibtesnicht{Enter}");
        expect(within(list).getByText("Keine Spalte passt zu „gibtesnicht“.")).toBeTruthy();
    });

    it("moves through the columns with the arrow keys and ticks with Space", async () => {
        const { user, add, openList, rowsOf } = await setup();
        await add("Kontakt");
        const list = await openList("Kontakt");
        const boxes = within(list).getAllByRole("checkbox");
        await user.keyboard("{ArrowDown}{ArrowDown} ");
        expect(document.activeElement).toBe(boxes[1]);
        expect(await rowsOf("Kontakt")).toHaveLength(1);
        await user.keyboard("{ArrowUp}{ArrowUp}");
        expect(document.activeElement).toBe(search(list));
    });

    it("links a lookup to a card that is there", async () => {
        const { user, add, openList, rowsOf } = await setup();
        await add("Kontakt");
        await add("Anfrage");
        const list = await openList("Anfrage");
        await user.click(box(list, /^Vermittler/));
        await user.click(within(list).getByRole("button", { name: "Vermittler mit Kontakt verknüpfen" }));
        expect(await rowsOf("Anfrage")).toContainEqual(expect.stringMatching(/^Vermittler→ Kontakt/));
        // The button is gone with the choice made; the focus stays in the list, on a required lookup too.
        expect(document.activeElement).toBe(box(list, /^Vermittler/));
        await user.click(within(list).getByRole("button", { name: "Kunde mit Kontakt verknüpfen" }));
        expect(document.activeElement).toBe(box(list, /^Kunde/));
    });

    it("adds a card for a lookup and links it, as one undo step", async () => {
        const { user, add, openList, canvas, scenario } = await setup();
        await add("Anfrage");
        const list = await openList("Anfrage");
        await user.click(within(list).getByRole("button", { name: "Kunde mit einer neuen Karte Kontakt verknüpfen" }));
        await canvas().findByRole("group", { name: "Karte Kontakt" });
        // The list stays with its card.
        expect(screen.getByRole("dialog", { name: "Spalten von Anfrage" })).toBeTruthy();
        await user.keyboard("{Escape}");
        const [anfrage, kontakt] = (await scenario()).nodes;
        expect((await scenario()).edges).toEqual([expect.objectContaining({ from: anfrage?.id, to: kontakt?.id, column: "new_kundeid" })]);
        await user.click(screen.getByRole("button", { name: "Rückgängig" }));
        await waitFor(() => expect(canvas().queryByRole("group", { name: "Karte Kontakt" })).toBeNull());
    });

    it("closes with Escape and gives the focus back, and with a click elsewhere", async () => {
        const { user, add, openList, opener } = await setup();
        await add("Kontakt");
        await openList("Kontakt");
        await user.keyboard("{Escape}");
        expect(screen.queryByRole("dialog")).toBeNull();
        expect(document.activeElement).toBe(await opener("Kontakt"));

        await openList("Kontakt");
        await user.click(screen.getByRole("tab", { name: /^Probleme/ }));
        expect(screen.queryByRole("dialog")).toBeNull();

        await openList("Kontakt");
        await user.click(await opener("Kontakt"));
        expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("leaves the plan its shortcuts: undo takes back a tick, Escape on the card closes the list only", async () => {
        const { user, add, card, openList, rowsOf } = await setup();
        await add("Kontakt");
        const list = await openList("Kontakt");
        // A lookup and another column alike.
        for (const name of [/^Geburtstag/, /parentcustomerid/]) {
            await user.click(box(list, name));
            expect(await rowsOf("Kontakt")).toHaveLength(1);
            await user.keyboard("{Control>}z{/Control}");
            expect(await rowsOf("Kontakt")).toHaveLength(0);
            expect(box(list, name).checked).toBe(false);
        }

        const node = (await card("Kontakt")).closest<HTMLElement>(".react-flow__node");
        act(() => node?.focus());
        await user.keyboard("{Escape}");
        expect(screen.queryByRole("dialog")).toBeNull();
        expect((await screen.findByRole("complementary", { name: "Inspector" })).textContent).toContain("Kontakt");
    });

    it("closes when Tab leaves it, and the focus goes on from the card", async () => {
        const { user, add, openList, opener } = await setup();
        await add("Kontakt");
        await openList("Kontakt");
        // Back over the search box and the close button, out of the list.
        await user.keyboard("{Shift>}{Tab}{Tab}{/Shift}");
        expect(screen.queryByRole("dialog")).toBeNull();
        const button = await opener("Kontakt");
        expect(button.compareDocumentPosition(document.activeElement!) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
        expect(document.activeElement).not.toBe(document.body);
    });

    it("opens with a right click on the card too, but not for several cards or an existing record", async () => {
        const { user, add, card } = await setup();
        await add("Kontakt");
        fireEvent.contextMenu(await card("Kontakt"));
        expect(await screen.findByRole("dialog", { name: "Spalten von Kontakt" })).toBeTruthy();
        await user.keyboard("{Escape}");
        // The keyboard's way to a context menu does the same.
        focusCard("Kontakt");
        await user.keyboard("{Shift>}{F10}{/Shift}");
        expect(await screen.findByRole("dialog", { name: "Spalten von Kontakt" })).toBeTruthy();
        await user.keyboard("{Escape}");

        await user.click(within(await editCard(user, "Kontakt")).getByRole("checkbox", { name: "Vorhandenen Datensatz verwenden" }));
        expect(within(await card("Kontakt")).queryByRole("button", { name: "Spalten von Kontakt" })).toBeNull();
        fireEvent.contextMenu(await card("Kontakt"));
        expect(await screen.findByRole("menu", { name: "Befehle der Fläche" })).toBeTruthy();
        await user.keyboard("{Escape}");

        await user.click(within(await editCard(user, "Kontakt")).getByRole("checkbox", { name: "Vorhandenen Datensatz verwenden" }));
        await add("Team");
        await user.keyboard("{Control>}a{/Control}");
        fireEvent.contextMenu(await card("Kontakt"));
        expect(await screen.findByRole("menuitem", { name: /Auswahl/ })).toBeTruthy();
    });

    it("says when the columns of the table could not be loaded", async () => {
        const fake = createFakeDataverseClient();
        const { user, add, opener } = await setup({
            ...fake,
            getJson: (url) => (url.includes("LogicalName='contact'") ? Promise.reject(new Error("offline")) : fake.getJson(url)),
        });
        await add("Kontakt");
        await user.click(await opener("Kontakt"));
        expect(await within(await screen.findByRole("dialog")).findByText("Spalten konnten nicht geladen werden.")).toBeTruthy();
    });
});

describe("a column row on the card", () => {
    it("has a button that takes the column off the card, except for a required lookup without a target", async () => {
        const { user, add, card, openList, rowsOf } = await setup();
        await add("Anfrage");
        const list = await openList("Anfrage");
        await user.click(box(list, /^Volumen/));
        await user.click(box(list, /^Vermittler/));
        await user.keyboard("{Escape}");
        const anfrage = within(await card("Anfrage"));
        await user.click(anfrage.getByRole("button", { name: "Spalte Volumen entfernen" }));
        await user.click(anfrage.getByRole("button", { name: "Spalte Vermittler entfernen" }));
        expect(await rowsOf("Anfrage")).toEqual([expect.stringMatching(/^Kunde/)]);
        expect(anfrage.queryByRole("button", { name: /Kunde/ })).toBeNull();
    });
});
