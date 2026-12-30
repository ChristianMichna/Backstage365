/** Every type of column has an input that needs no syntax: a calendar, a list to tick, options, suggestions. The text forms keep working. */
import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { editCard } from "../support/inspector";
import { pick } from "../support/pick";
import { openPlan } from "../support/planApp";

/** The plan with one column on one card, and the fields of the inspector. */
async function withColumn(table: string, column: string) {
    const plan = await openPlan(table);
    await plan.addColumn(table, column);
    const inspector = within(await editCard(plan.user, table));
    return { ...plan, inspector, fields: async () => (await plan.exported()).nodes[0]?.fields };
}

describe("a date column", () => {
    it("offers a calendar while it is empty and takes the day that is clicked", async () => {
        const { user, inspector, fields } = await withColumn("Kontakt", "Geburtstag (birthdate)");
        await user.click(inspector.getByRole("button", { name: "Kalender für Geburtstag" }));
        const calendar = within(screen.getByRole("dialog", { name: "Kalender für Geburtstag" }));
        const today = new Date();
        const fifteenth = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 15));
        const name = new Intl.DateTimeFormat("de", { dateStyle: "full", timeZone: "UTC" }).format(fifteenth);
        await user.click(calendar.getByRole("button", { name }));
        expect(screen.queryByRole("dialog")).toBeNull();
        expect(await fields()).toEqual({ birthdate: { kind: "fixed", value: fifteenth.toISOString().slice(0, 10) } });
    });

    it("opens on the month of its value, weeks starting on Monday, and moves between the months", async () => {
        const { user, inspector, fields } = await withColumn("Kontakt", "Geburtstag (birthdate)");
        await user.type(inspector.getByRole("textbox", { name: "Wert für Geburtstag" }), "2024-01-31{Enter}");
        await user.click(inspector.getByRole("button", { name: "Kalender für Geburtstag" }));
        const calendar = within(screen.getByRole("dialog", { name: "Kalender für Geburtstag" }));
        expect(calendar.getByText("Januar 2024")).toBeTruthy();
        expect(calendar.getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"]);
        expect(calendar.getByRole("button", { name: "Mittwoch, 31. Januar 2024", pressed: true })).toBeTruthy();
        await user.click(calendar.getByRole("button", { name: "Nächster Monat" }));
        await user.click(calendar.getByRole("button", { name: "Donnerstag, 29. Februar 2024" }));
        expect(await fields()).toEqual({ birthdate: { kind: "fixed", value: "2024-02-29" } });
    });

    it("is used with the keyboard: the arrows move the day over the end of a month, Enter takes it, Escape closes without a change", async () => {
        const { user, inspector, fields } = await withColumn("Kontakt", "Geburtstag (birthdate)");
        await user.type(inspector.getByRole("textbox", { name: "Wert für Geburtstag" }), "2024-01-31{Enter}");
        const button = inspector.getByRole("button", { name: "Kalender für Geburtstag" });
        await user.click(button);
        await user.keyboard("{ArrowRight}{ArrowDown}{Escape}");
        expect(screen.queryByRole("dialog")).toBeNull();
        expect(document.activeElement).toBe(button);
        expect(await fields()).toEqual({ birthdate: { kind: "fixed", value: "2024-01-31" } });

        await user.click(button);
        await user.keyboard("{ArrowRight}{ArrowDown}{Enter}");
        expect(await fields()).toEqual({ birthdate: { kind: "fixed", value: "2024-02-08" } });
    });

    it("takes a day counted from the run, which stays true when the plan is used later", async () => {
        const { user, inspector, fields } = await withColumn("Kontakt", "Geburtstag (birthdate)");
        await user.click(inspector.getByRole("button", { name: "Kalender für Geburtstag" }));
        await user.click(screen.getByRole("button", { name: "+7 Tage" }));
        expect(await fields()).toEqual({ birthdate: { kind: "fixed", value: "today+7d" } });
    });

    it("asks for the time as well when the column has one", async () => {
        const { user, inspector, fields } = await withColumn("Aufgabe", "Fälligkeitsdatum (scheduledend)");
        await user.type(inspector.getByRole("textbox", { name: "Wert für Fälligkeitsdatum" }), "2027-01-10T08:15{Enter}");
        await user.click(inspector.getByRole("button", { name: "Kalender für Fälligkeitsdatum" }));
        await user.click(screen.getByRole("button", { name: "Donnerstag, 14. Januar 2027" }));
        // The day keeps the time, and the calendar stays open for it.
        expect(inspector.getByRole<HTMLInputElement>("textbox", { name: "Wert für Fälligkeitsdatum" }).value).toBe("2027-01-14T08:15");
        const time = screen.getByLabelText("Uhrzeit (UTC)");
        await user.clear(time);
        await user.type(time, "14:30{Enter}");
        expect(await fields()).toEqual({ scheduledend: { kind: "fixed", value: "2027-01-14T14:30" } });
    });

    it("keeps the time that was typed when the user goes on somewhere else", async () => {
        const { user, inspector, fields } = await withColumn("Aufgabe", "Fälligkeitsdatum (scheduledend)");
        await user.type(inspector.getByRole("textbox", { name: "Wert für Fälligkeitsdatum" }), "2027-01-10T08:15{Enter}");
        await user.click(inspector.getByRole("button", { name: "Kalender für Fälligkeitsdatum" }));
        const time = screen.getByLabelText("Uhrzeit (UTC)");
        await user.clear(time);
        await user.type(time, "14:30");
        await user.click(screen.getByRole("tab", { name: /^Probleme/ }));
        expect(screen.queryByRole("dialog")).toBeNull();
        expect(await fields()).toEqual({ scheduledend: { kind: "fixed", value: "2027-01-10T14:30" } });
    });

    it("keeps the keys to itself while it is open", async () => {
        const { user, inspector, exported } = await withColumn("Aufgabe", "Fälligkeitsdatum (scheduledend)");
        await user.type(inspector.getByRole("textbox", { name: "Wert für Fälligkeitsdatum" }), "2027-01-10T08:15{Enter}");
        await user.click(inspector.getByRole("button", { name: "Kalender für Fälligkeitsdatum" }));
        // Ctrl+D would duplicate the card, and Alt with the down arrow opened the calendar.
        await user.keyboard("{Control>}d{/Control}{Alt>}{ArrowDown}{/Alt}");
        const time = screen.getByLabelText("Uhrzeit (UTC)");
        await user.clear(time);
        await user.type(time, "14:30{Enter}");
        expect(document.activeElement).toBe(time);
        await user.keyboard("{Escape}");
        expect(screen.queryByRole("dialog")).toBeNull();
        expect(document.activeElement).toBe(inspector.getByRole("button", { name: "Kalender für Fälligkeitsdatum" }));
        const { nodes } = await exported();
        expect(nodes.map((n) => n.fields)).toEqual([{ scheduledend: { kind: "fixed", value: "2027-01-10T14:30" } }]);
    });

    it("opens on the date that was just typed", async () => {
        const { user, inspector } = await withColumn("Kontakt", "Geburtstag (birthdate)");
        await user.type(inspector.getByRole("textbox", { name: "Wert für Geburtstag" }), "1990-05-17{Alt>}{ArrowDown}{/Alt}");
        expect(document.activeElement).toBe(screen.getByRole("button", { name: "Donnerstag, 17. Mai 1990", pressed: true }));
    });

    it.each(["2024-13-45", "0000-01-01"])("opens on today for %s from a file, which is no date Dataverse takes", async (date) => {
        const { user, inspector, card, importEdited } = await withColumn("Kontakt", "Geburtstag (birthdate)");
        await user.type(inspector.getByRole("textbox", { name: "Wert für Geburtstag" }), "2024-01-31{Enter}");
        await importEdited("2024-01-31", date);
        await within(card("Kontakt")).findByText(date);
        const imported = within(await editCard(user, "Kontakt"));
        await user.click(imported.getByRole("button", { name: "Kalender für Geburtstag" }));
        expect(within(screen.getByRole("dialog")).queryByRole("button", { pressed: true, name: /\d{4}$/ })).toBeNull();
        expect(document.activeElement?.getAttribute("aria-current")).toBe("date");
    });

    it("ends with the last year Dataverse knows", async () => {
        const { user, inspector } = await withColumn("Kontakt", "Geburtstag (birthdate)");
        await user.type(inspector.getByRole("textbox", { name: "Wert für Geburtstag" }), "9999-12-31{Enter}");
        await user.click(inspector.getByRole("button", { name: "Kalender für Geburtstag" }));
        const calendar = within(screen.getByRole("dialog"));
        await user.click(calendar.getByRole("button", { name: "Nächster Monat" }));
        expect(calendar.getByText("Dezember 9999")).toBeTruthy();
    });

    it("closes its calendar when the user goes back into the box to type", async () => {
        const { user, inspector } = await withColumn("Kontakt", "Geburtstag (birthdate)");
        await user.click(inspector.getByRole("button", { name: "Kalender für Geburtstag" }));
        const box = inspector.getByRole("textbox", { name: "Wert für Geburtstag" });
        await user.click(box);
        expect(screen.queryByRole("dialog")).toBeNull();
        expect(document.activeElement).toBe(box);
    });

    it("takes a day without a time and adds noon when the column has a time", async () => {
        const { user, inspector, fields } = await withColumn("Aufgabe", "Fälligkeitsdatum (scheduledend)");
        await user.type(inspector.getByRole("textbox", { name: "Wert für Fälligkeitsdatum" }), "2027-05-05{Enter}");
        expect(await fields()).toEqual({ scheduledend: { kind: "fixed", value: "2027-05-05T12:00" } });
    });

    it("has no time to set while the day is counted from the run, so that this is not lost", async () => {
        const { user, inspector, fields } = await withColumn("Aufgabe", "Fälligkeitsdatum (scheduledend)");
        await user.type(inspector.getByRole("textbox", { name: "Wert für Fälligkeitsdatum" }), "today+7d{Enter}");
        await user.click(inspector.getByRole("button", { name: "Kalender für Fälligkeitsdatum" }));
        const time = screen.getByLabelText<HTMLInputElement>("Uhrzeit (UTC)");
        expect(time.disabled).toBe(true);
        const day = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
        await user.click(screen.getByRole("button", { pressed: true, name: /\d{4}$/ }));
        expect(time.disabled).toBe(false);
        expect(await fields()).toEqual({ scheduledend: { kind: "fixed", value: `${day}T12:00` } });
    });
});

