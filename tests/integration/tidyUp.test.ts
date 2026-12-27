/** Tidy up and "a newly linked card follows its partner" in the plan store, against the fake environment. */
import { describe, expect, it } from "vitest";
import { createFakeDataverseClient } from "../../src/adapters/fake/fakeDataverseClient";
import { createPlanStore } from "../../src/app/planStore";
import { createTableDetails } from "../../src/app/tableDetails";
import { en } from "../../src/ui/i18n/en";
import { memoryFiles } from "../support/memoryFiles";

async function setup() {
    const store = createPlanStore(createTableDetails(createFakeDataverseClient()), memoryFiles().files, en.defaults);
    const get = () => store.getState();
    // Added like the "+" button does: the automatic grid places them at 40, 340 and 640, and they are free to move.
    await get().addTable("contact");
    await get().addTable("new_anfrage");
    await get().addTable("contact");
    return { store, get, pos: (id: string) => get().scenario.nodes.find((n) => n.id === id)?.position };
}

describe("tidy up in the plan store", () => {
    it("arranges the cards by their links in one undo step and keeps the selection", async () => {
        const { get, pos } = await setup();
        // The request (n2) points to the contact n3, which stands behind it: the link runs against the flow.
        expect(get().connect("n2", "new_kundeid", "n3")).toBe(true);
        get().moveNodes({ n2: { x: 340, y: 40 } });
        get().setSelection(["n1", "n2"]);
        const before = get().scenario;
        const steps = get().past.length;

        get().tidyUp();
        expect((pos("n3")?.x ?? 0) + 240).toBeLessThanOrEqual(pos("n2")?.x ?? 0);
        expect(get().selection).toEqual(["n1", "n2"]);
        expect(get().past).toHaveLength(steps + 1);
        expect(get().scenario.nodes.every((n) => n.placedByHand === undefined)).toBe(true);

        get().undo();
        expect(get().scenario).toEqual(before);
        expect(get().selection).toEqual(["n1", "n2"]);
        get().redo();
        expect((pos("n3")?.x ?? 0) + 240).toBeLessThanOrEqual(pos("n2")?.x ?? 0);
    });

    it("adds no history step when the cards already stand as tidy up would put them", async () => {
        const { get } = await setup();
        get().connect("n2", "new_kundeid", "n1");
        get().tidyUp();
        const steps = get().past.length;
        get().tidyUp();
        expect(get().past).toHaveLength(steps);
    });

    it("arranges only the given cards and leaves the others where they are", async () => {
        const { get, pos } = await setup();
        get().connect("n2", "new_kundeid", "n3");
        const lonely = pos("n1");
        get().tidyUp(["n2", "n3"]);
        expect(pos("n1")).toEqual(lonely);
        expect((pos("n3")?.x ?? 0) + 240).toBeLessThanOrEqual(pos("n2")?.x ?? 0);
    });

    it("uses the sizes the canvas measured", async () => {
        const { get, pos } = await setup();
        await get().addTable("new_anfrage", { x: 0, y: 0 });
        get().connect("n2", "new_kundeid", "n1");
        get().connect("n4", "new_kundeid", "n1");
        get().setCardSizes({ n2: { height: 500 } });
        get().tidyUp();
        expect(Math.abs((pos("n4")?.y ?? 0) - (pos("n2")?.y ?? 0))).toBeGreaterThanOrEqual(500);
    });
});

