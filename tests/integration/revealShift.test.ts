/**
 * Panning a new card into view: the shift that keeps a card inside the canvas without moving the zoom.
 */
import { describe, expect, it } from "vitest";
import { addNode, emptyScenario, moveNode, type Scenario } from "../../src/core/plan";
import { allInView, fitCards, fitsAt, freshCards, REVEAL_MARGIN, revealShift, UNMEASURED_CARD, viewForNew } from "../../src/ui/canvas/revealShift";

const area = { width: 1000, height: 600 };
const home = { x: 0, y: 0, zoom: 1 };

describe("revealShift", () => {
    it("does not move the view for cards that are in view", () => {
        expect(revealShift([{ x: 100, y: 100, width: 200, height: 100 }], home, area)).toEqual({ dx: 0, dy: 0 });
        expect(revealShift([], home, area)).toEqual({ dx: 0, dy: 0 });
    });

    it("moves a card at the right and bottom edge in, leaving the margin", () => {
        const card = { x: 900, y: 550, width: 200, height: 100 };
        expect(revealShift([card], home, area)).toEqual({ dx: area.width - REVEAL_MARGIN - 1100, dy: area.height - REVEAL_MARGIN - 650 });
    });

    it("moves a card at the left and top edge in", () => {
        expect(revealShift([{ x: -300, y: -50, width: 200, height: 100 }], home, area)).toEqual({ dx: REVEAL_MARGIN + 300, dy: REVEAL_MARGIN + 50 });
    });

    it("takes pan and zoom into account", () => {
        // On screen: left 100 * 0.5 + 800 = 850, right 850 + 200 * 0.5 = 950; that is within 1000 - margin.
        expect(revealShift([{ x: 100, y: 0, width: 200, height: 100 }], { x: 800, y: 100, zoom: 0.5 }, area)).toEqual({ dx: 0, dy: 0 });
        // Further right the card ends at 800 + (200 + 200) * 0.5 = 1000 on screen, so it is 24 px past the margin.
        expect(revealShift([{ x: 200, y: 0, width: 200, height: 100 }], { x: 800, y: 100, zoom: 0.5 }, area).dx).toBe(area.width - REVEAL_MARGIN - 1000);
    });

    it("brings several cards in together, and shows the top left of a group that is too big", () => {
        const wide = [
            { x: 0, y: 100, width: 200, height: 100 },
            { x: 1500, y: 100, width: 200, height: 100 },
        ];
        // The group is wider than the canvas: the left card stays inside the margin.
        expect(revealShift(wide, home, area).dx).toBe(REVEAL_MARGIN);
    });

    it("assumes a typical card size for a card that is not measured yet", () => {
        const x = area.width - UNMEASURED_CARD.width / 2;
        // Half of the assumed card would stick out; with a zero size it would only be the margin.
        expect(revealShift([{ x, y: 100 }], home, area).dx).toBe(area.width - REVEAL_MARGIN - (x + UNMEASURED_CARD.width));
        expect(revealShift([{ x: 100, y: area.height - 10 }], home, area).dy).toBe(area.height - REVEAL_MARGIN - (area.height - 10 + UNMEASURED_CARD.height));
    });
});

describe("fitCards", () => {
    /** The canvas under panels: the free rectangle starts at 300/100. */
    const free = { left: 300, top: 100, width: 600, height: 400 };

    it("puts the cards in the middle of the free rectangle, never bigger than they are", () => {
        // The card's middle (300/150) lands on the middle of the rectangle (600/300).
        expect(fitCards([{ x: 200, y: 100, width: 200, height: 100 }], free, 0.3)).toEqual({ x: 300, y: 150, zoom: 1 });
    });

    it("zooms out until all cards have their margin, and not below the smallest zoom", () => {
        const row = [
            { x: 0, y: 0, width: 200, height: 100 },
            { x: 904, y: 0, width: 200, height: 100 },
        ];
        const { x, zoom } = fitCards(row, free, 0.3);
        expect(zoom).toBeCloseTo(0.5);
        expect(x).toBeCloseTo(free.left + REVEAL_MARGIN);
        expect(fitCards([{ x: 0, y: 0, width: 9000, height: 100 }], free, 0.3).zoom).toBe(0.3);
    });

    it("says whether the cards have room at a zoom", () => {
        const cards = [{ x: 0, y: 0, width: 1104, height: 100 }];
        expect(fitsAt(cards, 0.5, free)).toBe(true);
        expect(fitsAt(cards, 0.51, free)).toBe(false);
        expect(fitsAt([{ x: 0, y: 0, width: 100, height: 705 }], 0.5, free)).toBe(false);
    });
});

describe("allInView", () => {
    it("is false for a row that is wider than the canvas, even when its left end stands where it should", () => {
        const row = [0, 412, 824].map((x) => ({ x: x + REVEAL_MARGIN, y: 100, width: 300, height: 100 }));
        expect(allInView(row.slice(0, 2), home, area)).toBe(true);
        expect(revealShift(row, home, area)).toEqual({ dx: 0, dy: 0 });
        expect(allInView(row, home, area)).toBe(false);
    });
});

describe("viewForNew", () => {
    const row = (n: number) => Array.from({ length: n }, (_, i) => ({ x: REVEAL_MARGIN + i * 412, y: 100, width: 300, height: 100 }));
    const next = (n: number, keepZoom = false) => viewForNew(row(n), row(n).slice(-1), home, area, { keepZoom });

    it("leaves the view alone while everything is in sight", () => {
        expect(next(2)).toEqual({ dx: 0, dy: 0 });
    });

    it("shows the whole plan when a new card is out of sight", () => {
        expect(next(3)).toBe("whole plan");
    });

    it("only moves to the new card once the user chose the view", () => {
        expect(next(3, true)).toEqual({ dx: area.width - REVEAL_MARGIN - (REVEAL_MARGIN + 2 * 412 + 300), dy: 0 });
    });

    it("only moves to the new card when the whole plan would be too small to read", () => {
        expect(next(6)).toEqual({ dx: area.width - REVEAL_MARGIN - (REVEAL_MARGIN + 5 * 412 + 300), dy: 0 });
    });
});

describe("freshCards", () => {
    const two = ["email", "contact"].reduce((s: Scenario, table) => addNode(s, table, { x: 0, y: 0 }).scenario, emptyScenario());
    const moved = moveNode(two, "n1", { x: 400, y: 0 });
    const party = { id: "p1", from: "n1", to: "n2", column: "to", mode: "all" as const };
    const edge = { id: "e1", from: "n1", to: "n2", column: "regardingobjectid", targetTable: "contact", mode: "assign" as const };
    const ids = (before: Scenario, after: Scenario) => {
        const { added, moved } = freshCards(before, after);
        return [added.map((n) => n.id), moved.map((n) => n.id)];
    };

    it("are new cards", () => {
        expect(ids(emptyScenario(), two)).toEqual([["n1", "n2"], []]);
    });

    it("are cards a new link moved, through a lookup or a list of participants", () => {
        expect(ids(two, { ...moved, edges: [edge] })).toEqual([[], ["n1"]]);
        expect(ids(two, { ...moved, parties: [party] })).toEqual([[], ["n1"]]);
    });

    it("are not cards that were dragged, linked or not", () => {
        expect(ids(two, moved)).toEqual([[], []]);
        expect(ids({ ...two, parties: [party] }, { ...moved, parties: [party] })).toEqual([[], []]);
    });
});