describe("a column with several choices", () => {
    it("is a list to tick, which stays open until everything is chosen", async () => {
        const { user, inspector, card, fields } = await withColumn("Anfrage", "Interessen (new_interessen)");
        await user.click(inspector.getByRole("button", { name: "Wert für Interessen: automatisch" }));
        await user.click(screen.getByRole("checkbox", { name: "Schulung" }));
        await user.click(screen.getByRole("checkbox", { name: "Beratung" }));
        expect(within(card("Anfrage")).getByRole("button", { name: "Wert für Interessen: Beratung; Schulung" })).toBeTruthy();
        await user.keyboard("{Escape}");
        expect(screen.queryByRole("checkbox", { name: "Schulung" })).toBeNull();
        await user.click(screen.getByRole("tab", { name: /^Datenvorschau/ }));
        expect(within(screen.getByRole("tabpanel")).getByText("Beratung; Schulung")).toBeTruthy();
        expect(await fields()).toEqual({ new_interessen: { kind: "fixed", value: "100000000,100000002" } });
    });

    it("goes back to automatic when nothing is ticked any more", async () => {
        const { user, inspector, fields } = await withColumn("Anfrage", "Interessen (new_interessen)");
        await user.click(inspector.getByRole("button", { name: "Wert für Interessen: automatisch" }));
        await user.click(screen.getByRole("checkbox", { name: "Wartung" }));
        await user.click(screen.getByRole("checkbox", { name: "Wartung" }));
        expect(await fields()).toEqual({ new_interessen: { kind: "generated" } });
    });
});

