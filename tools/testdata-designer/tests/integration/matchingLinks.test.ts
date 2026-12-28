/**
 * An order points to a customer and to a request, and the request belongs to a customer, too. Matching gives the order the customer
 * of its request instead of the next one in turn.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { createFakeDataverseClient } from "../../src/adapters/fake/fakeDataverseClient";
import { readAgentPlan } from "../../src/core/agent";
import { previewRun } from "../../src/core/generate";
import { loadTableDetail, type TableDetail } from "../../src/core/metadata";
import {
    addNode,
    connect,
    createCollection,
    disconnect,
    emptyScenario,
    linkMode,
    parseCollection,
    planWarnings,
    recordTotals,
    removeNode,
    serializeCollection,
    setCount,
    setLinkMode,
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
function accounts(s: Scenario) {
    const { records } = previewRun(s, tables, { seed: 1, now: new Date("2026-12-16T09:00:00Z") });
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
        expect(planWarnings(more)).toEqual([{ kind: "warning", code: "no-match", edgeId: edgeOf(more, "customerid").id, nodeId: "n4", to: "n1", via: "n3" }]);
    });

    it("never changes the count of a card that was linked the other way round, but warns and offers to match", () => {
        // First the customer: one order per account. Then the request, which is handed out in turn.
        const s = link(link(cards(), "n4", "customerid", "n1"), "n4", "new_anfrageid", "n3");
        expect(recordTotals(s).get("n4")).toBe(3);
        expect(planWarnings(s)).toMatchObject([{ code: "no-match", to: "n1", via: "n3" }]);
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
        const s = disconnect(orders(), "n4", "new_anfrageid");
        expect(linkMode(removeNode(orders(), "n2"), edgeOf(orders(), "customerid"))).toBe("assign");
        // The only lookup left decides the count.
        expect(edgeOf(s, "customerid").mode).toBe("perParent");
        expect(setLinkMode(s, edgeOf(s, "customerid").id, "match")).toEqual({ ok: false, error: "no-match" });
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
    const plan = (customer: object) =>
        readAgentPlan({
            nodes: [
                { id: "account", table: "account", count: 3 },
                { id: "request", table: "contact", count: 2 },
                { id: "order", table: "salesorder" },
            ],
            edges: [
                { from: "request", to: "account", column: "parentcustomerid" },
                { from: "order", to: "request", column: "new_contactid" },
                { from: "order", to: "account", column: "customerid", ...customer },
            ],
        });
    const mode = (customer: object) => {
        const read = plan(customer);
        return read.ok ? read.scenario.edges[2]?.mode : read.error;
    };

    it("matches as on the canvas unless the edge says something else", () => {
        expect(mode({})).toBe("match");
        expect(mode({ mode: "match" })).toBe("match");
        expect(mode({ mode: "assign" })).toBe("assign");
        expect(mode({ mode: "perParent" })).toBe("perParent");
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
