/** Continuing a run with what the user has corrected on its cards since it stopped. */
import type { PlanNode, Scenario } from "../plan";

/** What a card says about its own records: this can change on the way. Counts and links cannot, because the records that exist were made with them. */
const settingsOf = (node: PlanNode) => ({ fields: node.fields, status: node.status, ...(node.existing ? { existing: node.existing } : {}) });

/** The plan of a run with the values, statuses and existing records its cards have in `current`, and the ids of the cards that differ. */
export function withCorrections(ran: Scenario, current: Scenario): { scenario: Scenario; corrected: string[] } {
    const corrected: string[] = [];
    const nodes = ran.nodes.map((node) => {
        const now = current.nodes.find((n) => n.id === node.id && n.table === node.table);
        // A card that was made one for an existing record since, or the other way round, is another card.
        if (!now || Boolean(now.existing) !== Boolean(node.existing)) return node;
        if (JSON.stringify(settingsOf(now)) === JSON.stringify(settingsOf(node))) return node;
        corrected.push(node.id);
        return { ...node, ...settingsOf(now) };
    });
    return { scenario: { ...ran, nodes }, corrected };
}
