import { ownRecordOf, type LookupInfo, type OwnRecord, type TableDetail } from "../metadata";
import type { PlanNode, Scenario } from "./model";

/** The lookups of a card that are left empty and that a run fills with the user it runs as, or the business unit of that user. */
export function ownLookups(scenario: Scenario, node: PlanNode, detail: TableDetail): Array<{ lookup: LookupInfo; own: OwnRecord }> {
    if (node.existing) return [];
    return detail.lookups.flatMap((lookup) => {
        const own = ownRecordOf(lookup);
        return own && !scenario.edges.some((e) => e.from === node.id && e.column === lookup.column) ? [{ lookup, own }] : [];
    });
}