describe("a card that gets linked", () => {
    it("moves next to its partner together with the link, as one undo step", async () => {
        const { get, pos } = await setup();
        const before = get().scenario;
        get().connect("n3", "parentcustomerid", "n1");
        // Contact to contact: n3 stood two columns right of n1 and now sits right behind it.
        expect(pos("n3")?.x).toBeLessThan(640);
        expect(get().scenario.edges).toHaveLength(1);
        get().undo();
        expect(get().scenario).toEqual(before);
    });

    it("stays where the user dragged it", async () => {
        const { get, pos } = await setup();
        get().moveNodes({ n3: { x: 900, y: 500 } });
        expect(get().scenario.nodes.find((n) => n.id === "n3")?.placedByHand).toBe(true);
        get().connect("n3", "parentcustomerid", "n1");
        expect(pos("n3")).toEqual({ x: 900, y: 500 });
    });

    it("moves again after tidy up cleared the mark", async () => {
        const { get, pos } = await setup();
        get().moveNodes({ n3: { x: 900, y: 500 } });
        get().tidyUp();
        get().connect("n3", "parentcustomerid", "n1");
        expect(pos("n3")?.x).toBeLessThan(900);
    });

    it("stays where the user dropped it from the explorer, however far from its partner, and undo takes the mark back", async () => {
        const { get, pos } = await setup();
        await get().addTable("new_anfrage", { x: 1500, y: 900 });
        expect(get().scenario.nodes.find((n) => n.id === "n4")?.placedByHand).toBe(true);
        const before = get().scenario;
        get().connect("n4", "new_kundeid", "n1");
        expect(pos("n4")).toEqual({ x: 1500, y: 900 });
        get().undo();
        expect(get().scenario).toEqual(before);
        get().undo();
        expect(get().scenario.nodes.find((n) => n.id === "n4")).toBeUndefined();
        get().redo();
        expect(get().scenario.nodes.find((n) => n.id === "n4")?.placedByHand).toBe(true);
    });

    it("moves a card added with the automatic placement, which is not placed by hand", async () => {
        const { get, pos } = await setup();
        // The fifth card stands below the first one, where a card that points to it does not belong.
        for (let i = 0; i < 2; i++) await get().addTable("new_anfrage");
        expect(get().scenario.nodes.find((n) => n.id === "n5")?.placedByHand).toBeUndefined();
        const below = pos("n5");
        expect(below?.x).toBe(pos("n1")?.x);
        get().connect("n5", "new_kundeid", "n1");
        expect(pos("n5")?.x).toBeGreaterThan(below?.x ?? 0);
    });

    it("keeps pasted and duplicated cards where the user put them", async () => {
        const { get, pos } = await setup();
        get().setSelection(["n2"]);
        await get().duplicateSelection();
        expect(get().scenario.nodes.find((n) => n.id === "n4")?.placedByHand).toBe(true);
        get().copySelection();
        await get().paste({ x: 2000, y: 700 });
        expect(pos("n5")).toEqual({ x: 2000, y: 700 });
        expect(get().scenario.nodes.find((n) => n.id === "n5")?.placedByHand).toBe(true);
        get().connect("n5", "new_kundeid", "n1");
        expect(pos("n5")).toEqual({ x: 2000, y: 700 });
        // The original is a free card and stays one.
        expect(get().scenario.nodes.find((n) => n.id === "n2")?.placedByHand).toBeUndefined();
        get().undo();
        get().undo();
        expect(get().scenario.nodes.find((n) => n.id === "n5")).toBeUndefined();
    });

    it("does not mark a card that was dropped where it already was", async () => {
        const { get } = await setup();
        get().moveNodes({ n1: { x: 40, y: 40 } });
        expect(get().scenario.nodes[0]?.placedByHand).toBeUndefined();
    });
});

describe("a card added for a lookup", () => {
    it("stands left of the card that points to it, clear of the other cards, and is one undo step together with the link", async () => {
        const { get, pos } = await setup();
        get().moveNodes({ n2: { x: 740, y: 40 }, n1: { x: 340, y: 40 }, n3: { x: 340, y: 160 } });
        get().setSelection(["n2"]);
        const before = get().scenario;
        const steps = get().past.length;

        await get().connectNew("n2", "new_kundeid", "contact");
        const added = get().scenario.nodes.find((n) => !["n1", "n2", "n3"].includes(n.id));
        expect(get().scenario.edges).toEqual([expect.objectContaining({ from: "n2", column: "new_kundeid", to: added?.id })]);
        expect((added?.position.x ?? 0) + 300).toBeLessThan(pos("n2")?.x ?? 0);
        expect(added?.position.y).toBeGreaterThan(pos("n3")?.y ?? 0);
        expect(get().selection).toEqual(["n2"]);
        expect(get().past).toHaveLength(steps + 1);

        get().undo();
        expect(get().scenario).toEqual(before);
    });

    it("adds nothing when the lookup cannot point to the table", async () => {
        const { get } = await setup();
        const before = get().scenario;
        await get().connectNew("n2", "new_vermittlerid", "account");
        expect(get().scenario).toBe(before);
    });
});
