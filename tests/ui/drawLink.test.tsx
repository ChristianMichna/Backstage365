/**
 * A line drawn from card to card: it links, asks which lookup, or says why not. jsdom has no layout, so the test says what lies
 * under the pointer; everything after that (React Flow's drag, the canvas, the plan) is the real thing.
 */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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
    it("links the two when one lookup fits", async () => {
        await add("Firma", "Kontakt");
        draw(start("Kontakt"), target("Firma"));
        expect(await within(await card("Kontakt")).findByText(/→ Firma/)).toBeTruthy();
        expect(screen.queryByRole("menu")).toBeNull();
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

    it("says why when the two cannot be linked", async () => {
        await add("Firma", "Kontakt");
        draw(start("Kontakt"), target("Firma"));
        await within(await card("Kontakt")).findByText(/→ Firma/);
        draw(start("Firma"), await card("Kontakt"));
        await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/würde einen Kreis bilden/));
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
