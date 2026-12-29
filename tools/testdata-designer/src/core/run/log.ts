/**
 * The run log: what each run of the tool created, kept in the tool settings so the user can look it up
 * later ("Letzte Läufe"). An entry holds ids, the generated run-prefixed names, the user the run acted as and error messages (which can
 * quote values), never other column values. It is capped, so a run of thousands of records stays small: at most
 * RUN_LOG_LIMIT runs with RECORDS_PER_CARD records per card. Entries come back from the settings as untyped JSON, so parseRunLog
 * checks every one and drops what it cannot read.
 */
import type { TableDetail } from "../metadata";
import { buildPlan, createsInvoice, statusChoices, type Scenario, hasOwnStatuses, recordTotals, someStatus } from "../plan";
import type { EnvironmentInfo } from "../ports";
import type { DeleteResult, DeleteSteps } from "./deleteRun";
import { failureKind } from "./explain";
import type { CreatedEvent, FailureEvent, RunResult } from "./executeRun";

/** Runs kept in the log; the oldest drops out first. */
export const RUN_LOG_LIMIT = 20;
/** Records listed per card and run; the counts stay exact. */
const RECORDS_PER_CARD = 100;
/** Cards of a plan shown per run; a plan has a handful. */
const MAX_CARDS = 50;

interface RunLogRecord {
    number: number;
    id: string;
    /** The name with the run prefix; null when the table has no prefix column. */
    name: string | null;
}

interface RunLogFailure {
    number: number;
    /** The name with the run prefix; missing for a table without prefix column and in older logs. */
    name?: string;
    message: string;
    /** Set when the record was created and only its status steps failed. */
    id: string | null;
}

interface RunLogCard {
    nodeId: string;
    table: string;
    alias: string | null;
    /** The level of the plan its records were created on, which gives the order to delete them in; missing in older logs. */
    level?: number;
    /** The status the records were taken to, as the environment words it, e.g. "Fulfilled: Complete"; null for the default, and when it was changed on the way. */
    status: string | null;
    createdCount: number;
    /** Records that were created too but did not reach their status, counted before the list is cut; missing in older logs. */
    withoutStatus?: number;
    /** How many of the card's records the tool has deleted while others of the run are still there. */
    goneCount?: number;
    /** The first records created, at most RECORDS_PER_CARD. */
    created: RunLogRecord[];
    failed: RunLogFailure[];
    skipped: number;
}

export interface RunLogEntry {
    runId: string;
    /** ISO time the run started. */
    at: string;
    environment: Pick<EnvironmentInfo, "name" | "url"> | null;
    /** The user the run acted as, by the name that was typed; missing for the signed-in one. */
    runAs?: string;
    /** error: the run stopped on an unexpected error (see `error`), not on a failed record. */
    outcome: "done" | "aborted" | "error";
    error: string | null;
    created: number;
    failed: number;
    skipped: number;
    /** Set once the tool deleted records of the run: all it could name, or only some because it was stopped or one was refused. */
    deleted?: "all" | "some";
    /** Of the records listed here, the ids of those that are gone while others are still there. */
    gone?: string[];
    /** The run may have invoiced orders, and Dataverse gave the invoices ids nobody told the tool; missing in older logs. */
    invoices?: boolean;
    /** A record failed without an id and without a clear refusal, so Dataverse may have created it (its answer was lost); missing in older logs. */
    uncertain?: boolean;
    cards: RunLogCard[];
}

export interface FinishedRunLog {
    runId: string;
    at: Date;
    environment: EnvironmentInfo | null;
    runAs?: string | null;
    scenario: Scenario;
    /** Cards whose status was changed before the run was continued: their records do not share one. */
    mixedStatus: readonly string[];
    tables: Readonly<Record<string, TableDetail>>;
    created: readonly CreatedEvent[];
    failures: readonly FailureEvent[];
    /** Null when the run broke off with an error before it could count. */
    result: RunResult | null;
    error: string | null;
}

/** What the tool itself says about a create whose answer it could not use (see executeRun, batching and the PPTB adapter); such a text can quote anything. */
const OWN_DOUBT = /the host did not return its id|may exist in Dataverse/;

/** A record that failed without an id may exist all the same, unless the message is a clear refusal or it was never sent. The record of a failed link is among the created ones. */
function mayExist({ id, link, message }: Extract<FailureEvent, { outcome: "failed" }>): boolean {
    if (id || link) return false;
    const kind = failureKind(message);
    return OWN_DOUBT.test(message) || kind === null || kind === "unavailable";
}

