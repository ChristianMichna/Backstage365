/**
 * Everything that would make a run fail, found before anything is created: the plan checked
 * against the metadata of the target environment. Collections may come from another
 * environment, so nothing here trusts what the file says.
 */
import { isLookupRequired, isRequired, ownRecordOf, type TableDetail } from "../metadata";
import {
    editableKind,
    fillPattern,
    fitsColumn,
    fitsSearchValue,
    maxLengthOf,
    patternReferences,
    statusChoices,
    statusPath,
    type PatternReference,
} from "./fields";
import { associationCount, MAX_ASSOCIATIONS } from "./associations";
import { prefixColumn, PREFIX_LENGTH } from "./identifier";
import type { ExistingRecord, FieldSetting, PlanAssociation, PlanNode, PlanParty, Scenario, TargetStatus } from "./model";
import { canTakePart, crowdedLists, MAX_PARTIES, partyColumnsOf, partyCount, partyRelationshipOf } from "./parties";
import { recordTotals } from "./planner";
import { changedRecords, fitsRecord } from "./records";
import { DEFAULT_RULES, onlyExisting, type PlanRules } from "./rules";
import { MAX_RECORDS_PER_CARD } from "./structure";

export type IssueCode =
    | "metadata-failed"
    | "unknown-column"
    | "invalid-value"
    | "too-long"
    | "invalid-status"
    | "status-unreachable"
    | "unknown-lookup"
    | "lookup-target"
    | "lookup-not-settable"
    | "required-lookup"
    | "no-prefix-column"
    | "prefix-too-long"
    | "too-many-records"
    | "existing-incomplete"
    | "only-existing"
    | "bad-reference"
    | "unknown-relationship"
    | "too-many-associations"
    | "unknown-party-column"
    | "party-target"
    | "too-many-parties"
    | "party-single";

export interface Issue {
    nodeId: string;
    code: IssueCode;
    /** The column the issue is about, if any. */
    column: string | null;
    /** The number of the record, for something only that record says. */
    record?: number;
}

/** The longest text a setting produces for a card with `total` records; null for non-text values. */
function longestText(setting: FieldSetting, total: number): number | null {
    if (setting.kind === "pattern") return fillPattern(setting.pattern, total, () => "").length;
    return setting.kind === "fixed" && typeof setting.value === "string" ? setting.value.length : null;
}

/** A card for an existing record needs a column of the table and a value that fits it; nothing else is written for it. */
function existingIssues(node: PlanNode, detail: TableDetail, existing: ExistingRecord): Issue[] {
    const issue = (code: IssueCode, column: string | null = null): Issue[] => [{ nodeId: node.id, code, column }];
    if (existing.column === null || existing.value === null) return issue("existing-incomplete");
    const column = detail.columns.find((c) => c.logicalName === existing.column);
    if (!column) return issue("unknown-column", existing.column);
    return fitsSearchValue(column, existing.value) ? [] : issue("invalid-value", existing.column);
}

/** True when the plan writes the column of a card's records: the card sets it, it is required, or it is the name that carries the run prefix. */
function isWritten(node: PlanNode, detail: TableDetail, name: string): boolean {
    const column = detail.columns.find((c) => c.logicalName === name);
    return !!column && editableKind(column) !== null && (name in node.fields || isRequired(column) || name === prefixColumn(detail));
}

/** True when the patterns of a card lead from `column` back to `target`: neither of them can be made first. */
export function leadsTo(node: PlanNode, column: string, target: string, seen: ReadonlySet<string> = new Set()): boolean {
    if (column === target) return true;
    const setting = node.fields[column];
    if (seen.has(column) || setting?.kind !== "pattern") return false;
    return patternReferences(setting.pattern).some((r) => r.lookup === null && leadsTo(node, r.column, target, new Set([...seen, column])));
}

/**
 * True when the parent record has a value for the column a pattern refers to: the card the lookup points to
 * creates records, the table has the column, and the column is written. While the parent's metadata is still loading nothing is said.
 */
function resolvable(scenario: Scenario, node: PlanNode, reference: PatternReference, tables: Readonly<Record<string, TableDetail>>): boolean {
    const edge = scenario.edges.find((e) => e.from === node.id && e.column === reference.lookup);
    const parent = scenario.nodes.find((n) => n.id === edge?.to);
    if (!parent || parent.existing) return false;
    const detail = tables[parent.table];
    if (!detail) return true;
    return isWritten(parent, detail, reference.column);
}

