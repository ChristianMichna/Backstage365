/**
 * What a create request holds, shared by the run and by the code export (which writes the same requests as code): the
 * values as the Web API expects them, the property a lookup is bound through, and the status a new record is created in.
 */
import type { GeneratedValue, PreviewRecord } from "../generate";
import type { ColumnInfo, TableDetail } from "../metadata";
import { INITIAL_STATE, partyColumnsOf, partyRelationshipOf, type PlanNode, type PlanParty, type Scenario, type TargetStatus } from "../plan";

/**
 * A value as the Web API expects it. Columns with the DateOnly behaviour are Edm.Date ("2026-12-16");
 * every other date column is Edm.DateTimeOffset, so dates become midnight UTC and date-times
 * ("2026-12-16T10:30", the UTC time the preview shows) get seconds and a zone.
 */
function webApiValue(column: ColumnInfo | undefined, value: GeneratedValue): unknown {
    if (column?.type !== "datetime" || column.behavior === "DateOnly" || typeof value !== "string") return value;
    return column.dateOnly ? `${value}T00:00:00Z` : `${value}:00Z`;
}

export function webApiValues(values: PreviewRecord["values"], detail: TableDetail): Record<string, unknown> {
    return Object.fromEntries(
        Object.entries(values).map(([name, value]) => [
            name,
            webApiValue(
                detail.columns.find((c) => c.logicalName === name),
                value,
            ),
        ]),
    );
}

/** The navigation property a lookup column of a card is bound through, and the entity set of the record it points to. */
export function lookupBinding(
    scenario: Scenario,
    tables: Readonly<Record<string, TableDetail>>,
    node: PlanNode,
    column: string,
): { property: string; entitySet: string } {
    const edge = scenario.edges.find((e) => e.from === node.id && e.column === column);
    const target = tables[node.table]?.lookups.find((l) => l.column === column)?.targets.find((t) => t.table === edge?.targetTable);
    const entitySet = edge && tables[edge.targetTable]?.table.entitySetName;
    if (!target || !entitySet) throw new Error(`No navigation property for ${node.table}.${column}.`);
    return { property: `${target.navigationProperty}@odata.bind`, entitySet };
}

/**
 * How a party link is written: the property of the activity that carries its parties (`email_activity_parties`), and for a
 * record of the participant card the row that goes in it. The parties are created with the activity, in the same request.
 */
export function partyBinding(
    scenario: Scenario,
    tables: Readonly<Record<string, TableDetail>>,
    party: PlanParty,
): { property: string; row: (participantId: string) => Record<string, unknown> } {
    const activity = scenario.nodes.find((n) => n.id === party.from);
    const participant = scenario.nodes.find((n) => n.id === party.to);
    const detail = activity && tables[activity.table];
    const property = partyRelationshipOf(detail);
    const mask = partyColumnsOf(detail).find((c) => c.column === party.column)?.mask;
    const entitySet = participant && tables[participant.table]?.table.entitySetName;
    if (!activity || !participant || !property || mask === undefined || !entitySet)
        throw new Error(`No way to write the participants of ${activity?.table ?? party.from}.${party.column}.`);
    return { property, row: (id) => ({ [`partyid_${participant.table}@odata.bind`]: `/${entitySet}(${id})`, participationtypemask: mask }) };
}

/** A record that ends in the initial state sets the reason on create; any other target is reached by status steps after the create. */
export function statusOnCreate(status: TargetStatus | null): Record<string, number> {
    return status?.state === INITIAL_STATE ? { statuscode: status.reason } : {};
}