export function buildRunLogEntry(run: FinishedRunLog): RunLogEntry {
    const levels = buildPlan(run.scenario);
    const totals = recordTotals(run.scenario);
    const cards = run.scenario.nodes.map((node): RunLogCard => {
        const level = levels.findIndex((steps) => steps.some((s) => s.nodeId === node.id));
        const created = run.created.filter((e) => e.nodeId === node.id);
        const failures = run.failures.filter((e) => e.nodeId === node.id);
        const status = run.mixedStatus.includes(node.id) || hasOwnStatuses(node, totals.get(node.id) ?? 0) ? null : node.status;
        const choice = status && statusChoices(run.tables[node.table]?.columns ?? []).find((c) => c.reason === status.reason);
        return {
            nodeId: node.id,
            table: node.table,
            alias: node.alias,
            // A card for an existing record is on no level: it creates nothing.
            ...(level >= 0 ? { level } : {}),
            status: status && (choice ? `${choice.stateLabel}: ${choice.reasonLabel}` : `${status.state}: ${status.reason}`),
            createdCount: created.length,
            withoutStatus: failures.filter((e) => e.outcome === "failed" && e.id).length,
            created: created.slice(0, RECORDS_PER_CARD).map(({ number, id, name }) => ({ number, id, name })),
            failed: failures
                .flatMap((e) =>
                    e.outcome === "failed" ? [{ number: e.number, message: e.message, id: e.id ?? null, ...(e.name === null ? {} : { name: e.name }) }] : [],
                )
                .slice(0, RECORDS_PER_CARD),
            skipped: failures.filter((e) => e.outcome === "skipped").length,
        };
    });
    return {
        runId: run.runId,
        at: run.at.toISOString(),
        environment: run.environment && { name: run.environment.name, url: run.environment.url },
        ...(run.runAs ? { runAs: run.runAs } : {}),
        outcome: run.error !== null ? "error" : run.result?.aborted ? "aborted" : "done",
        error: run.error,
        created: run.created.length,
        failed: run.failures.filter((e) => e.outcome === "failed").length,
        skipped: run.failures.filter((e) => e.outcome === "skipped").length,
        invoices: run.scenario.nodes.some(
            // An order whose status changed on the way may have been invoiced before.
            (n) => someStatus(n, (s) => createsInvoice(n.table, s)) || (n.table === "salesorder" && run.mixedStatus.includes(n.id)),
        ),
        uncertain: run.failures.some(
            (e) =>
                e.outcome === "failed" &&
                mayExist(e) &&
                // A card for an existing record creates nothing.
                cards.some((c) => c.nodeId === e.nodeId && c.level !== undefined),
        ),
        cards,
    };
}

/** The log with `entry` first (newest first), cut to RUN_LOG_LIMIT. A run with the same id replaces its older entry. */
export function addRunLogEntry(log: readonly RunLogEntry[], entry: RunLogEntry): RunLogEntry[] {
    return [entry, ...log.filter((e) => e.runId !== entry.runId)].slice(0, RUN_LOG_LIMIT);
}

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json => value !== null && typeof value === "object" && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === "string";
/** Only web addresses become links, whatever the settings hold. */
const isWebUrl = (value: unknown): value is string => isText(value) && URL.canParse(value) && /^https?:$/.test(new URL(value).protocol);
const isCount = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0;
const isNullable = (check: (value: unknown) => boolean) => (value: unknown) => value === null || check(value);
const isOptionalText = (value: unknown) => value === undefined || isText(value);
const isOptionalCount = (value: unknown) => value === undefined || isCount(value);
const isOptionalFlag = (value: unknown) => value === undefined || typeof value === "boolean";
const isList = (check: (value: unknown) => boolean) => (value: unknown) => Array.isArray(value) && value.every(check);

/** True when `value` is an object that has every key with a value its check accepts. */
const hasShape = (value: unknown, shape: Record<string, (value: unknown) => boolean>): boolean =>
    isObject(value) && Object.entries(shape).every(([key, check]) => check(value[key]));

const isEntry = (value: unknown): value is RunLogEntry =>
    hasShape(value, {
        runId: isText,
        at: (v) => isText(v) && !Number.isNaN(Date.parse(v)),
        environment: isNullable((v) => hasShape(v, { name: isText, url: isWebUrl })),
        runAs: isOptionalText,
        outcome: (v) => v === "done" || v === "aborted" || v === "error",
        error: isNullable(isText),
        created: isCount,
        failed: isCount,
        skipped: isCount,
        deleted: (v) => v === undefined || v === "all" || v === "some",
        gone: (v) => v === undefined || isList(isText)(v),
        invoices: isOptionalFlag,
        uncertain: isOptionalFlag,
        cards: isList((card) =>
            hasShape(card, {
                nodeId: isText,
                table: isText,
                alias: isNullable(isText),
                level: isOptionalCount,
                status: isNullable(isText),
                createdCount: isCount,
                withoutStatus: isOptionalCount,
                goneCount: isOptionalCount,
                created: isList((r) => hasShape(r, { number: isCount, id: isText, name: isNullable(isText) })),
                failed: isList((f) => hasShape(f, { number: isCount, message: isText, id: isNullable(isText), name: isOptionalText })),
                skipped: isCount,
            }),
        ),
    });

