/**
 * The plan as a script, before any language: which records to create in which order, with the values a run would
 * write, the lookups that point at earlier records, the status steps after the create and the many-to-many links.
 * Language files only turn this into text. Values that depend on the moment the code runs (the run prefix, the id or name of a
 * record created earlier) are tokens inside strings, see tokens.ts.
 */
import { previewRun } from "../generate";
import type { OwnRecord, TableDetail } from "../metadata";
import {
    buildPlan,
    createsInvoice,
    INITIAL_STATE,
    maxLengthOf,
    ownLookups,
    participantsByRecord,
    prefixColumn,
    runPrefix,
    validateScenario,
    type PlanRules,
    type PlanAssociation,
    type PlanNode,
    type Scenario,
    someStatus,
    statusCounts,
    statusOf,
    type TargetStatus,
} from "../plan";
import { existingCardsInUse, existingRecordUrl } from "../run/existing";
import { OWN_RECORDS, ownBindings, ownRecordsUrl } from "../run/ownRecords";
import { lookupBinding, partyBinding, statusOnCreate, webApiValues } from "../run/requestBody";
import { statusSteps } from "../run/statusSteps";
import { variableNames } from "./names";
import { token } from "./tokens";

export type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

/** A request after a record is created, for every record of its card. */
export type Step = { kind: "update"; entitySet: string; values: Record<string, Json> } | { kind: "post"; path: string; body: Record<string, Json> };

export interface ExportCard {
    /** The name the records of the card go by in the code. */
    variable: string;
    entitySet: string;
    /** One body per record, in the order of the records of the card. */
    rows: Array<Record<string, Json>>;
    /** The requests after the create, for each status the records end in; `records` are the positions in `rows`, null for all of them. */
    statuses: Array<{ records: number[] | null; steps: Step[] }>;
}

/** Records that exist already, found before anything is created: those of a card, or the user who runs the code and the business unit. */
interface ExportExisting {
    variable: string;
    url: string;
    idColumn: string;
    size: number;
}

export interface ExportLink {
    relationship: string;
    from: { variable: string; entitySet: string; existing: boolean };
    to: { variable: string; entitySet: string; existing: boolean };
    mode: PlanAssociation["mode"];
}

export interface ExportModel {
    existing: ExportExisting[];
    cards: ExportCard[];
    links: ExportLink[];
    totalRecords: number;
    /** An order that is invoiced creates an invoice the code does not know, so its cleanup cannot delete it. */
    createsInvoices: boolean;
    /** Business units have to be disabled before they can be deleted. */
    createsBusinessUnits: boolean;
}

/** What the user and the business unit go by in the code, unless a card has the name. They are no cards, so their ids are none of a plan. */
const OWN_NAMES: Readonly<Record<OwnRecord, { id: string; table: string; alias: string }>> = {
    businessunit: { id: "own businessunit", table: "businessunit", alias: "my business unit" },
    systemuser: { id: "own systemuser", table: "systemuser", alias: "my user" },
};

/** The longest a close activity's subject can be. */
const SUBJECT_LENGTH = 200;

/** The plan cannot be written as code because a run would refuse it, or because the metadata of a table is missing. */
export class NotRunnableError extends Error {}

