import { leftOfCard, type DeleteSteps, type RunLogEntry } from "../core/run";
import { cardLabels } from "./cardLabels";

/** The names of a run's cards by node id, as the canvas showed them. */
export const runCardLabels = (entry: RunLogEntry, tableName: (table: string) => string): Record<string, string> =>
    cardLabels({ nodes: entry.cards.map((c) => ({ id: c.nodeId, table: c.table, alias: c.alias })) }, tableName);

/** What is left of a run by card, in one line: "Kunde 3, Anfrage 6"; without `left` as far as the log can tell. */
export function runCards(entry: RunLogEntry, left: DeleteSteps | null, tableName: (table: string) => string): string {
    const labels = runCardLabels(entry, tableName);
    const records = left?.flat();
    return entry.cards
        .map((c) => ({ name: labels[c.nodeId] ?? c.table, count: records ? records.filter((r) => r.nodeId === c.nodeId).length : leftOfCard(c) }))
        .filter(({ count }) => count > 0)
        .map(({ name, count }) => `${name} ${String(count)}`)
        .join(", ");
}
