/**
 * The data preview is a table to work in: a cell takes a value for one record, by click, by keyboard or pasted from Excel, and the card
 * says how many of its records differ from it.
 */
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { createNoInvocation } from "../../src/adapters/browser/noInvocation";
import { createFakeDataverseClient } from "../../src/adapters/fake/fakeDataverseClient";
import { createFakeDataverseWriter } from "../../src/adapters/fake/fakeDataverseWriter";
import { App } from "../../src/ui/App";
import { editCard } from "../support/inspector";
import { memoryClipboard } from "../support/memoryClipboard";
import { memoryFiles } from "../support/memoryFiles";
import { memoryLinks } from "../support/memoryLinks";

const request = {
    table: "new_anfrage",
    label: "Anfrage",
    fields: {
        new_volumen: { kind: "fixed", value: 100 },
        new_kanal: { kind: "fixed", value: 100000001 },
        new_eingang: { kind: "fixed", value: "2026-12-01" },
    },
};

/** Three records in the preview: requests with a volume, a channel and a date of receipt, unless the test needs others. */
async function setup(records?: object, card: { table: string; label: string; fields: object; edgeCases?: boolean } = request) {
    const { table, label, fields, edgeCases } = card;
    const user = userEvent.setup();
    const collection = {
        format: "tdg-collection",
        version: 1,
        name: "Anfragen",
        scenarios: [
            {
                id: "s1",
                name: "S",
                edgeCases,
                nodes: [
                    {
                        id: "n1",
                        table,
                        alias: null,
                        count: 3,
                        position: { x: 0, y: 0 },
                        fields,
                        status: null,
                        records,
                    },
                ],
                edges: [],
            },
        ],
    };
    render(
        <App
            invocation={createNoInvocation()}
            client={createFakeDataverseClient()}
            writer={createFakeDataverseWriter()}
            hostMode="light"
            locale="de"
            files={memoryFiles(JSON.stringify(collection)).files}
            clipboard={memoryClipboard().clipboard}
            links={memoryLinks().links}
        />,
    );
    await screen.findByRole("list", { name: "Tabellen" });
    await user.click(screen.getByRole("button", { name: "Sammlungsdatei" }));
    const inspector = within(await editCard(user, label));
    await user.click(screen.getByRole("tab", { name: /^Datenvorschau/ }));
    const grid = await screen.findByRole("grid", { name: `Vorschau von ${label}` });
    /** The texts of a column, record by record. */
    const column = (name: string) => {
        const heads = within(grid)
            .getAllByRole("columnheader")
            .slice(1)
            .map((h) => h.textContent);
        const at = heads.findIndex((h) => h.startsWith(name));
        return within(grid)
            .getAllByRole("row")
            .slice(1)
            .map((row) => within(row).getAllByRole("gridcell")[at] as HTMLElement);
    };
    const texts = (name: string) => column(name).map((c) => c.textContent);
    const cell = (name: string, record: number) => column(name)[record - 1] as HTMLElement;
    const drawn = within(screen.getByRole("main", { name: "Plan" })).getByRole("group", { name: `Karte ${label}` });
    return { user, grid, texts, cell, card: drawn, inspector };
}

