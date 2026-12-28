import type { ColumnInfo, LookupInfo } from "./model";

/** Columns a record cannot be created without. The primary id is excluded: Dataverse assigns it. */
export function isRequired(column: ColumnInfo): boolean {
    return !column.isPrimaryId && (column.requiredLevel === "required" || column.requiredLevel === "system");
}

/**
 * Lookups a record cannot be created without. The owner is left out: it defaults to the user who creates the record.
 * A lookup that cannot be set on create is left out too: Dataverse fills it itself, the tool cannot satisfy it.
 */
export function isLookupRequired(lookup: LookupInfo): boolean {
    return lookup.isValidForCreate && (lookup.requiredLevel === "required" || lookup.requiredLevel === "system") && lookup.type !== "owner";
}

/** The tables the user who creates a record can stand for: the user, and the business unit of the user. */
export type OwnRecord = "businessunit" | "systemuser";

/**
 * What a required lookup gets when it is left empty: the business unit of the user, or the user. The forms of Dynamics fill
 * in the business unit too, while the Web API refuses a business unit without the one above it. Null for every other lookup.
 */
export function ownRecordOf(lookup: LookupInfo): OwnRecord | null {
    const [target, ...others] = lookup.targets;
    if (!isLookupRequired(lookup) || others.length > 0) return null;
    return target?.table === "businessunit" || target?.table === "systemuser" ? target.table : null;
}
