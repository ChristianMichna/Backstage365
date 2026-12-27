/**
 * What a plan card is made of, worked out from the plan and the table's metadata: the lookup rows, the columns on
 * the card and the statuses to choose from, plus the two commands that put a column on a card and take it off. The card on
 * the canvas shows it, the inspector and the column list edit it.
 */
import type { PlanStore } from "../app/planStore";
import type { ColumnInfo, LookupInfo, TableDetail } from "../core/metadata";
import { canFindBy, editableKind, lookupRows, statusChoices, type PlanNode, type Scenario } from "../core/plan";

interface FieldRow {
    name: string;
    /** Null when the environment does not know the column (an imported plan): it can only be removed. */
    column: ColumnInfo | null;
}

export interface CardModel {
    rows: ReturnType<typeof lookupRows>;
    /** Columns on the card, in the order they were added. */
    fieldRows: FieldRow[];
    statuses: ReturnType<typeof statusChoices>;
}

/** What the card on the canvas shows. */
export function cardModel(scenario: Scenario, node: PlanNode, table: TableDetail | undefined, shownLookups: readonly string[]): CardModel {
    // A card for an existing record keeps the lookups, columns and status the record has.
    if (node.existing) return { rows: [], fieldRows: [], statuses: [] };
    return {
        rows: lookupRows(scenario, node.id, table?.lookups, shownLookups),
        fieldRows: table ? Object.keys(node.fields).map((name) => ({ name, column: table.columns.find((c) => c.logicalName === name) ?? null })) : [],
        statuses: table ? statusChoices(table.columns) : [],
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
    info: ColumnInfo | null;
    onCard: boolean;
    /** The row of a lookup that is on the card. */
    row: CardModel["rows"][number] | null;
}

/** Every column of the table a record can be created with, by display name: the lookups and the columns that take a value. */
export function columnChoices(node: PlanNode, table: TableDetail, rows: CardModel["rows"]): ColumnChoice[] {
    const lookups = table.lookups
        .filter((l) => l.isValidForCreate)
        .map((lookup) => {
            const row = rows.find((r) => r.column === lookup.column) ?? null;
            return { name: lookup.column, displayName: lookup.displayName, lookup, info: null, onCard: row !== null, row };
        });
    const fields = table.columns
        .filter(editableKind)
        .map((info) => ({ name: info.logicalName, displayName: info.displayName, lookup: null, info, onCard: info.logicalName in node.fields, row: null }));
    return [...lookups, ...fields].sort((a, b) => a.displayName.localeCompare(b.displayName));
}

/** Puts a column on a card: a lookup as an empty row, any other column with a generated value. */
export function addColumn(plan: PlanStore, nodeId: string, choice: ColumnChoice): void {
    if (choice.lookup) plan.getState().showLookup(nodeId, choice.name);
    else plan.getState().setField(nodeId, choice.name, { kind: "generated" });
}

/** Takes a column off a card; a lookup is unbound with it. */
export function removeColumn(plan: PlanStore, nodeId: string, choice: ColumnChoice): void {
    if (choice.lookup) plan.getState().hideLookup(nodeId, choice.name);
    else plan.getState().setField(nodeId, choice.name, null);
}
