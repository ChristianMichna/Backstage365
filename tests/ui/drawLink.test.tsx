/**
 * A line drawn from card to card: it links, asks which lookup, or says why not. jsdom has no layout, so the test says what lies
 * under the pointer; everything after that (React Flow's drag, the canvas, the plan) is the real thing.
 */
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createNoInvocation } from "../../src/adapters/browser/noInvocation";
import { createFakeDataverseClient } from "../../src/adapters/fake/fakeDataverseClient";
import { createFakeDataverseWriter } from "../../src/adapters/fake/fakeDataverseWriter";
import { App } from "../../src/ui/App";
import { editCard } from "../support/inspector";
import { memoryClipboard } from "../support/memoryClipboard";
import { memoryFiles } from "../support/memoryFiles";
import { memoryLinks } from "../support/memoryLinks";

let user: ReturnType<typeof userEvent.setup>;
let underPointer: Element | null = null;

beforeEach(async () => {
    user = userEvent.setup();
    document.elementFromPoint = () => underPointer;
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

afterEach(() => {
    underPointer = null;
    Reflect.deleteProperty(document, "elementFromPoint");
});

const canvas = () => within(screen.getByRole("main", { name: "Plan" }));
const card = (name: string) => canvas().findByRole("group", { name: `Karte ${name}` });
const start = (name: string) => canvas().getByRole("img", { name: `Verweisanfang von ${name}` });
const target = (name: string) => canvas().getByRole("img", { name: `Verweisziel von ${name}` });
const menu = () => screen.findByRole("menu", { name: "Welcher Verweis verknüpft die beiden Karten?" });

async function add(...names: string[]) {
    for (const name of names) {
        await user.click(await screen.findByRole("button", { name: `${name} zur Fläche hinzufügen` }));
        await card(name);
    }
}

function draw(from: Element, to: Element) {
    fireEvent.mouseDown(from, { button: 0, clientX: 10, clientY: 10 });
    underPointer = to;
    for (const clientX of [400, 500]) {
        fireEvent.pointerMove(to, { clientX, clientY: 300 });
        fireEvent.mouseMove(to, { clientX, clientY: 300 });
    }
    fireEvent.mouseUp(to, { clientX: 500, clientY: 300 });
}

describe("a line from card to card", () => {
    it("links the two when one lookup fits, whichever dot and card it starts from", async () => {
        await add("Kontakt", "Verkaufschance");
        draw(start("Verkaufschance"), target("Kontakt"));
        expect(await within(await card("Verkaufschance")).findByText(/→ Kontakt/)).toBeTruthy();
        expect(screen.queryByRole("menu")).toBeNull();
        await user.click(canvas().getByRole("button", { name: "Rückgängig" }));
        expect(within(await card("Verkaufschance")).queryByText(/→ Kontakt/)).toBeNull();
        draw(target("Kontakt"), start("Verkaufschance"));
        expect(await within(await card("Verkaufschance")).findByText(/→ Kontakt/)).toBeTruthy();
    });

    it("asks which way round when each table has a lookup to the other, the same from both dots of the card", async () => {
        await add("Firma", "Kontakt");
        const ways = async () =>
            within(await menu())
                .getAllByRole("menuitem")
                .map((w) => w.textContent)
                .filter((t) => t.includes("→"));
        draw(start("Kontakt"), target("Firma"));
        const fromLeft = await ways();
        expect(fromLeft[0]).toContain("Kontakt → Firma");
        expect(fromLeft.at(-1)).toContain("Firma → Kontakt");
        await user.keyboard("{Escape}");
        draw(target("Kontakt"), await card("Firma"));
        expect(await ways()).toEqual(fromLeft);
        await user.click(within(await menu()).getAllByRole("menuitem", { name: /Kontakt → Firma/ })[0]!);
        expect(await within(await card("Kontakt")).findByText(/→ Firma/)).toBeTruthy();
    });

    it("asks which lookup when several fit, the required one first, and takes the one picked", async () => {
        await add("Kontakt", "Anfrage");
        draw(start("Anfrage"), target("Kontakt"));
        const ways = within(await menu()).getAllByRole("menuitem");
        expect(ways.map((w) => w.textContent).filter((t) => t.includes("Anfrage"))[0]).toMatch(/^Kunde \*/);
        await user.click(within(await menu()).getByRole("menuitem", { name: /Ansprechpartner/ }));
        const row = await within(await card("Anfrage")).findByRole("img", { name: "Anschluss des Verweises Ansprechpartner" });
        expect(row.parentElement?.textContent).toContain("→ Kontakt");
    });

    it("links nothing when the question is closed", async () => {
        await add("Kontakt", "Anfrage");
        draw(start("Anfrage"), target("Kontakt"));
        await menu();
        await user.keyboard("{Escape}");
        expect(screen.queryByRole("menu")).toBeNull();
        expect(within(await card("Anfrage")).queryByText(/→ Kontakt/)).toBeNull();
    });

    it("says why when the two cannot be linked, instead of the hint, until the message is closed", async () => {
        await add("Firma", "Kontakt", "Price List");
        expect(await canvas().findByText(/Noch nicht verknüpft/)).toBeTruthy();
        draw(start("Firma"), await card("Price List"));
        expect((await screen.findByRole("alert")).textContent).toMatch(/keine.* freien Verweis|Keine der beiden Karten/);
        expect(canvas().queryByText(/Noch nicht verknüpft/)).toBeNull();
        await user.click(screen.getByRole("button", { name: "Meldung schließen" }));
        expect(screen.queryByRole("alert")).toBeNull();
        expect(canvas().getByText(/Noch nicht verknüpft/)).toBeTruthy();
    });

    it("asks as well when the line ends on a card for an existing record", async () => {
        await add("Kontakt", "Anfrage");
        await user.click(await within(await editCard(user, "Kontakt")).findByRole("checkbox", { name: /Vorhandenen Datensatz/ }));
        draw(target("Anfrage"), await card("Kontakt"));
        await user.click(within(await menu()).getByRole("menuitem", { name: /Vermittler/ }));
        const row = await within(await card("Anfrage")).findByRole("img", { name: "Anschluss des Verweises Vermittler" });
        expect(row.parentElement?.textContent).toContain("→ Kontakt");
    });
});
