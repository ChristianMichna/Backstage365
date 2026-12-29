/**
 * What a plan card is made of, worked out from the plan and the table's metadata: the lookup rows, the columns on
 * the card and the statuses to choose from, plus the two commands that put a column on a card and take it off. The card on
 * the canvas shows it, the inspector and the column list edit it.
 */
import type { PlanStore } from "../app/planStore";
import type { ColumnInfo, LookupInfo, TableDetail } from "../core/metadata";
import {
    canFindBy,
    changedRecords,
    editableKind,
    lookupRows,
    partyColumnsOf,
    partyRows,
    recordTotals,
    statusChoices,
    type PartyRow,
    type PlanNode,
    type Scenario,
} from "../core/plan";

interface FieldRow {
    name: string;
    /** Null when the environment does not know the column (an imported plan): it can only be removed. */
    column: ColumnInfo | null;
    /** How many records have a value of their own here. */
    differ: number;
}

export interface CardModel {
    rows: ReturnType<typeof lookupRows>;
    /** The lists of participants of an activity (From, To, Cc …). */
    partyRows: PartyRow[];
    /** Columns on the card, in the order they were added. */
    fieldRows: FieldRow[];
    statuses: ReturnType<typeof statusChoices>;
    /** How many records end in a status of their own. */
    statusDiffer: number;
}

/** What the card on the canvas shows. */
export function cardModel(scenario: Scenario, node: PlanNode, tables: Readonly<Record<string, TableDetail>>, shownLookups: readonly string[]): CardModel {
    const table = tables[node.table];
    // A card for an existing record keeps the lookups, columns and status the record has.
    if (node.existing) return { rows: [], partyRows: [], fieldRows: [], statuses: [], statusDiffer: 0 };
    const changed = node.records ? changedRecords(node, recordTotals(scenario).get(node.id) ?? 0) : [];
    const differ = (name: string) => changed.filter(({ change }) => change.fields?.[name] !== undefined).length;
    return {
        rows: lookupRows(scenario, node.id, table?.lookups, shownLookups),
        partyRows: partyRows(scenario, node.id, tables, shownLookups),
        fieldRows: table
            ? Object.keys(node.fields).map((name) => ({ name, column: table.columns.find((c) => c.logicalName === name) ?? null, differ: differ(name) }))
            : [],
        statuses: table ? statusChoices(table.columns) : [],
        statusDiffer: changed.filter(({ change }) => change.status !== undefined).length,
    };
}

/** The columns an existing record can be found by, by display name. */
export function findableColumns(table: TableDetail | undefined): ColumnInfo[] {
    return (table?.columns ?? []).filter(canFindBy).sort((a, b) => a.displayName.localeCompare(b.displayName));
}

/** A lookup that can point to more tables than this (a "regarding") offers no new cards: the row would become a list of tables. */
export const MAX_NEW_CARDS = 3;

/** A column the user may put on a card. A lookup and any other column are the same thing here; only what the card does with them differs. */
export interface ColumnChoice {
    name: string;
    displayName: string;
    /** Set for a lookup, whose value is another card. */
    lookup: LookupInfo | null;
    /** Set for every other column. */
    info: ColumnInfo | null;
    /** True when the value is other cards: a lookup, or a list of participants. */
    pointsToCards: boolean;
    onCard: boolean;
    /** The row of a lookup that is on the card. */
    row: CardModel["rows"][number] | null;
    /** The row of a list of participants that is on the card. */
    partyRow: PartyRow | null;
}

/** Every column of the table a record can be created with, by display name: lookups, lists of participants and the columns that take a value. */
export function columnChoices(node: PlanNode, table: TableDetail, model: CardModel): ColumnChoice[] {
    const lookups = table.lookups
        .filter((l) => l.isValidForCreate)
        .map((lookup) => {
            const row = model.rows.find((r) => r.column === lookup.column) ?? null;
            const { column: name, displayName } = lookup;
            return { name, displayName, lookup, info: null, pointsToCards: true, onCard: row !== null, row, partyRow: null };
        });
    const lists = new Set(partyColumnsOf(table).map((c) => c.column));
    const others = table.columns
        .filter((c) => lists.has(c.logicalName) || editableKind(c))
        .map((info) => {
            const { logicalName: name, displayName } = info;
            const partyRow = model.partyRows.find((r) => r.column === name) ?? null;
            const onCard = partyRow !== null || name in node.fields;
            return { name, displayName, lookup: null, info, pointsToCards: lists.has(name), onCard, row: null, partyRow };
        });
    return [...lookups, ...others].sort((a, b) => a.displayName.localeCompare(b.displayName));
}

/** Puts a column on a card: one that points to other cards as an empty row, any other column with a generated value. */
export function addColumn(plan: PlanStore, nodeId: string, choice: ColumnChoice): void {
    if (choice.pointsToCards) plan.getState().showLookup(nodeId, choice.name);
    else plan.getState().setField(nodeId, choice.name, { kind: "generated" });
}

/** Takes a column off a card, with everything it points to. */
export function removeColumn(plan: PlanStore, nodeId: string, choice: ColumnChoice): void {
    if (choice.pointsToCards) plan.getState().hideLookup(nodeId, choice.name);
    else plan.getState().setField(nodeId, choice.name, null);
}