export function buildModel(
    scenario: Scenario,
    tables: Readonly<Record<string, TableDetail>>,
    options: { seed: number; now: Date; rules?: PlanRules },
): ExportModel {
    const missing = scenario.nodes.find((n) => !(n.table in tables));
    if (missing) throw new NotRunnableError(`The metadata of ${missing.table} is not loaded.`);
    if (validateScenario(scenario, tables, [], options.rules).length > 0)
        throw new NotRunnableError("The plan has problems that stop a run, so it cannot be written as code either.");
    const { runId, records } = previewRun(scenario, tables, options);
    const names = variableNames([...scenario.nodes, OWN_NAMES.businessunit, OWN_NAMES.systemuser]);
    const nameOfOwn = (own: OwnRecord) => names.get(OWN_NAMES[own].id) as string;
    const nodes = new Map(scenario.nodes.map((n) => [n.id, n]));
    const detailOf = (node: PlanNode) => tables[node.table] as TableDetail;
    const prefix = runPrefix(runId);

    const participants = participantsByRecord(scenario);
    const cards = buildPlan(scenario)
        .flat()
        .map((step): ExportCard => {
            const node = nodes.get(step.nodeId) as PlanNode;
            const detail = detailOf(node);
            const nameColumn = prefixColumn(detail);
            const rows = records
                .filter((r) => r.nodeId === node.id)
                .map((record) => {
                    const row: Record<string, Json> = {};
                    for (const [name, value] of Object.entries(webApiValues(record.values, detail))) {
                        row[name] = name === nameColumn && typeof value === "string" ? token.prefix + value.slice(prefix.length) : (value as Json);
                    }
                    for (const [column, link] of Object.entries(record.links)) {
                        const { property, entitySet } = lookupBinding(scenario, tables, node, column);
                        row[property] = `/${entitySet}(${token.ref(names.get(link.nodeId) as string, link.number - 1)})`;
                    }
                    Object.assign(
                        row,
                        ownBindings(scenario, node, detail, (own) => token.ref(nameOfOwn(own), 0)),
                    );
                    // The participants go in the create request of the activity, as the run writes them.
                    for (const { party, number } of participants.get(node.id)?.get(record.number) ?? []) {
                        const { property, row: partyRow } = partyBinding(scenario, tables, party);
                        const entry = partyRow(token.ref(names.get(party.to) as string, number - 1)) as Record<string, Json>;
                        row[property] = [...((row[property] as Json[] | undefined) ?? []), entry];
                    }
                    return { ...row, ...statusOnCreate(statusOf(node, record.number)) };
                });
            return {
                variable: names.get(node.id) as string,
                entitySet: detail.table.entitySetName,
                rows,
                statuses: statusesOf(node, detail, nameColumn, step.total),
            };
        });

    const ownUsed = new Set(scenario.nodes.flatMap((node) => ownLookups(scenario, node, detailOf(node)).map(({ own }) => own)));
    const ownRecords = [...ownUsed].map((own): ExportExisting => ({
        variable: nameOfOwn(own),
        url: ownRecordsUrl(),
        idColumn: OWN_RECORDS[own].column,
        size: 1,
    }));
    const existing = existingCardsInUse(scenario).map((node): ExportExisting => {
        const detail = detailOf(node);
        const size = node.existing?.pool?.size ?? 1;
        const { column, value } = node.existing as { column: string; value: string | number | boolean };
        return {
            variable: names.get(node.id) as string,
            url: existingRecordUrl(detail.table, column, value, size),
            idColumn: detail.table.primaryIdColumn,
            size,
        };
    });

    const end = (nodeId: string) => {
        const node = nodes.get(nodeId) as PlanNode;
        return { variable: names.get(nodeId) as string, entitySet: detailOf(node).table.entitySetName, existing: node.existing !== undefined };
    };
    const links = (scenario.associations ?? []).map((a): ExportLink => ({ relationship: a.relationship, from: end(a.from), to: end(a.to), mode: a.mode }));

    return {
        existing: [...existing, ...ownRecords],
        cards,
        links,
        totalRecords: records.length,
        createsInvoices: scenario.nodes.some((n) => someStatus(n, (s) => createsInvoice(n.table, s))),
        createsBusinessUnits: scenario.nodes.some((n) => n.table === "businessunit" && !n.existing),
    };
}

/** What takes the created records of a card to their status; most cards have one for all of them. */
function statusesOf(node: PlanNode, detail: TableDetail, nameColumn: string | null, total: number): ExportCard["statuses"] {
    return statusCounts(node, total)
        .filter(({ status }) => status.state !== INITIAL_STATE)
        .map(({ status, numbers }) => ({
            records: numbers.length === total ? null : numbers.map((n) => n - 1),
            steps: stepsOf(status, detail, nameColumn),
        }));
}

/** The requests that take a created record to a status, written for the record in the loop. */
function stepsOf(status: TargetStatus, detail: TableDetail, nameColumn: string | null): Step[] {
    const { entitySetName: entitySet } = detail.table;
    // The close activity of a message is named after the record, so it carries the run prefix. A long name is cut like a run cuts it.
    const nameInfo = detail.columns.find((c) => c.logicalName === nameColumn);
    const capped = nameInfo !== undefined && (maxLengthOf(nameInfo) ?? Infinity) > SUBJECT_LENGTH;
    const subject = nameColumn === null ? token.prefix : token.subject(nameColumn, capped);
    return statusSteps({ detail, id: token.id, status, subject }).map((step): Step => {
        if (step.kind === "update") return { kind: "update", entitySet, values: step.values };
        const { name, bound, parameters } = step.action;
        const path = bound ? `${entitySet}(${token.id})/Microsoft.Dynamics.CRM.${name}` : name;
        return { kind: "post", path, body: parameters as Record<string, Json> };
    });
}
