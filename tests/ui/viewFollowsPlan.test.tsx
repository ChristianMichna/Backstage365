/**
 * The view while a plan is built. A new card grows once its table is read, which is after the view moved to it. jsdom has no layout, so
 * the test gives the canvas and the cards a size and reports new ones like the browser does.
 */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createNoInvocation } from "../../src/adapters/browser/noInvocation";
import { createFakeDataverseClient } from "../../src/adapters/fake/fakeDataverseClient";
import { createFakeDataverseWriter } from "../../src/adapters/fake/fakeDataverseWriter";
import { App } from "../../src/ui/App";
import { memoryClipboard } from "../support/memoryClipboard";
import { memoryFiles } from "../support/memoryFiles";
import { memoryLinks } from "../support/memoryLinks";
import { installRemeasure } from "../support/remeasure";

let cardHeight = 60;
let measure: ReturnType<typeof installRemeasure>;

beforeEach(() => {
    cardHeight = 60;
    measure = installRemeasure();
    const isCanvas = (e: Element) => e.matches(".react-flow, .react-flow__renderer, .react-flow__pane");
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
        return isCanvas(this) ? new DOMRect(0, 0, 1200, 700) : new DOMRect();
    });
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (this: HTMLElement) {
        return isCanvas(this) ? 1200 : 300;
    });
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) {
        return isCanvas(this) ? 700 : cardHeight;
    });
});

afterEach(() => {
    measure.restore();
    vi.restoreAllMocks();
});

async function twoCards() {
    const user = userEvent.setup();
    const { container } = render(
        <App
            invocation={createNoInvocation()}
            client={createFakeDataverseClient()}
            writer={createFakeDataverseWriter()}
            hostMode="light"
            locale="de"
            files={memoryFiles().files}
            clipboard={memoryClipboard().clipboard}
            links={memoryLinks().links}
        />,
    );
    await screen.findByRole("list", { name: "Tabellen" });
    const canvas = within(screen.getByRole("main", { name: "Plan" }));
    for (const name of ["Firma", "Kontakt"]) {
        await user.click(await screen.findByRole("button", { name: `${name} zur Fläche hinzufügen` }));
        await canvas.findByRole("group", { name: `Karte ${name}` });
    }
    /** Pan and zoom, as the canvas draws them. */
    const view = () => container.querySelector<HTMLElement>(".react-flow__viewport")?.style.transform ?? "";
    /** Waits until the view stands still. */
    const settled = async () => {
        let last = "";
        await waitFor(() => {
            const now = view();
            const still = now === last;
            last = now;
            expect(still).toBe(true);
        });
        return last;
    };
    const grow = () => {
        cardHeight = 900;
        measure.remeasure();
    };
    return { container, view, settled, grow };
}

describe("a new card that grows once its table is read", () => {
    it("is brought into view again", async () => {
        const { view, settled, grow } = await twoCards();
        const before = await settled();
        grow();
        await waitFor(() => expect(view()).not.toBe(before));
        expect(Number(/scale\(([\d.]+)\)/.exec(await settled())?.[1])).toBeLessThan(1);
    });

    it("leaves a view alone that the user has moved", async () => {
        const { container, view, settled, grow } = await twoCards();
        const before = await settled();
        fireEvent.wheel(container.querySelector(".react-flow__pane") as Element, { deltaY: 40, clientX: 600, clientY: 300 });
        await waitFor(() => expect(view()).not.toBe(before));
        const chosen = await settled();
        grow();
        await new Promise((done) => setTimeout(done, 300));
        expect(view()).toBe(chosen);
    });
});
