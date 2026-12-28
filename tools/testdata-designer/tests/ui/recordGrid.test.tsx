/**
 * The data preview is a table to work in: a cell takes a value for one record, by click, by keyboard or pasted from Excel, and the card
 * says how many of its records differ from it.
 */
import { fireEvent, render, screen, within } from "@testing-library/react";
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

/** Three requests with a volume, a channel and a date of receipt, shown in the preview. */
async function setup(records?: object) {
    const user = userEvent.setup();
    const collection = {
        format: "tdg-collection",
        version: 1,
        name: "Anfragen",
        scenarios: [
            {
                id: "s1",
                name: "S",
                nodes: [
                    {
                        id: "n1",
                        table: "new_anfrage",
                        alias: null,
                        count: 3,
                        position: { x: 0, y: 0 },
                        fields: {
                            new_volumen: { kind: "fixed", value: 100 },
                            new_kanal: { kind: "fixed", value: 100000001 },
                            new_eingang: { kind: "fixed", value: "2026-12-01" },
                        },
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
    const inspector = within(await editCard(user, "Anfrage"));
    await user.click(screen.getByRole("tab", { name: /^Datenvorschau/ }));
    const grid = await screen.findByRole("grid", { name: "Vorschau von Anfrage" });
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
    const card = within(screen.getByRole("main", { name: "Plan" })).getByRole("group", { name: "Karte Anfrage" });
    return { user, grid, texts, cell, card, inspector };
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
        await user.clear(box);
        await user.type(box, "20{Enter}");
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
});

describe("rows from Excel", () => {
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
