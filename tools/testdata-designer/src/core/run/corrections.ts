/** Continuing a run with what the user has corrected on its cards since it stopped. */
import type { PlanNode, Scenario } from "../plan";

/** JSON with the keys in order: a column that was removed and set again is no change. */
const ordered = (value: unknown): string =>
    JSON.stringify(value, (_key, part: unknown) =>
        part !== null && typeof part === "object" && !Array.isArray(part)
            ? Object.fromEntries(Object.entries(part).sort(([a], [b]) => (a < b ? -1 : 1)))
            : part,
    );

/**
 * What a card says about its own records: this can change on the way. How many there are and what they point to cannot, because the
 * records that exist were made with it. (The size of a pool is not a count of the run: whoever points to it counts it as one.)
 */
const settingsOf = (node: PlanNode) => ({
    fields: node.fields,
    status: node.status,
    records: node.records ?? {},
    ...(node.existing ? { existing: node.existing } : {}),
});

/** The statuses single records have of their own. */
const ownStatuses = (node: PlanNode) =>
    Object.fromEntries(Object.entries(node.records ?? {}).flatMap(([number, { status }]) => (status ? [[number, status] as const] : [])));

/** The records of `ran` with the statuses they have in `now`: what a card needs whose records are all there. */
function withStatusesOf(ran: PlanNode, now: PlanNode): PlanNode["records"] {
    const statuses = ownStatuses(now);
    const numbers = new Set([...Object.keys(ran.records ?? {}), ...Object.keys(statuses)]);
    return Object.fromEntries(
        [...numbers].map((number) => {
            const fields = ran.records?.[number]?.fields;
            const status = statuses[number];
            return [number, { ...(fields ? { fields } : {}), ...(status ? { status } : {}) }];
        }),
    );
}

/** What the run still has to do for a card: create records, only take created ones to their status, or nothing. */
export type OpenWork = "records" | "status" | "nothing";

interface Corrections {
    scenario: Scenario;
    /** The cards that differ, by id. */
    corrected: string[];
    /** Those of them that have another status now. */
    newStatus: string[];
}

/** The plan of a run with the values, statuses and existing records its cards have in `current`, as far as the open work of a card needs them. */
export function withCorrections(ran: Scenario, current: Scenario, openWork: (node: PlanNode) => OpenWork): Corrections {
    const corrected: string[] = [];
    const newStatus: string[] = [];
    const nodes = ran.nodes.map((node) => {
        const now = current.nodes.find((n) => n.id === node.id && n.table === node.table);
        const open = openWork(node);
        // A card that was made one for an existing record since, or the other way round, is another card.
        if (!now || Boolean(now.existing) !== Boolean(node.existing) || open === "nothing") return node;
        const next = { ...node, ...(open === "status" ? { status: now.status, records: withStatusesOf(node, now) } : settingsOf(now)) };
        if (ordered(settingsOf(next)) === ordered(settingsOf(node))) return node;
        corrected.push(node.id);
        if (ordered([next.status, ownStatuses(next)]) !== ordered([node.status, ownStatuses(node)])) newStatus.push(node.id);
        return next;
    });
    return { scenario: { ...ran, nodes }, corrected, newStatus };
}
