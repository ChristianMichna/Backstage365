/**
 * Things worth a second look that do not stop a run: the plan is valid, the user is just told. Unlike an issue
 * (validation.ts) a warning never disables "Start run".
 */
import { setLinkMode } from "./commands";
import { linkMode, matchPath } from "./matching";
import type { PlanEdge, Scenario } from "./model";
import { totalRecords } from "./planner";
import { MAX_RECORDS_PER_CARD, planStructure } from "./structure";

/** A run that creates more records than this in total gets a warning: it takes long, and it is easy to get there by multiplying counts. */
export const MANY_RECORDS_WARNING_THRESHOLD = 1000;

export type PlanWarning =
    | {
          kind: "warning";
          code: "many-records";
          /** How many records the whole run creates. */
          records: number;
      }
    | {
          /** Records of a card point to another record of `to` than the one their link to the card `via` leads to. */
          kind: "warning";
          code: "no-match";
          edgeId: string;
          nodeId: string;
          to: string;
          via: string;
          /** How many records the card creates once they match; null when that is as many as now. */
          records: number | null;
      };

export const createsManyRecords = (scenario: Scenario): boolean => totalRecords(scenario) > MANY_RECORDS_WARNING_THRESHOLD;

/** The warnings of a plan, most important first; empty for a plan that is nothing to worry about. */
export function planWarnings(scenario: Scenario): PlanWarning[] {
    return [
        ...(createsManyRecords(scenario) ? [{ kind: "warning" as const, code: "many-records" as const, records: totalRecords(scenario) }] : []),
        ...scenario.edges.flatMap((edge): PlanWarning[] => {
            const path = linkMode(scenario, edge) === "match" ? null : matchPath(scenario, edge);
            const via = path?.[0]?.to;
            return path && via && differs(scenario, edge, path)
                ? [{ kind: "warning", code: "no-match", edgeId: edge.id, nodeId: edge.from, to: edge.to, via, records: countOnceMatched(scenario, edge) }]
                : [];
        }),
    ];
}

function countOnceMatched(scenario: Scenario, edge: PlanEdge): number | null {
    const matched = setLinkMode(scenario, edge.id, "match");
    const records = matched.ok ? planStructure(matched.scenario).totals.get(edge.from) : undefined;
    return records === undefined || records === planStructure(scenario).totals.get(edge.from) ? null : records;
}

/** Whether a record of the edge's card points to another record than the one the path leads to. */
function differs(scenario: Scenario, edge: PlanEdge, path: readonly PlanEdge[]): boolean {
    const structure = planStructure(scenario);
    const total = Math.min(structure.totals.get(edge.from) ?? 0, MAX_RECORDS_PER_CARD);
    // What a pool draws by chance is another one in every run.
    if (total > 0 && scenario.nodes.find((n) => n.id === edge.to)?.existing?.pool?.order === "random") return true;
    for (let number = 1; number <= total; number++) {
        if (structure.parentNumber(edge, number) !== path.reduce((at, e) => structure.parentNumber(e, at), number)) return true;
    }
    return false;
}
