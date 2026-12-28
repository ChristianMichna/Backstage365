/**
 * Lookups that lead to the same card in two ways: an order points to its customer, and to a request that belongs to a customer, too.
 * Handed out in turn, the two customers of an order can differ; "matching" takes the one its other links lead to.
 */
import type { PlanEdge, Scenario } from "./model";

/**
 * The links from the card of `edge` to the card it points to that go through another linked card, in order; null when there are none.
 * The shortest way counts, and among equals the one that begins with a "for each" lookup, then the one that was linked first.
 */
export function matchPath(scenario: Scenario, edge: PlanEdge): PlanEdge[] | null {
    const creates = new Set(scenario.nodes.filter((n) => !n.existing).map((n) => n.id));
    if (!creates.has(edge.to)) return null;
    const linksOf = (nodeId: string) => scenario.edges.filter((e) => e.from === nodeId && creates.has(e.to));
    // Another lookup straight to the same card says nothing about this one: a bill-to customer may well be somebody else.
    const starts = linksOf(edge.from).filter((e) => e.to !== edge.to);
    const byMode = [...starts.filter((e) => e.mode === "perParent"), ...starts.filter((e) => e.mode !== "perParent")];
    const seen = new Set<string>();
    for (let paths = byMode.map((e) => [e]); paths.length > 0;) {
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
}

/** What a lookup does with the records of the card it points to. `match` holds only while the other links of the card lead there. */
export function linkMode(scenario: Scenario, edge: PlanEdge): PlanEdge["mode"] {
    if (scenario.nodes.find((n) => n.id === edge.to)?.existing) return "assign";
    return edge.mode === "match" && !matchPath(scenario, edge) ? "assign" : edge.mode;
}

/**
 * After a link was made: a lookup whose records were handed out in turn matches from the moment its other links lead to the same card.
 * Where such a way was there before, "in turn" was the choice of the user and stays.
 */
export function matchNewWays(before: Scenario, after: Scenario): Scenario {
    const edges = after.edges.map((e): PlanEdge => {
        if (e.mode !== "assign" || !matchPath(after, e)) return e;
        const old = before.edges.find((o) => o.id === e.id && o.to === e.to);
        return old && matchPath(before, old) ? e : { ...e, mode: "match" };
    });
    return { ...after, edges };
}