describe("a box to type into", () => {
    it("says so as soon as it is clicked, because empty it looks like a list to choose from", async () => {
        const { user, inspector } = await withColumn("Kontakt", "Vorname (firstname)");
        const box = inspector.getByRole<HTMLInputElement>("textbox", { name: "Wert für Vorname" });
        await user.click(box);
        expect(box.placeholder).toBe("Wert eingeben");
        await user.tab();
        expect(box.placeholder).toBe("automatisch");
    });

    it("shows how a date is written", async () => {
        const { user, inspector } = await withColumn("Kontakt", "Geburtstag (birthdate)");
        const box = inspector.getByRole<HTMLInputElement>("textbox", { name: "Wert für Geburtstag" });
        await user.click(box);
        expect(box.placeholder).toBe("JJJJ-MM-TT");
    });
});

describe("suggestions", () => {
    it("are no stop on the way from value to value, but open from the box with Alt and the down arrow", async () => {
        const { user, inspector, card, addColumn } = await withColumn("Kontakt", "Vorname (firstname)");
        await addColumn("Kontakt", "Geburtstag (birthdate)");
        const values = within(card("Kontakt"));
        await user.click(values.getByRole("textbox", { name: "Wert für Vorname" }));
        await user.tab();
        expect(document.activeElement).toBe(values.getByRole("textbox", { name: "Wert für Geburtstag" }));

        await user.click(inspector.getByRole("textbox", { name: "Wert für Vorname" }));
        await user.keyboard("{Alt>}{ArrowDown}{/Alt}");
        expect(screen.getByRole("menu", { name: "Vorschläge für Vorname" })).toBeTruthy();
    });

    it("fill a text with a kind of made-up value", async () => {
        const { user, inspector, fields } = await withColumn("Kontakt", "Vorname (firstname)");
        await user.click(inspector.getByRole("button", { name: "Vorschläge für Vorname" }));
        await user.click(screen.getByRole("menuitem", { name: /^Ort/ }));
        expect(await fields()).toEqual({ firstname: { kind: "faker", category: "city" } });
    });

    it("put a form into the box of a number, ready to be changed", async () => {
        const { user, inspector, fields } = await withColumn("Anfrage", "Wahrscheinlichkeit (new_wahrscheinlichkeit)");
        await user.click(inspector.getByRole("button", { name: "Vorschläge für Wahrscheinlichkeit" }));
        await user.click(screen.getByRole("menuitem", { name: /^Zufällige Zahl/ }));
        const box = inspector.getByRole<HTMLInputElement>("textbox", { name: "Wert für Wahrscheinlichkeit" });
        expect(box.value).toBe("range(1, 100)");
        expect(document.activeElement).toBe(box);
        await user.clear(box);
        await user.type(box, "range(20, 40){Enter}");
        expect(await fields()).toEqual({ new_wahrscheinlichkeit: { kind: "range", min: 20, max: 40 } });
    });
});