function nodeIssues(scenario: Scenario, node: PlanNode, detail: TableDetail, total: number, tables: Readonly<Record<string, TableDetail>>): Issue[] {
    if (node.existing) return existingIssues(node, detail, node.existing);
    const issues: Issue[] = [];
    const issue = (code: IssueCode, column: string | null = null) => issues.push({ nodeId: node.id, code, column });
    const prefix = prefixColumn(detail);

    if (total > MAX_RECORDS_PER_CARD) issue("too-many-records");

    for (const [name, setting] of Object.entries(node.fields)) {
        const column = detail.columns.find((c) => c.logicalName === name);
        if (!column) {
            issue("unknown-column", name);
            continue;
        }
        if (!fitsColumn(column, setting)) {
            issue("invalid-value", name);
            continue;
        }
        // The prefix column holds the run prefix; a file is no name.
        if (setting.kind === "file" && name === prefix) {
            issue("invalid-value", name);
            continue;
        }
        if (setting.kind === "pattern") {
            const missing = patternReferences(setting.pattern).some((reference) =>
                reference.lookup === null
                    ? !isWritten(node, detail, reference.column) || leadsTo(node, reference.column, name)
                    : !resolvable(scenario, node, reference, tables),
            );
            if (missing) issue("bad-reference", name);
        }
        // A sequence must still fit the column at the last record.
        if (setting.kind === "sequence" && !fitsColumn(column, { kind: "fixed", value: setting.start + setting.step * (total - 1) })) {
            issue("invalid-value", name);
            continue;
        }
        // The value must fit for the last record number, and the prefix column also holds TDG-<RunID>-.
        const length = longestText(setting, total);
        const max = maxLengthOf(column);
        const reserved = name === prefix ? PREFIX_LENGTH : 0;
        if (length !== null && max !== null && length + reserved > max) issue(name === prefix ? "prefix-too-long" : "too-long", name);
    }

    const checkStatus = (status: TargetStatus | null | undefined, record?: number) => {
        if (!status) return;
        const known = statusChoices(detail.columns).some((c) => c.state === status.state && c.reason === status.reason);
        if (known && statusPath(detail, status)) return;
        issues.push({ nodeId: node.id, code: known ? "status-unreachable" : "invalid-status", column: null, ...(record === undefined ? {} : { record }) });
    };
    checkStatus(node.status);
    for (const { number, change } of changedRecords(node, total)) {
        checkStatus(change.status, number);
        for (const [name, value] of Object.entries(change.fields ?? {})) {
            // A column the table does not have is named once, for the card.
            const column = detail.columns.find((c) => c.logicalName === name);
            if (column && !fitsRecord(detail, column, value)) issues.push({ nodeId: node.id, code: "invalid-value", column: name, record: number });
        }
    }

    const bound = scenario.edges.filter((e) => e.from === node.id);
    for (const edge of bound) {
        const lookup = detail.lookups.find((l) => l.column === edge.column);
        if (!lookup) issue("unknown-lookup", edge.column);
        else if (!lookup.targets.some((t) => t.table === edge.targetTable)) issue("lookup-target", edge.column);
        else if (!lookup.isValidForCreate) issue("lookup-not-settable", edge.column);
    }
    for (const lookup of detail.lookups) {
        if (isLookupRequired(lookup) && !ownRecordOf(lookup) && !bound.some((e) => e.column === lookup.column)) issue("required-lookup", lookup.column);
    }

    if (!prefix) issue("no-prefix-column");
    return issues;
}

/**
 * All problems of a scenario, card by card. Cards whose table metadata is still loading are
 * skipped; `failedTables` names the tables whose metadata could not be loaded, `rules` what the user lets plans do.
 */
export function validateScenario(
    scenario: Scenario,
    tables: Readonly<Record<string, TableDetail>>,
    failedTables: readonly string[],
    rules: PlanRules = DEFAULT_RULES,
): Issue[] {
    const totals = recordTotals(scenario);
    const cards = scenario.nodes.flatMap((node): Issue[] => {
        // Nothing else about the card matters: it will not create records.
        if (!node.existing && onlyExisting(node.table, rules)) return [{ nodeId: node.id, code: "only-existing", column: null }];
        const detail = tables[node.table];
        if (detail) return nodeIssues(scenario, node, detail, totals.get(node.id) ?? 0, tables);
        return failedTables.includes(node.table) ? [{ nodeId: node.id, code: "metadata-failed", column: null }] : [];
    });
    return [
        ...cards,
        ...(scenario.associations ?? []).flatMap((a) => associationIssues(scenario, a, tables)),
        ...(scenario.parties ?? []).flatMap((p) => partyIssues(scenario, p, tables)),
        ...crowdedLists(scenario).map(({ from, column }): Issue => ({ nodeId: from, code: "party-single", column })),
    ];
}

/** A party link needs a list of the activity that Dataverse takes on create, a card whose table can take part, and a size a create request can hold. */
function partyIssues(scenario: Scenario, party: PlanParty, tables: Readonly<Record<string, TableDetail>>): Issue[] {
    const from = scenario.nodes.find((n) => n.id === party.from);
    const to = scenario.nodes.find((n) => n.id === party.to);
    const detail = from && tables[from.table];
    if (!from || !to || !detail) return [];
    const issue = (code: IssueCode): Issue[] => [{ nodeId: from.id, code, column: party.column }];
    // The lists come with the relationship that carries them in the create request; without it nothing can be written.
    if (!partyColumnsOf(detail).some((c) => c.column === party.column) || !partyRelationshipOf(detail)) return issue("unknown-party-column");
    const other = tables[to.table];
    if (other && !canTakePart(other)) return issue("party-target");
    return partyCount(scenario, party) > MAX_PARTIES ? issue("too-many-parties") : [];
}

/** A link needs a relationship of the `from` table that reaches the table of the `to` card, and a size a run can do. */
function associationIssues(scenario: Scenario, association: PlanAssociation, tables: Readonly<Record<string, TableDetail>>): Issue[] {
    const from = scenario.nodes.find((n) => n.id === association.from);
    const to = scenario.nodes.find((n) => n.id === association.to);
    const detail = from && tables[from.table];
    if (!from || !to || !detail) return [];
    const issue = (code: IssueCode): Issue[] => [{ nodeId: from.id, code, column: association.relationship }];
    if (!detail.manyToMany.some((m) => m.relationship === association.relationship && m.otherTable === to.table)) return issue("unknown-relationship");
    return associationCount(scenario, association) > MAX_ASSOCIATIONS ? issue("too-many-associations") : [];
}
