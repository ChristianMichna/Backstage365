/**
 * Someone who never saw the tool: the empty canvas says what to do, cards that are not linked say how to link them, and what
 * is typed shows on the card. German texts, through the same controls a user has.
 */
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { createNoInvocation } from "../../src/adapters/browser/noInvocation";
import { createFakeDataverseClient } from "../../src/adapters/fake/fakeDataverseClient";
import { createFakeDataverseWriter } from "../../src/adapters/fake/fakeDataverseWriter";
import { App } from "../../src/ui/App";
import { editCard } from "../support/inspector";
import { memoryClipboard } from "../support/memoryClipboard";
import { memoryFiles } from "../support/memoryFiles";
import { memoryLinks } from "../support/memoryLinks";

let user: ReturnType<typeof userEvent.setup>;

beforeEach(async () => {
    user = userEvent.setup();
    render(
        <App
            invocation={createNoInvocation()}
            client={createFakeDataverseClient()}
            writer={createFakeDataverseWriter()}
            hostMode="light"
            locale="de"
            files={memoryFiles(null).files}
            clipboard={memoryClipboard().clipboard}
            links={memoryLinks().links}
        />,
    );
    await screen.findByRole("list", { name: "Tabellen" });
});

const canvas = () => within(screen.getByRole("main", { name: "Plan" }));
const add = async (name: string) => user.click(await screen.findByRole("button", { name: `${name} zur Fläche hinzufügen` }));

describe("the empty canvas", () => {
    it("names the three steps and goes away with the first card", async () => {
        const steps = within(canvas().getByRole("list", { name: "So entsteht ein Plan" })).getAllByRole("listitem");
        expect(steps.map((s) => s.querySelector("strong")?.textContent)).toEqual(["Tabellen hinzufügen", "Karten verknüpfen", "Lauf starten"]);
        await add("Kontakt");
        await waitFor(() => expect(canvas().queryByRole("list", { name: "So entsteht ein Plan" })).toBeNull());
    });

    it("offers to open the tables while they are hidden, because the first step needs them", async () => {
        expect(canvas().queryByRole("button", { name: "Tabellen einblenden" })).toBeNull();
        await user.click(screen.getByRole("button", { name: "Tabellen ausblenden (Strg+B)" }));
        await user.click(canvas().getByRole("button", { name: "Tabellen einblenden" }));
        expect(await screen.findByRole("button", { name: "Kontakt zur Fläche hinzufügen" })).toBeTruthy();
        expect(canvas().queryByRole("button", { name: "Tabellen einblenden" })).toBeNull();
    });

    it("offers a record of the environment as a start", async () => {
        await user.click(canvas().getByRole("button", { name: "Vorhandener Datensatz" }));
        expect(await screen.findByRole("dialog", { name: "Vorhandenen Datensatz kopieren" })).toBeTruthy();
    });

    it("offers the saved collections as soon as there is one", async () => {
        expect(canvas().queryByRole("button", { name: "Gespeicherte Sammlung" })).toBeNull();
        await user.click(screen.getByRole("button", { name: "Speichern" }));
        await user.type(within(screen.getByRole("dialog")).getByRole("textbox"), "Vertrieb{Enter}");
        await user.click(await canvas().findByRole("button", { name: "Gespeicherte Sammlung" }));
        expect(await screen.findByRole("list", { name: "Gespeicherte Sammlungen" })).toBeTruthy();
    });
});

describe("cards that are not linked", () => {
    it("says how to link them until there is a link", async () => {
        const hint = /Noch nicht verknüpft/;
        await add("Firma");
        expect(canvas().queryByText(hint)).toBeNull();
        await add("Kontakt");
        expect(await canvas().findByText(hint)).toBeTruthy();
        const inspector = within(await editCard(user, "Kontakt"));
        await user.click(await inspector.findByRole("button", { name: /^Verknüpfen: Kontakt → Firma/ }));
        expect(canvas().queryByText(hint)).toBeNull();
        expect(inspector.queryByRole("button", { name: /^Verknüpfen:/ })).toBeNull();
        expect(within(await canvas().findByRole("group", { name: "Karte Kontakt" })).getByText(/→ Firma/)).toBeTruthy();

        // A plan with links: only the selected card is meant, so cards that stand alone on purpose do not nag.
        await add("Anfrage");
        expect(await canvas().findByText(hint)).toBeTruthy();
        await editCard(user, "Firma");
        expect(canvas().queryByText(hint)).toBeNull();
    });

    it("offers every card a new one can be linked with, also when one of them fits several columns", async () => {
        for (const name of ["Firma", "Kontakt", "E-Mail"]) await add(name);
        const inspector = within(await editCard(user, "E-Mail"));
        for (const card of ["Firma", "Kontakt"])
            expect(await inspector.findByRole("button", { name: `Verknüpfen: E-Mail → ${card} (Empfänger)` })).toBeTruthy();
    });

    it("stays quiet when the tables have no lookup to each other", async () => {
        await add("Price List");
        await add("Team");
        const inspector = within(await editCard(user, "Team"));
        await inspector.findByRole("combobox", { name: "Spalte hinzufügen" });
        expect(canvas().queryByText(/Noch nicht verknüpft/)).toBeNull();
        expect(inspector.queryByRole("button", { name: /^Verknüpfen:/ })).toBeNull();
    });
});

describe("the inspector", () => {
    it("shows a new count on the card while the field still has the focus", async () => {
        await add("Kontakt");
        const count = within(await editCard(user, "Kontakt")).getByRole<HTMLInputElement>("spinbutton", { name: "Anzahl" });
        await user.clear(count);
        await user.type(count, "12");
        const card = await canvas().findByRole("group", { name: "Karte Kontakt" });
        await waitFor(() => expect(within(card).getByText("12")).toBeTruthy(), { timeout: 2000 });
        expect(document.activeElement).toBe(count);
        // One change for the whole number: undo goes back to the count before the typing.
        await user.click(canvas().getByRole("button", { name: "Rückgängig" }));
        expect(within(card).queryByText("12")).toBeNull();
        expect(within(card).getByText("1")).toBeTruthy();
    });

    it("replaces the count that is typed right after a link was added", async () => {
        await add("Firma");
        await add("Kontakt");
        const inspector = within(await editCard(user, "Kontakt"));
        await user.click(await inspector.findByRole("button", { name: /^Verknüpfen: Kontakt → Firma/ }));
        const count = inspector.getByRole<HTMLInputElement>("spinbutton", { name: "Anzahl" });
        await waitFor(() => expect(document.activeElement).toBe(count));
        await user.keyboard("4");
        expect(count.value).toBe("4");
    });

    it("adds the card a required lookup needs", async () => {
        await add("Anfrage");
        const inspector = within(await editCard(user, "Anfrage"));
        await user.click(await inspector.findByRole("button", { name: "Kunde mit einer neuen Karte Kontakt verknüpfen" }));
        expect(await canvas().findByRole("group", { name: "Karte Kontakt" })).toBeTruthy();
        expect(within(await canvas().findByRole("group", { name: "Karte Anfrage" })).getByText(/→ Kontakt/)).toBeTruthy();
    });
});