describe("a menu of suggestions", () => {
    it("closes when the plan is zoomed, because its box moves away", async () => {
        const { user, inspector } = await withColumn("Kontakt", "Vorname (firstname)");
        await user.click(inspector.getByRole("button", { name: "Vorschläge für Vorname" }));
        expect(screen.getByRole("menu")).toBeTruthy();
        fireEvent.wheel(screen.getByRole("main", { name: "Plan" }));
        expect(screen.queryByRole("menu")).toBeNull();
    });
});

describe("the other columns", () => {
    it("takes a sample picture from a list", async () => {
        const { user, inspector, card, fields } = await withColumn("Kontakt", "Bild (entityimage)");
        await pick(user, inspector.getByRole("combobox", { name: "Wert für Bild" }), "Beispielbild");
        // The overview of the card says it in the same words.
        await user.click(screen.getByRole("button", { name: "Anfrage zur Fläche hinzufügen" }));
        expect(within(card("Kontakt")).getByText("Beispielbild")).toBeTruthy();
        expect(await fields()).toEqual({ entityimage: { kind: "file", format: "png" } });
    });

    it("keeps the line breaks of a long text, but not one at its end", async () => {
        const { user, inspector, fields } = await withColumn("Kontakt", "Beschreibung (description)");
        await user.type(inspector.getByRole("textbox", { name: "Wert für Beschreibung" }), "Erste Zeile{Enter}Zweite Zeile{Enter}");
        await user.tab();
        expect(await fields()).toEqual({ description: { kind: "fixed", value: "Erste Zeile\nZweite Zeile" } });
    });

    it("reads a decimal comma, but not one that could separate thousands", async () => {
        const { user, inspector, fields } = await withColumn("Anfrage", "Volumen (new_volumen)");
        const box = inspector.getByRole("textbox", { name: "Wert für Volumen" });
        await user.type(box, "12,5{Enter}");
        expect(await fields()).toEqual({ new_volumen: { kind: "fixed", value: 12.5 } });
        for (const typed of ["1,500", "1.500", "1.500 | 2"]) {
            await user.clear(box);
            await user.type(box, `${typed}{Enter}`);
            expect(await screen.findByText("Das können zwei Zahlen sein. Schreib 1500 oder 1,5.")).toBeTruthy();
            await user.click(screen.getByRole("button", { name: "Meldung schließen" }));
        }
    });
});
