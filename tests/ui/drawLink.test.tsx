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
/** What lies under the pointer, the topmost first. */
let underPointer: Element[] = [];

beforeEach(async () => {
    user = userEvent.setup();
    document.elementFromPoint = () => underPointer[0] ?? null;
    document.elementsFromPoint = () => underPointer;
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
    underPointer = [];
    Reflect.deleteProperty(document, "elementFromPoint");
    Reflect.deleteProperty(document, "elementsFromPoint");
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

/** `released` are the elements under the pointer at the end, where they differ: a port close to the pointer can lie behind a panel. */
function drawTo(from: Element, to: Element, below: Element[], released: Element[]) {
    fireEvent.mouseDown(from, { button: 0, clientX: 10, clientY: 10 });
    underPointer = [to, ...below];
    for (const clientX of [400, 500]) {
        fireEvent.pointerMove(to, { clientX, clientY: 300 });
        fireEvent.mouseMove(to, { clientX, clientY: 300 });
    }
    underPointer = released;
    fireEvent.mouseUp(to, { clientX: 500, clientY: 300 });
}
const draw = (from: Element, to: Element, ...below: Element[]) => drawTo(from, to, below, [to, ...below]);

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

    it("says why when the two cannot be linked, until the message is closed", async () => {
        await add("Firma", "Kontakt", "Price List");
        draw(start("Firma"), await card("Price List"));
        expect((await screen.findByRole("alert")).textContent).toMatch(/Keine der beiden Karten hat einen freien Verweis/);
        await user.click(screen.getByRole("button", { name: "Meldung schließen" }));
        expect(screen.queryByRole("alert")).toBeNull();
    });

    it("offers both directions between two cards of one table", async () => {
        await add("Firma");
        await user.click(await screen.findByRole("button", { name: "Firma zur Fläche hinzufügen" }));
        const [first, second] = await canvas().findAllByRole("group", { name: /^Karte Firma/ });
        const names = [first, second].map((c) => c?.getAttribute("aria-label")?.replace("Karte ", "") ?? "");
        draw(start(names[1] ?? ""), target(names[0] ?? ""));
        const ways = within(await menu())
            .getAllByRole("menuitem")
            .map((w) => w.textContent)
            .filter((t) => t.includes("→"));
        expect(ways).toHaveLength(2);
        await user.click(within(await menu()).getByRole("menuitem", { name: (n) => n.includes(`${names[1] ?? ""} → ${names[0] ?? ""}`) }));
        expect(await within(await card(names[1] ?? "")).findByText((t) => t.includes(`→ ${names[0] ?? ""}`))).toBeTruthy();
    });

    it("does nothing when it ends on a panel, also with a card behind the panel", async () => {
        await add("Kontakt", "Anfrage", "Firma");
        const inspector = screen.getByRole("complementary", { name: "Inspector" });
        for (const hidden of ["Anfrage", "Firma"]) draw(target("Kontakt"), inspector, await card(hidden));
        expect(screen.queryByRole("menu")).toBeNull();
        expect(screen.queryByRole("alert")).toBeNull();
        expect(within(await card("Anfrage")).queryByText(/→ Kontakt/)).toBeNull();
    });

    it("does nothing when it ends on a panel although React Flow found a port behind it", async () => {
        await add("Kontakt", "Anfrage");
        const inspector = screen.getByRole("complementary", { name: "Inspector" });
        draw(row("Kunde").querySelector(".react-flow__handle")!, target("Kontakt"));
        expect(row("Kunde").textContent).toContain("→ Kontakt");
        await user.click(canvas().getByRole("button", { name: "Rückgängig" }));
        drawTo(row("Kunde").querySelector(".react-flow__handle")!, target("Kontakt"), [], [inspector]);
        expect(row("Kunde").textContent).not.toContain("→ Kontakt");
        expect(screen.queryByRole("menu")).toBeNull();
    });

    it("does nothing when it ends on the canvas tools although React Flow found a port behind them", async () => {
        await add("Kontakt", "Anfrage");
        const tool = canvas().getByRole("button", { name: "Rückgängig" });
        drawTo(row("Kunde").querySelector(".react-flow__handle")!, target("Kontakt"), [], [tool]);
        expect(row("Kunde").textContent).not.toContain("→ Kontakt");
    });

    it("means the card on top, not a row of the card below it", async () => {
        await add("Kontakt", "Anfrage");
        const lower = row("Kunde");
        await user.click(screen.getByRole("button", { name: "Anfrage zur Fläche hinzufügen" }));
        const upper = await canvas().findByRole("group", { name: /^Karte Anfrage.*2/ });
        draw(target("Kontakt"), upper, lower);
        expect(within(await menu()).getAllByRole("menuitem", { name: /Anfrage.*2.* → Kontakt/ })).toHaveLength(3);
    });

    const row = (lookup: string) => canvas().getByRole("img", { name: `Anschluss des Verweises ${lookup}` }).parentElement as HTMLElement;

    it.each([
        ["left", start],
        ["right", target],
    ])("means the lookup row the line ends on, from the %s dot", async (_, dot) => {
        await add("Kontakt", "Anfrage");
        draw(dot("Kontakt"), row("Kunde"));
        expect(row("Kunde").textContent).toContain("→ Kontakt");
        expect(screen.queryByRole("menu")).toBeNull();
    });

    it.each([
        ["left", start],
        ["right", target],
    ])("asks when the line ends on a row that cannot take it, from the %s dot", async (_, dot) => {
        await add("Firma", "Auftrag");
        draw(dot("Firma"), row("Preisliste"));
        // One lookup fits, but it is not the one under the pointer.
        await user.click(within(await menu()).getByRole("menuitem", { name: /Potenzieller Kunde/ }));
        expect(row("Potenzieller Kunde").textContent).toContain("→ Firma");
    });

    it("means the list of participants whose row the line ends on", async () => {
        await add("Kontakt", "E-Mail");
        await user.click(within(await card("E-Mail")).getByRole("button", { name: "Spalten von E-Mail" }));
        await user.click(await screen.findByRole("checkbox", { name: /^Empfänger/ }));
        const list = canvas().getByRole("img", { name: "Anschluss der Liste Empfänger" }).parentElement as HTMLElement;
        draw(target("Kontakt"), list);
        expect(list.textContent).toContain("→ Kontakt");
        expect(screen.queryByRole("menu")).toBeNull();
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