/** Settings could hold more than the tool writes; show no more than it would have written. */
const capEntry = (entry: RunLogEntry): RunLogEntry => ({
    ...entry,
    cards: entry.cards.slice(0, MAX_CARDS).map((card) => ({
        ...card,
        created: card.created.slice(0, RECORDS_PER_CARD),
        failed: card.failed.slice(0, RECORDS_PER_CARD),
    })),
});

/** The cards of a run, children before the cards they point to. Older logs know no levels: there the cards added last go first, which is right for most plans. */
const childrenFirst = (entry: RunLogEntry): RunLogCard[] => [...entry.cards].reverse().sort((a, b) => (b.level ?? 0) - (a.level ?? 0));

/** The entry after the tool deleted `gone`, while `left` records it can name are still there. */
export function withoutDeleted({ gone: before = [], ...entry }: RunLogEntry, gone: DeleteResult["gone"], left: number): RunLogEntry {
    if (left === 0) return { ...entry, deleted: "all" };
    // Only the ids the entry lists, so that it stays small; the count per card holds for the others.
    const listed = new Set(entry.cards.flatMap((c) => [...c.created, ...c.failed].map((r) => r.id)));
    return {
        ...entry,
        deleted: "some",
        gone: [...before, ...gone.map((r) => r.id).filter((id) => listed.has(id))],
        cards: entry.cards.map((c) => ({ ...c, goneCount: (c.goneCount ?? 0) + gone.filter((r) => r.nodeId === c.nodeId).length })),
    };
}

/** How many records of a card are still there, as far as the log can tell; the ones whose status failed exist too. */
export const leftOfCard = ({ createdCount, failed, withoutStatus = failed.filter((f) => f.id).length, goneCount = 0 }: RunLogCard): number =>
    createdCount + withoutStatus - goneCount;

/** The run may have left records whose ids nobody knows. Only their names tell them, so only a bulk-delete job finds them. */
export const mayHoldUnknown = (entry: RunLogEntry): boolean => hasInvoices(entry) || (entry.uncertain ?? entry.failed > 0);

/** Only a card for an existing record is on no level. Older logs know no levels at all, and one table more in a job does no harm. */
const takesExisting = (card: RunLogCard, entry: RunLogEntry): boolean => card.level === undefined && entry.cards.some((c) => c.level !== undefined);

/** Older logs only know that an order had a status, not which one. */
export const hasInvoices = (entry: RunLogEntry): boolean => entry.invoices ?? entry.cards.some((c) => c.table === "salesorder" && c.status !== null);

/** The records of a run that are still there, in the order they are deleted; null when the log does not hold the id of every one. */
export function loggedRecords(entry: RunLogEntry): DeleteSteps | null {
    if (entry.deleted === "all") return [];
    const listed = (count: (card: RunLogCard) => number) => entry.cards.reduce((sum, card) => sum + count(card), 0);
    if (listed((c) => c.created.length) < entry.created || listed((c) => c.failed.length) < entry.failed) return null;
    return childrenFirst(entry).map(({ nodeId, table, created, failed }) =>
        [...created, ...failed].flatMap(({ id }) => (id && !entry.gone?.includes(id) ? [{ nodeId, table, id }] : [])),
    );
}

/** The tables a bulk-delete job for a run looks at, in delete order: the ones it created records in, or tried to. A card for an existing record is none of them. */
export function loggedTables(entry: RunLogEntry): string[] {
    const written = childrenFirst(entry).filter((c) => c.createdCount > 0 || (c.failed.length > 0 && !takesExisting(c, entry)));
    return [...new Set([...(hasInvoices(entry) ? ["invoice"] : []), ...written.map((c) => c.table)])];
}

/** The entries of a stored log that are readable and not repeated, at most RUN_LOG_LIMIT. Anything else, including a missing value, is an empty log. */
export function parseRunLog(stored: unknown): RunLogEntry[] {
    return Array.isArray(stored)
        ? stored
              .filter(isEntry)
              .reduce<RunLogEntry[]>((log, entry) => (log.some((e) => e.runId === entry.runId) ? log : [...log, entry]), [])
              .slice(0, RUN_LOG_LIMIT)
              .map(capEntry)
        : [];
}

/** The form of a record in the environment, as a link that opens in a browser. */
export function recordLink(environmentUrl: string, table: string, id: string): string {
    return `${environmentUrl.replace(/\/+$/, "")}/main.aspx?pagetype=entityrecord&etn=${encodeURIComponent(table)}&id=${encodeURIComponent(id)}`;
}