describe("a cell of the data preview", () => {
    it("takes what is typed after a click, for this record only, and goes on to the one below", async () => {
        const { user, texts, cell } = await setup();
        await user.click(cell("Volumen", 1));
        await user.keyboard("1500{Enter}249,9{Enter}");
        expect(texts("Volumen")).toEqual(["1500", "249.9", "100"]);
        expect(document.activeElement).toBe(cell("Volumen", 3));
    });

    it("keeps the prefix of the run out of the name that is typed", async () => {
        const { user, texts, cell } = await setup();
        await user.click(cell("Name", 2));
        await user.keyboard("Umbau Halle 4{Tab}");
        expect(texts("Name")[1]).toBe("Umbau Halle 4");
        expect(document.activeElement).toBe(cell("Volumen", 2));
    });

    it("can be reached and changed with the keyboard alone", async () => {
        const { user, texts, cell } = await setup();
        cell("Volumen", 1).focus();
        await user.keyboard("{ArrowDown}{ArrowDown}7{Enter}");
        expect(texts("Volumen")).toEqual(["100", "100", "7"]);
        await user.keyboard("{F2}{Escape}{Delete}");
        expect(texts("Volumen")).toEqual(["100", "100", "100"]);
        // Nothing happened to the card.
        expect(screen.getByRole("group", { name: "Karte Anfrage" })).toBeTruthy();
    });

    it("leaves the record as it is after Escape, and gives it back to the card when it is emptied", async () => {
        const { user, texts, cell } = await setup();
        await user.click(cell("Volumen", 1));
        await user.keyboard("5{Escape}");
        expect(texts("Volumen")[0]).toBe("100");
        await user.keyboard("5{Enter}");
        expect(texts("Volumen")[0]).toBe("5");
        await user.click(cell("Volumen", 1));
        await user.keyboard("{Backspace}{Enter}");
        expect(texts("Volumen")[0]).toBe("100");
    });

    it("takes what was typed when the user clicks somewhere else", async () => {
        const { user, texts, cell } = await setup();
        await user.click(cell("Volumen", 1));
        await user.keyboard("5");
        await user.click(cell("Volumen", 3));
        expect(texts("Volumen")[0]).toBe("5");
    });

    it("says why it does not take a text, and stays open to correct it", async () => {
        const { user, texts, cell } = await setup();
        await user.click(cell("Volumen", 1));
        await user.keyboard("viel{Enter}");
        expect(screen.getByText("„viel“ passt nicht zu Volumen. Schreib eine Zahl wie 1500 oder 99,5.")).toBeTruthy();
        const box = screen.getByRole("textbox", { name: "Volumen, Datensatz 1" });
        expect(box.getAttribute("aria-invalid")).toBe("true");
        // What the record had before is fine again, too.
        await user.clear(box);
        await user.type(box, "100{Enter}");
        expect(screen.queryByText(/passt nicht zu/)).toBeNull();
        await user.click(cell("Volumen", 1));
        await user.keyboard("viel{Enter}{Control>}a{/Control}{Backspace}{Enter}");
        expect(screen.queryByText(/passt nicht zu/)).toBeNull();
        await user.click(cell("Volumen", 1));
        await user.keyboard("20{Enter}");
        expect(texts("Volumen")).toEqual(["20", "100", "100"]);
        expect(screen.queryByText(/passt nicht zu/)).toBeNull();
    });

    it("does not lose a text it refuses when the user clicks somewhere else", async () => {
        const { user, texts, cell } = await setup();
        await user.click(cell("Volumen", 1));
        await user.keyboard("1.500");
        await user.click(cell("Volumen", 3));
        expect(screen.getByText("„1.500“ passt nicht zu Volumen. Das können zwei Zahlen sein. Schreib 1500 oder 1,5.")).toBeTruthy();
        const box = () => screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Volumen, Datensatz 1" });
        expect(document.activeElement).toBe(box());
        await user.click(document.body);
        expect(box().value).toBe("1.500");
        await user.clear(box());
        await user.type(box(), "1500");
        await user.click(cell("Volumen", 3));
        expect(texts("Volumen")[0]).toBe("1500");
        expect(screen.getByRole("textbox", { name: "Volumen, Datensatz 3" })).toBeTruthy();
    });

    it("offers the choices of its column, and the value of the card to go back", async () => {
        const { user, texts, cell } = await setup();
        await user.click(cell("Kanal", 2));
        await user.click(screen.getByRole("option", { name: "Messe" }));
        expect(texts("Kanal")).toEqual(["Telefon", "Messe", "Telefon"]);
        await user.keyboard("{Enter}");
        await user.click(screen.getByRole("option", { name: "wie auf der Karte" }));
        expect(texts("Kanal")).toEqual(["Telefon", "Telefon", "Telefon"]);
    });

    it("finds a choice by its first letter", async () => {
        const { user, texts, cell } = await setup();
        cell("Kanal", 1).focus();
        await user.keyboard("m{Enter}");
        expect(texts("Kanal")[0]).toBe("Messe");
    });

    it("lets one record end in another status", async () => {
        const { user, texts, cell } = await setup();
        expect(texts("Status")).toEqual(["Aktiv: Offen", "Aktiv: Offen", "Aktiv: Offen"]);
        await user.click(cell("Status", 3));
        await user.click(screen.getByRole("option", { name: "Inaktiv: Abgelehnt" }));
        expect(texts("Status")).toEqual(["Aktiv: Offen", "Aktiv: Offen", "Inaktiv: Abgelehnt"]);
    });

    it("takes a day from the calendar", async () => {
        const { user, texts, cell } = await setup();
        await user.click(cell("Eingang", 1));
        await user.keyboard("{Alt>}{ArrowDown}{/Alt}");
        await user.click(screen.getByRole("button", { name: /24\. Dezember 2026/ }));
        expect(texts("Eingang")).toEqual(["2026-12-24", "2026-12-01", "2026-12-01"]);
    });

    it("ticks an option of a multiple choice by its name, and stays open for more", async () => {
        const { user, grid, texts, cell } = await setup(undefined, { ...request, fields: { new_interessen: { kind: "fixed", value: "100000000" } } });
        await user.click(cell("Interessen", 1));
        await user.click(screen.getByText("Wartung"));
        expect(texts("Interessen")[0]).toContain("Wartung");
        screen.getByRole("checkbox", { name: "Schulung" }).focus();
        await user.tab();
        expect(screen.queryByRole("checkbox", { name: "Wartung" })).toBeNull();
        expect(grid.contains(document.activeElement)).toBe(true);
    });

    it("has a day with a time in the plan as soon as it is picked, and stays open for the time", async () => {
        const { user, cell, card } = await setup(undefined, {
            table: "task",
            label: "Aufgabe",
            fields: { scheduledend: { kind: "fixed", value: "2026-12-01T10:00" } },
        });
        await user.click(cell("Fälligkeitsdatum", 1));
        await user.keyboard("{Alt>}{ArrowDown}{/Alt}");
        await user.click(screen.getByRole("button", { name: /24\. Dezember 2026/ }));
        expect(within(card).getByRole("button", { name: "1 anders" })).toBeTruthy();
        expect(screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Fälligkeitsdatum, Datensatz 1" }).value).toBe("2026-12-24T10:00");
    });

    it("has a typed day in the plan once its calendar is open", async () => {
        const { user, cell, card } = await setup();
        await user.click(cell("Eingang", 1));
        await user.keyboard("5.12.2026{Alt>}{ArrowDown}{/Alt}");
        expect(within(screen.getByRole("dialog", { name: /Eingang/ })).getByRole("button", { name: /5\. Dezember 2026/, pressed: true })).toBeTruthy();
        expect(within(card).getByRole("button", { name: "1 anders" })).toBeTruthy();
    });

    it("opens its calendar at the first press, also behind a text that is refused", async () => {
        const { user, grid, texts, cell } = await setup();
        await user.click(cell("Eingang", 1));
        await user.keyboard("morgen");
        await user.click(within(grid).getByRole("button", { name: /^Kalender/ }));
        await user.click(screen.getByRole("button", { name: /24\. Dezember 2026/ }));
        expect(texts("Eingang")[0]).toBe("2026-12-24");
        expect(screen.queryByText(/passt nicht zu/)).toBeNull();
    });

    it("is still the same one when its column moves, because the first value puts it on the card", async () => {
        const { user, texts, cell } = await setup(undefined, { ...request, edgeCases: true });
        await user.click(cell("Entfernung", 1));
        await user.keyboard("5{Enter}7{Enter}");
        expect(texts("Entfernung").slice(0, 2)).toEqual(["5", "7"]);
        await user.keyboard("{Escape}");
        await user.click(cell("Beschreibung", 1));
        await user.keyboard("Halle 4");
        await user.click(cell("Wahrscheinlichkeit", 2));
        expect(screen.getByRole("textbox", { name: "Wahrscheinlichkeit, Datensatz 2" })).toBeTruthy();
        expect(texts("Beschreibung")[0]).toBe("Halle 4");
    });

    it("still says what it refused when the user opens another tab", async () => {
        const { user, cell } = await setup();
        await user.click(cell("Volumen", 1));
        await user.keyboard("viel");
        await user.click(screen.getByRole("tab", { name: /^Probleme/ }));
        await user.click(screen.getByRole("tab", { name: /^Datenvorschau/ }));
        expect(screen.getByText(/„viel“ passt nicht zu Volumen/)).toBeTruthy();
        await user.click(screen.getAllByRole("gridcell", { name: "100" })[0] as HTMLElement);
        expect(screen.queryByText(/passt nicht zu/)).toBeNull();
    });

    it("says nothing about it in another collection", async () => {
        const { user, cell } = await setup();
        await user.click(cell("Volumen", 1));
        await user.keyboard("viel{Enter}");
        await user.click(screen.getByRole("tab", { name: /^Sammlungen/ }));
        await user.click(screen.getByRole("button", { name: "Neue Sammlung" }));
        await user.click(screen.queryByRole("button", { name: "Verwerfen und neu beginnen" }) ?? document.body);
        await user.click(screen.getByRole("button", { name: "Anfrage zur Fläche hinzufügen" }));
        await user.click(screen.getByRole("tab", { name: /^Datenvorschau/ }));
        await screen.findByRole("grid", { name: "Vorschau von Anfrage" });
        expect(screen.queryByText(/passt nicht zu/)).toBeNull();
    });

    it("still says what it refused when the user turns to another card", async () => {
        const { user, cell } = await setup();
        await user.click(cell("Volumen", 1));
        await user.keyboard("viel");
        await user.click(screen.getByRole("button", { name: "Firma zur Fläche hinzufügen" }));
        await screen.findByRole("grid", { name: "Vorschau von Firma" });
        expect(screen.getByText(/^Anfrage:/).textContent).toContain("„viel“ passt nicht zu Volumen.");
    });

    it("is copied as one cell, whatever is in it", async () => {
        const { user, texts, cell } = await setup(
            { "1": { fields: { new_beschreibung: "Zeile 1\nZeile 2" } } },
            { ...request, fields: { new_beschreibung: { kind: "fixed", value: "Text" } } },
        );
        await user.click(cell("Beschreibung", 1));
        await user.keyboard("{Escape}");
        // The copy of user-event needs a selected text, a cell has none.
        const setData = vi.fn();
        fireEvent.copy(cell("Beschreibung", 1), { clipboardData: { setData } });
        await user.keyboard("{ArrowDown}");
        await user.paste(setData.mock.calls[0]?.[1] as string);
        expect(texts("Beschreibung")).toEqual(["Zeile 1\nZeile 2", "Zeile 1\nZeile 2", "Text"]);
    });
});

describe("rows from Excel", () => {
    it("can be a copied cell with three decimals, although its text alone could be two numbers", async () => {
        const { user, texts, cell } = await setup({ "1": { fields: { new_volumen: 249.125 } } });
        await user.click(cell("Volumen", 1));
        await user.keyboard("{Escape}");
        const setData = vi.fn();
        fireEvent.copy(cell("Volumen", 1), { clipboardData: { setData } });
        await user.keyboard("{ArrowDown}");
        await user.paste(setData.mock.calls[0]?.[1] as string);
        expect(texts("Volumen")).toEqual(["249.125", "249.125", "100"]);
    });

    it("are pasted into the open cell and fill the ones below and beside it, in one step", async () => {
        const { user, texts, cell } = await setup();
        await user.click(cell("Volumen", 2));
        await user.paste("1\tMesse\r\n2\tWebformular\r\n");
        expect(texts("Volumen")).toEqual(["100", "1", "2"]);
        expect(texts("Kanal")).toEqual(["Telefon", "Messe", "Webformular"]);
        expect(screen.getByText("Datensätze 2–3 gefüllt: Volumen und Kanal.")).toBeTruthy();
        await user.keyboard("{Control>}z{/Control}");
        expect(texts("Volumen")).toEqual(["100", "100", "100"]);
        expect(screen.queryByText(/gefüllt/)).toBeNull();
    });

    it("say in the dialog what they will do before they do it", async () => {
        const { user, texts } = await setup();
        await user.click(screen.getByRole("button", { name: "Aus Excel einfügen" }));
        const dialog = within(screen.getByRole("dialog", { name: "Aus Excel einfügen" }));
        const fill = dialog.getByRole<HTMLButtonElement>("button", { name: "Datensätze füllen" });
        expect(fill.disabled).toBe(true);
        fireEvent.change(dialog.getByRole("textbox", { name: "Kopierte Zeilen" }), {
            target: { value: "Name\tVolumen\tFarbe\nA\t1\trot\nB\tviel\t\nC\t3\t\nD\t4\t" },
        });
        expect(
            within(dialog.getByRole("status"))
                .getAllByText(/./)
                .map((p) => p.textContent),
        ).toEqual([
            "Füllt Datensätze 1–4: Name und Volumen.",
            "Die Karte legt damit 4 Datensätze an.",
            "Weggelassen, weil es nicht passt: „viel“ (Volumen, Datensatz 2).",
            "Weggelassen, weil es keine Spalte dafür gibt: Farbe.",
        ]);
        expect(texts("Volumen")).toEqual(["100", "100", "100"]);
        await user.click(fill);
        expect(texts("Name")).toEqual(["A", "B", "C", "D"]);
        expect(texts("Volumen")).toEqual(["1", "100", "3", "4"]);
    });

    it("say so when there is nothing in them, like a copied empty cell", async () => {
        const { user, texts, cell } = await setup();
        await user.click(cell("Volumen", 1));
        await user.paste("\r\n");
        expect(screen.getByText("Nichts davon passt zu einer Spalte dieser Tabelle.")).toBeTruthy();
        expect(texts("Volumen")).toEqual(["100", "100", "100"]);
    });

    it("say when their first row names too few columns to be the header", async () => {
        const { user, cell } = await setup();
        await user.click(cell("Volumen", 1));
        await user.paste("Nr\tDatum\tVolumen\r\n7\tmorgen\t20\r\n");
        expect(screen.getByText("Die erste Zeile zählt als Datensatz, weil diese Tabelle von ihren Namen nur „Volumen“ kennt.")).toBeTruthy();
    });

    it("go behind the records with values of their own, unless the user says otherwise", async () => {
        const { user, texts } = await setup({ "1": { fields: { new_volumen: 1500 } } });
        await user.click(screen.getByRole("button", { name: "Aus Excel einfügen" }));
        const dialog = within(screen.getByRole("dialog", { name: "Aus Excel einfügen" }));
        const said = () => dialog.getByRole("status").textContent;
        fireEvent.change(dialog.getByRole("textbox", { name: "Kopierte Zeilen" }), { target: { value: "Volumen\n1\n2" } });
        expect(said()).toBe("Füllt Datensätze 2–3: Volumen.");
        const start = dialog.getByRole<HTMLInputElement>("spinbutton", { name: "Ab Datensatz" });
        expect(start.value).toBe("2");
        await user.clear(start);
        expect(dialog.getByRole<HTMLButtonElement>("button", { name: "Datensätze füllen" }).disabled).toBe(true);
        await user.type(start, "5000");
        expect(said()).toBe("Weggelassen: 2 Zeilen, weil die Karte höchstens 1.000 Datensätze anlegt.");
        await user.clear(start);
        await user.type(start, "1");
        expect(said()).toContain("Überschreibt, was du für Datensatz 1 festgelegt hast.");
        await user.click(dialog.getByRole("button", { name: "Datensätze füllen" }));
        expect(texts("Volumen")).toEqual(["1", "2", "100"]);
    });
});

describe("the card of records that differ", () => {
    it("says how many of the records that are not shown do", async () => {
        const { user } = await setup({ "2": { fields: { new_volumen: 1 } }, "150": { fields: { new_volumen: 2 } } });
        const count = screen.getByRole("spinbutton", { name: "Anzahl" });
        await user.clear(count);
        await user.type(count, "200{Enter}");
        expect(screen.getByText("Zeigt 100 von 200 Datensätzen. 1 der übrigen hat eigene Werte.")).toBeTruthy();
    });

    it("says how many do, column by column, and leads to them", async () => {
        const { user, cell, card, inspector } = await setup();
        await user.click(cell("Volumen", 1));
        await user.keyboard("1{Enter}2{Enter}");
        await user.click(cell("Status", 1));
        await user.click(screen.getByRole("option", { name: "Inaktiv: Abgelehnt" }));
        expect(within(card).getByText("Status: Standard").textContent).toContain("1 anders");
        expect(inspector.getByText(/2 Datensätze weichen ab/)).toBeTruthy();

        await user.click(screen.getByRole("tab", { name: /^Probleme/ }));
        expect(screen.queryByRole("grid")).toBeNull();
        await user.click(within(card).getByRole("button", { name: "2 anders" }));
        expect(screen.getByRole("grid", { name: "Vorschau von Anfrage" })).toBeTruthy();
    });

    it("has a problem that names the record when a file brings a value that does not fit", async () => {
        const { user } = await setup({ "2": { fields: { new_volumen: "viel" } } });
        await user.click(screen.getByRole("tab", { name: /^Probleme/ }));
        expect(screen.getByText(/Datensatz 2: Der Wert für „Volumen“ passt nicht zur Spalte/)).toBeTruthy();
    });
});
