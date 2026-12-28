/**
 * An order points to a customer and to a request, and the request belongs to a customer, too. Matching gives the order the customer
 * of its request instead of the next one in turn.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { createFakeDataverseClient } from "../../src/adapters/fake/fakeDataverseClient";
import { readAgentPlan } from "../../src/core/agent";
import { previewRun } from "../../src/core/generate";
import { loadTableDetail, type ColumnInfo, type TableDetail } from "../../src/core/metadata";
import {
    addNode,
    connect,
    createCollection,
    disconnect,
    emptyScenario,
    linkMode,
    markExisting,
    parseCollection,
    planWarnings,
    recordTotals,
    removeNode,
    serializeCollection,
    setCount,
    setExistingFilter,
    setLinkMode,
    setPool,
    type CommandResult,
    type PlanEdge,
    type Scenario,
} from "../../src/core/plan";

const tables: Record<string, TableDetail> = {};

beforeAll(async () => {
    const client = createFakeDataverseClient();
    for (const table of ["account", "contact", "new_anfrage", "salesorder"]) tables[table] = await loadTableDetail(client, table);
});

function ok(result: CommandResult): Scenario {
    if (!result.ok) throw new Error(result.error);
    return result.scenario;
}

const link = (s: Scenario, from: string, column: string, to: string) =>
    ok(connect(s, { from, column, to }, tables[s.nodes.find((n) => n.id === from)?.table ?? ""]?.lookups ?? []));
const add = (s: Scenario, table: string, count: number) => {
    const { scenario, node } = addNode(s, table, { x: 0, y: 0 });
    return setCount(scenario, node.id, count);
};

/** 3 accounts (n1), a contact each (n2), 2 requests per contact (n3), an order (n4) that is linked to nothing yet. */
const cards = () => {
    const s = add(add(add(add(emptyScenario(), "account", 3), "contact", 1), "new_anfrage", 2), "salesorder", 1);
    return link(link(s, "n2", "parentcustomerid", "n1"), "n3", "new_kundeid", "n2");
};
/** The order for each request, with the account of the request as its customer. */
const orders = () => link(link(cards(), "n4", "new_anfrageid", "n3"), "n4", "customerid", "n1");

const edgeOf = (s: Scenario, column: string) => s.edges.find((e) => e.column === column) as PlanEdge;
/** For each order: the account it points to, and the account of its request. */
function accounts(s: Scenario, seed = 1) {
    const { records } = previewRun(s, tables, { seed, now: new Date("2026-12-16T09:00:00Z") });
    const find = (nodeId: string, number: number | undefined) => records.find((r) => r.nodeId === nodeId && r.number === number);
    return records
        .filter((r) => r.nodeId === "n4")
        .map((order) => {
            const request = find("n3", order.links.new_anfrageid?.number);
            return [order.links.customerid?.number, find("n2", request?.links.new_kundeid?.number)?.links.parentcustomerid?.number];
        });
}

