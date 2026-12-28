/** Values are entered on the cards of the canvas: the selected card has a field per column, the others show their values as text. */
import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { editCard } from "../support/inspector";
import { pick } from "../support/pick";
import { openPlan } from "../support/planApp";

/** A click where a card could be dragged. Only the click: dragging listens to the press and cannot handle the one of user-event. */
const clickOnCard = (element: HTMLElement) => fireEvent.click(element);

describe("values on a card", () => {
    it("are typed into the selected card and show as text once another card is selected", async () => {
        const { user, card, addColumn, exported } = await openPlan("Kontakt", "Anfrage");
        await addColumn("Kontakt", "Vorname (firstname)");
        await user.type(within(card("Kontakt")).getByRole("textbox", { name: "Wert für Vorname" }), "Mia{Enter}");
        expect((await exported()).nodes[0]?.fields).toEqual({ firstname: { kind: "fixed", value: "Mia" } });
        // The inspector shows the same value.
        expect(within(await editCard(user, "Kontakt")).getByRole<HTMLInputElement>("textbox", { name: "Wert für Vorname" }).value).toBe("Mia");

        await editCard(user, "Anfrage");
        expect(within(card("Kontakt")).queryByRole("textbox")).toBeNull();
        expect(within(card("Kontakt")).getByText("Mia")).toBeTruthy();
    });

    it("can be typed right after one click on the value of a card that is not selected", async () => {
        const { user, card, addColumn, exported } = await openPlan("Kontakt", "Anfrage");
        await addColumn("Kontakt", "Vorname (firstname)");
        await addColumn("Kontakt", "Beschreibung (description)");
        await editCard(user, "Anfrage");

        const row = within(card("Kontakt")).getByText("Beschreibung").closest("li");
        if (!row) throw new Error("The column has no row.");
        clickOnCard(within(row).getByText("automatisch"));
        await user.keyboard("Stammkunde{Enter}");
        expect((await exported()).nodes[0]?.fields).toEqual({ firstname: { kind: "generated" }, description: { kind: "fixed", value: "Stammkunde" } });
    });

    it("opens the options with one click on a choice of a card that is not selected", async () => {
        const { user, card, addColumn, exported } = await openPlan("Kontakt", "Anfrage");
        await addColumn("Kontakt", "Geschlecht (gendercode)");
        await editCard(user, "Anfrage");
        clickOnCard(within(card("Kontakt")).getByText("automatisch"));
        await user.click(await screen.findByRole("option", { name: "Weiblich" }));
        expect((await exported()).nodes[0]?.fields).toEqual({ gendercode: { kind: "fixed", value: 2 } });
    });

    it("go back to automatic when emptied, and the column stays on the card", async () => {
        const { user, card, addColumn, exported } = await openPlan("Kontakt");
        await addColumn("Kontakt", "Vorname (firstname)");
        const field = within(card("Kontakt")).getByRole("textbox", { name: "Wert für Vorname" });
        await user.type(field, "Mia{Enter}");
        await user.clear(field);
        await user.tab();
        expect((await exported()).nodes[0]?.fields).toEqual({ firstname: { kind: "generated" } });
    });

    it("link an empty lookup to a card that fits", async () => {
        const { user, card, exported } = await openPlan("Kontakt", "Anfrage");
        await editCard(user, "Anfrage");
        await pick(user, await within(card("Anfrage")).findByRole("combobox", { name: "Ziel von Kunde" }), "Kontakt");
        const { nodes, edges } = await exported();
        expect(edges).toMatchObject([{ from: nodes[1]?.id, to: nodes[0]?.id, column: "new_kundeid" }]);
    });
});
