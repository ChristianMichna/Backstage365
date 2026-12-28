import type { RunLogEntry } from "../core/run";
import { cardLabels } from "./cardLabels";

/** The names of a run's cards by node id, as the canvas showed them. */
export const runCardLabels = (entry: RunLogEntry, tableName: (table: string) => string): Record<string, string> =>
    cardLabels({ nodes: entry.cards.map((c) => ({ id: c.nodeId, table: c.table, alias: c.alias })) }, tableName);

/** What a run created, in one line: "Kunde 3, Anfrage 6". */
export function runCards(entry: RunLogEntry, tableName: (table: string) => string): string {
    const labels = runCardLabels(entry, tableName);
    return entry.cards
        .filter((c) => c.createdCount > 0)
        .map((c) => `${labels[c.nodeId] ?? c.table} ${String(c.createdCount)}`)
        .join(", ");
}