describe("a lookup that matches the other links of its card", () => {
    it("is chosen by itself when the card is linked to both, and points every order to the customer of its request", () => {
        const s = orders();
        expect(edgeOf(s, "customerid").mode).toBe("match");
        expect(recordTotals(s).get("n4")).toBe(6);
        expect(accounts(s)).toEqual([1, 1, 2, 2, 3, 3].map((n) => [n, n]));
        expect(planWarnings(s)).toEqual([]);
    });

    it("is chosen, too, when the way is closed further up", () => {
        let s = add(add(add(add(emptyScenario(), "account", 3), "contact", 3), "new_anfrage", 2), "salesorder", 1);
        s = link(link(link(s, "n3", "new_kundeid", "n2"), "n4", "new_anfrageid", "n3"), "n4", "customerid", "n1");
        expect(edgeOf(s, "customerid").mode).toBe("assign");
        s = link(s, "n2", "parentcustomerid", "n1");
        expect(edgeOf(s, "customerid").mode).toBe("match");
    });

    it("does not take over a choice of the user: in turn stays in turn when more is linked, with a warning", () => {
        const inTurn = ok(setLinkMode(orders(), edgeOf(orders(), "customerid").id, "assign"));
        const more = link(add(inTurn, "contact", 1), "n5", "parentcustomerid", "n1");
        expect(edgeOf(more, "customerid").mode).toBe("assign");
        expect(accounts(more)).toContainEqual([2, 1]);
        expect(planWarnings(more)).toEqual([
            { kind: "warning", code: "no-match", edgeId: edgeOf(more, "customerid").id, nodeId: "n4", to: "n1", via: "n3", records: null },
        ]);
    });

    it("never changes the count of a card that was linked the other way round, but warns and offers to match", () => {
        // First the customer: one order per account. Then the request, which is handed out in turn.
        const s = link(link(cards(), "n4", "customerid", "n1"), "n4", "new_anfrageid", "n3");
        expect(recordTotals(s).get("n4")).toBe(3);
        expect(planWarnings(s)).toMatchObject([{ code: "no-match", to: "n1", via: "n3", records: 6 }]);
        const matched = ok(setLinkMode(s, edgeOf(s, "customerid").id, "match"));
        // The order was counted per account; now it is counted per request, not as a plain total.
        expect(edgeOf(matched, "new_anfrageid").mode).toBe("perParent");
        expect(recordTotals(matched).get("n4")).toBe(6);
        expect(accounts(matched).every(([own, ofRequest]) => own === ofRequest)).toBe(true);
        expect(planWarnings(matched)).toEqual([]);
    });

    it("does not warn while the records cannot differ", () => {
        const one = setCount(orders(), "n1", 1);
        const inTurn = ok(setLinkMode(one, edgeOf(one, "customerid").id, "assign"));
        expect(planWarnings(inTurn)).toEqual([]);
        // Two "for each" lookups only make the combinations that agree.
        const both = ok(setLinkMode(orders(), edgeOf(orders(), "customerid").id, "perParent"));
        expect(planWarnings(both)).toEqual([]);
    });

    it("goes back to in turn while nothing leads there, and matches again once something does", () => {
        const apart = removeNode(orders(), "n2");
        expect(linkMode(apart, edgeOf(apart, "customerid"))).toBe("assign");
        const again = link(link(add(apart, "contact", 1), "n5", "parentcustomerid", "n1"), "n3", "new_kundeid", "n5");
        expect(linkMode(again, edgeOf(again, "customerid"))).toBe("match");
        const s = disconnect(orders(), "n4", "new_anfrageid");
        // The only lookup left decides the count.
        expect(edgeOf(s, "customerid").mode).toBe("perParent");
        expect(setLinkMode(s, edgeOf(s, "customerid").id, "match")).toEqual({ ok: false, error: "no-match" });
    });

    it("follows the card its records are made for, also when another way is shorter", () => {
        // A request for each contact n3, which leads to n1 over n2. Its other contact n4 belongs to n1 directly.
        let s = add(add(add(add(add(emptyScenario(), "contact", 3), "contact", 1), "contact", 1), "contact", 2), "new_anfrage", 1);
        s = link(link(link(s, "n2", "parentcustomerid", "n1"), "n3", "parentcustomerid", "n2"), "n4", "parentcustomerid", "n1");
        s = link(link(link(s, "n5", "new_kundeid", "n3"), "n5", "new_ansprechpartnerid", "n4"), "n5", "new_vermittlerid", "n1");
        const { records } = previewRun(s, tables, { seed: 1, now: new Date("2026-12-16T09:00:00Z") });
        expect(records.filter((r) => r.nodeId === "n5").map((r) => r.links.new_vermittlerid?.number)).toEqual([1, 2, 3]);
        expect(planWarnings(s)).toEqual([]);
    });

    it("stays when an unrelated link goes: another lookup decides the count", () => {
        // A request for each contact n3; its broker n1 is the one its customer n2 belongs to.
        let s = add(add(add(add(emptyScenario(), "contact", 3), "contact", 2), "contact", 4), "new_anfrage", 1);
        s = link(link(s, "n2", "parentcustomerid", "n1"), "n4", "new_ansprechpartnerid", "n3");
        s = link(link(s, "n4", "new_vermittlerid", "n1"), "n4", "new_kundeid", "n2");
        const modes = (scenario: Scenario) => scenario.edges.filter((e) => e.from === "n4").map((e) => e.mode);
        expect(modes(s)).toEqual(["perParent", "match", "assign"]);
        expect(modes(disconnect(s, "n4", "new_ansprechpartnerid"))).toEqual(["match", "perParent"]);
    });

    it("lets the link its records come from decide the count, not one that matches as well", () => {
        // A request for each contact n1; its broker n2 is the one of its customer n3, and n2 belongs to n1.
        let s = add(add(add(add(emptyScenario(), "contact", 2), "contact", 2), "contact", 1), "new_anfrage", 1);
        s = link(link(link(s, "n2", "parentcustomerid", "n1"), "n3", "parentcustomerid", "n2"), "n4", "new_ansprechpartnerid", "n1");
        s = link(link(s, "n4", "new_kundeid", "n3"), "n4", "new_vermittlerid", "n2");
        expect(edgeOf(s, "new_vermittlerid").mode).toBe("match");
        const matched = ok(setLinkMode(s, edgeOf(s, "new_ansprechpartnerid").id, "match"));
        expect(matched.edges.filter((e) => e.from === "n4").map((e) => e.mode)).toEqual(["match", "perParent", "match"]);
        expect(planWarnings(matched)).toEqual([]);
    });

    describe("with accounts that exist already", () => {
        const name = () => tables.account?.columns.find((c) => c.logicalName === "name") as ColumnInfo;
        /** The three accounts are the first three that match, not new ones. */
        const pool = (order: "turn" | "random") => {
            const pooled = ok(setPool(ok(markExisting(add(emptyScenario(), "account", 1), "n1", true, "name")), "n1", 3, order));
            const s = add(add(add(ok(setExistingFilter(pooled, "n1", name(), "Contoso")), "contact", 4), "new_anfrage", 2), "salesorder", 1);
            return link(link(link(link(s, "n2", "parentcustomerid", "n1"), "n3", "new_kundeid", "n2"), "n4", "new_anfrageid", "n3"), "n4", "customerid", "n1");
        };

        it.each(["turn", "random"] as const)("gives the order the account of its request from a pool, drawn %s", (order) => {
            const s = pool(order);
            expect(edgeOf(s, "customerid").mode).toBe("match");
            for (const seed of [1, 2, 3]) {
                expect(accounts(s, seed)).toHaveLength(8);
                expect(accounts(s, seed).every(([own, ofRequest]) => own === ofRequest)).toBe(true);
            }
            expect(planWarnings(s)).toEqual([]);
            const apart = ok(setLinkMode(s, edgeOf(s, "customerid").id, "assign"));
            expect(planWarnings(apart)).toMatchObject([{ code: "no-match", to: "n1", via: "n3", records: null }]);
        });

        it("warns about chance also where a single order could get the right account by luck", () => {
            const one = setCount(ok(setLinkMode(pool("random"), "e3", "assign")), "n4", 1);
            expect(recordTotals(one).get("n4")).toBe(1);
            expect(planWarnings(ok(setLinkMode(one, edgeOf(one, "customerid").id, "assign")))).toMatchObject([{ code: "no-match" }]);
        });

        it("matches without a new count when the accounts were to be created before", () => {
            // The order is made for each account, until the account is one that exists and then several.
            const created = link(link(cards(), "n4", "customerid", "n1"), "n4", "new_anfrageid", "n3");
            const several = ok(setPool(ok(markExisting(created, "n1", true, "name")), "n1", 3, "turn"));
            expect(edgeOf(several, "customerid").mode).toBe("match");
            expect(recordTotals(several).get("n4")).toBe(1);
            // Chosen by hand it leaves the count alone, too: the lookup multiplied nothing any more.
            const inTurn = { ...several, edges: several.edges.map((e): PlanEdge => (e.column === "customerid" ? { ...e, mode: "perParent" } : e)) };
            expect(recordTotals(ok(setLinkMode(inTurn, edgeOf(inTurn, "customerid").id, "match"))).get("n4")).toBe(1);
        });

        it("matches from the moment one existing record becomes several", () => {
            const one = ok(setPool(pool("turn"), "n1", 1, "turn"));
            const inTurn = { ...one, edges: one.edges.map((e): PlanEdge => (e.column === "customerid" ? { ...e, mode: "assign" } : e)) };
            expect(planWarnings(inTurn)).toEqual([]);
            expect(edgeOf(ok(setPool(inTurn, "n1", 3, "turn")), "customerid").mode).toBe("match");
        });
    });

    it("does not count another lookup to the same card as a way", () => {
        const s = link(link(add(add(emptyScenario(), "contact", 2), "new_anfrage", 1), "n2", "new_kundeid", "n1"), "n2", "new_vermittlerid", "n1");
        expect(edgeOf(s, "new_vermittlerid").mode).toBe("assign");
        expect(planWarnings(s)).toEqual([]);
    });

    it("is kept in the collection file", () => {
        const read = parseCollection(serializeCollection(createCollection("Aufträge", [orders()])));
        expect(read.ok && read.collection.scenarios[0]?.edges.map((e) => e.mode)).toEqual(["perParent", "perParent", "perParent", "match"]);
    });
});

