/**
 * Lookups that lead to the same card in two ways: an order points to its customer, and to a request that belongs to a customer, too.
 * Handed out in turn, the two customers of an order can differ; "matching" takes the one its other links lead to.
 */
import type { PlanEdge, PlanNode, Scenario } from "./model";

/** The card stands for one existing record: whoever points to it gets that one. A pool holds several. */
const isOneRecord = (node: PlanNode | undefined) => node?.existing !== undefined && !node.existing.pool;

/**
 * The links from the card of `edge` to the card it points to that go through another linked card, in order; null when there are none.
 * A way that begins with a "for each" lookup counts first, because the records are made for what it points to; then the shortest, then the one that was linked first.
 */
export function matchPath(scenario: Scenario, edge: PlanEdge): PlanEdge[] | null {
    const several = new Set(scenario.nodes.filter((n) => !isOneRecord(n)).map((n) => n.id));
    if (!several.has(edge.to)) return null;
    const linksOf = (nodeId: string) => scenario.edges.filter((e) => e.from === nodeId && several.has(e.to));
    // Another lookup straight to the same card says nothing about this one: a bill-to customer may well be somebody else.
    const starts = linksOf(edge.from).filter((e) => e.to !== edge.to);
    const shortest = (first: readonly PlanEdge[]): PlanEdge[] | null => {
        const seen = new Set<string>();
        for (let paths = first.map((e) => [e]); paths.length > 0;) {
            const arrived = paths.find((path) => path.at(-1)?.to === edge.to);
            if (arrived) return arrived;
            paths = paths.flatMap((path) => {
                const at = path.at(-1)?.to ?? "";
                if (seen.has(at)) return [];
                seen.add(at);
                return linksOf(at).map((e) => [...path, e]);
            });
        }
        return null;
    };
    return shortest(starts.filter((e) => e.mode === "perParent")) ?? shortest(starts);
}

/** What a lookup does with the records of the card it points to. `match` holds only while the other links of the card lead there; existing records multiply nothing. */
export function linkMode(scenario: Scenario, edge: PlanEdge): PlanEdge["mode"] {
    if (edge.mode === "match") return matchPath(scenario, edge) ? "match" : "assign";
    return scenario.nodes.find((n) => n.id === edge.to)?.existing ? "assign" : edge.mode;
}

/** Whether there is anything to choose for a lookup: always for a card that creates records, for a pool of existing ones only "matching" or not. */
export function hasLinkModes(scenario: Scenario, edge: PlanEdge): boolean {
    return !scenario.nodes.find((n) => n.id === edge.to)?.existing || matchPath(scenario, edge) !== null;
}

/**
 * After a link was made or a card got more records to choose from: a lookup whose records were handed out in turn matches from the moment its other links lead to the same card.
 * Where such a way was there before, "in turn" was the choice of the user and stays.
 */
export function matchNewWays(before: Scenario, after: Scenario): Scenario {
    const edges = after.edges.map((e): PlanEdge => {
        if (linkMode(after, e) !== "assign" || !matchPath(after, e)) return e;
        const old = before.edges.find((o) => o.id === e.id && o.to === e.to);
        return old && matchPath(before, old) ? e : { ...e, mode: "match" };
    });
    return { ...after, edges };
}
