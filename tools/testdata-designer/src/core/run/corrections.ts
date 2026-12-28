/** Continuing a run with what the user has corrected on its cards since it stopped. */
import type { PlanNode, Scenario } from "../plan";

/** JSON with the keys in order: a column that was removed and set again is no change. */
const ordered = (value: unknown): string =>
    JSON.stringify(value, (_key, part: unknown) =>
        part !== null && typeof part === "object" && !Array.isArray(part)
            ? Object.fromEntries(Object.entries(part).sort(([a], [b]) => (a < b ? -1 : 1)))
            : part,
    );

/** What a card says about its own records: this can change on the way. Counts and links cannot, because the records that exist were made with them. */
const settingsOf = (node: PlanNode) => ({ fields: node.fields, status: node.status, ...(node.existing ? { existing: node.existing } : {}) });

/**
 * The plan of a run with the values, statuses and existing records its cards have in `current`, and the ids of the cards that
 * differ. `complete` says whether a card has nothing left to do in the run: changing it now would change nothing.
 */
export function withCorrections(ran: Scenario, current: Scenario, complete: (node: PlanNode) => boolean): { scenario: Scenario; corrected: string[] } {
    const corrected: string[] = [];
    const nodes = ran.nodes.map((node) => {
        const now = current.nodes.find((n) => n.id === node.id && n.table === node.table);
        // A card that was made one for an existing record since, or the other way round, is another card.
        if (!now || Boolean(now.existing) !== Boolean(node.existing) || complete(node)) return node;
        if (ordered(settingsOf(now)) === ordered(settingsOf(node))) return node;
        corrected.push(node.id);
        return { ...node, ...settingsOf(now) };
    });
    return { scenario: { ...ran, nodes }, corrected };
}