describe("a plan from an AI", () => {
    const plan = (customer: object, account: object = { count: 3 }) =>
        readAgentPlan({
            nodes: [
                { id: "account", table: "account", ...account },
                { id: "request", table: "contact", count: 2 },
                { id: "order", table: "salesorder" },
            ],
            edges: [
                { from: "request", to: "account", column: "parentcustomerid" },
                { from: "order", to: "request", column: "new_contactid" },
                { from: "order", to: "account", column: "customerid", ...customer },
            ],
        });
    const mode = (customer: object, account?: object) => {
        const read = plan(customer, account);
        return read.ok ? read.scenario.edges[2]?.mode : read.error;
    };

    it("matches as on the canvas unless the edge says something else", () => {
        expect(mode({})).toBe("match");
        expect(mode({ mode: null })).toBe("match");
        expect(mode({ mode: "match" })).toBe("match");
        expect(mode({ mode: "assign" })).toBe("assign");
        expect(mode({ mode: "perParent" })).toBe("perParent");
        const pool = { existing: { column: "name", value: "Contoso", pool: { size: 3, order: "turn" } } };
        expect(mode({}, pool)).toBe("match");
        expect(mode({ mode: "match" }, pool)).toBe("match");
    });

    it("says so when it asks for a match that no other edge leads to", () => {
        const read = readAgentPlan({
            nodes: [
                { id: "a", table: "account" },
                { id: "c", table: "contact" },
            ],
            edges: [{ from: "c", to: "a", column: "parentcustomerid", mode: "match" }],
        });
        expect(read).toEqual({ ok: false, error: 'plan.edges[0].mode is "match", but no other edge of its card leads to "a"' });
    });
});
