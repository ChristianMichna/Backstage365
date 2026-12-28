/**
 * What somebody sees who runs the tool for the first time: the confirmation says first what is created, the run tab which card got
 * what, and the cleanup tab offers to delete it before it explains how to do that by hand.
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
    await user.click(await screen.findByRole("button", { name: "Firma zur Fläche hinzufügen" }));
    await user.click(await screen.findByRole("button", { name: "Kontakt zur Fläche hinzufügen" }));
    const contact = within(await editCard(user, "Kontakt"));
    await user.click(await contact.findByRole("button", { name: /^Verknüpfen: Kontakt → Firma/ }));
    const count = contact.getByRole("spinbutton", { name: "Anzahl" });
    await user.clear(count);
    await user.type(count, "3{Enter}");
});

/** True when `first` comes before `second` in the document, which is the order it is seen and read in. */
const before = (first: Element, second: Element) => Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
const foldedAway = (element: Element) => element.closest("details")?.open === false;

async function confirm() {
    await user.click(screen.getByRole("button", { name: "Lauf starten" }));
    const dialog = within(screen.getByRole("dialog", { name: "Datensätze anlegen?" }));
    await waitFor(() => expect(dialog.getByRole<HTMLButtonElement>("button", { name: "Anlegen" }).disabled).toBe(false));
    return dialog;
}

async function runPlan() {
    await user.click((await confirm()).getByRole("button", { name: "Anlegen" }));
    await screen.findByText("4 von 4 angelegt");
}

describe("the confirmation", () => {
    it("says what is created before what may get in the way, and folds away what most runs do not need", async () => {
        const dialog = await confirm();
        const cards = dialog.getByRole("button", { name: /^Kontakt/ });
        expect(before(cards, dialog.getByText(/reagiert Automatisierung/))).toBe(true);
        expect(before(cards, dialog.getByText("Namen beginnen mit"))).toBe(true);
        expect(foldedAway(dialog.getByText("Schätzung"))).toBe(true);
        expect(foldedAway(dialog.getByText("Als Benutzer ausführen (optional)"))).toBe(true);
        await user.click(dialog.getByText("Lauf als anderer Benutzer, Dauer und Last"));
        expect(foldedAway(dialog.getByText("Schätzung"))).toBe(false);
    });
});

describe("the run tab", () => {
    it("says how many records each card got and which card a record belongs to", async () => {
        await runPlan();
        const cards = within(screen.getByRole("list", { name: "Angelegt je Karte" })).getAllByRole("listitem");
        expect(cards.map((c) => c.textContent)).toEqual([expect.stringMatching(/Firma1$/), expect.stringMatching(/Kontakt3$/)]);
        const records = within(screen.getByRole("list", { name: "Zuletzt angelegt" })).getAllByRole("listitem");
        expect(records.filter((r) => r.textContent.startsWith("Kontakt"))).toHaveLength(3);
        expect(records.filter((r) => r.textContent.startsWith("Firma"))).toHaveLength(1);
    });

    it("shows the records before the values Dataverse calculates", async () => {
        await runPlan();
        expect(before(screen.getByRole("list", { name: "Zuletzt angelegt" }), screen.getByRole("region", { name: "Berechnete Werte" }))).toBe(true);
    });
});

describe("the cleanup tab", () => {
    it("offers to delete the records of the run first and folds away how to do it by hand", async () => {
        await runPlan();
        await user.click(screen.getByRole("button", { name: "Diesen Lauf aufräumen" }));
        const remove = screen.getByRole("button", { name: /^4 Datensätze von \w+ löschen$/ });
        expect(before(remove, screen.getByRole("button", { name: "Stattdessen Massenlöschauftrag anlegen" }))).toBe(true);
        const byHand = screen.getByText("Selbst in Dynamics 365 löschen");
        expect(before(remove, byHand)).toBe(true);
        expect(foldedAway(screen.getByText(/Mit einem Massenlöschauftrag löscht Dataverse/))).toBe(true);
        await user.click(byHand);
        expect(within(screen.getByRole("list", { name: "Löschreihenfolge" })).getAllByRole("heading")).toHaveLength(2);
    });
});
