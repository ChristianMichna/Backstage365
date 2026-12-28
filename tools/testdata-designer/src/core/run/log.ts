/**
 * The run log: what each run of the tool created, kept in the tool settings so the user can look it up
 * later ("Letzte Läufe"). An entry holds ids, the generated run-prefixed names, the user the run acted as and error messages (which can
 * quote values), never other column values. It is capped, so a run of thousands of records stays small: at most
 * RUN_LOG_LIMIT runs with RECORDS_PER_CARD records per card. Entries come back from the settings as untyped JSON, so parseRunLog
 * checks every one and drops what it cannot read.
 */
import type { TableDetail } from "../metadata";
import { buildPlan, statusChoices, type Scenario } from "../plan";
import type { EnvironmentInfo } from "../ports";
import type { DeleteSteps } from "./deleteRun";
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
    /** The ids of the records that are gone while others are still there. */
    gone?: string[];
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

export function buildRunLogEntry(run: FinishedRunLog): RunLogEntry {
    const levels = buildPlan(run.scenario);
    const cards = run.scenario.nodes.map((node): RunLogCard => {
        const level = levels.findIndex((steps) => steps.some((s) => s.nodeId === node.id));
        const created = run.created.filter((e) => e.nodeId === node.id);
        const failures = run.failures.filter((e) => e.nodeId === node.id);
        const status = run.mixedStatus.includes(node.id) ? null : node.status;
        const choice = status && statusChoices(run.tables[node.table]?.columns ?? []).find((c) => c.reason === status.reason);
        return {
            nodeId: node.id,
            table: node.table,
            alias: node.alias,
            // A card for an existing record is on no level: it creates nothing.
            ...(level >= 0 ? { level } : {}),
            status: status && (choice ? `${choice.stateLabel}: ${choice.reasonLabel}` : `${status.state}: ${status.reason}`),
            createdCount: created.length,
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
        cards: isList((card) =>
            hasShape(card, {
                nodeId: isText,
                table: isText,
                alias: isNullable(isText),
                level: (v) => v === undefined || isCount(v),
                status: isNullable(isText),
                createdCount: isCount,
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

/** The records of a run that are still there, in the order they are deleted; null when the log does not hold the id of every one. */
export function loggedRecords(entry: RunLogEntry): DeleteSteps | null {
    const listed = (count: (card: RunLogCard) => number) => entry.cards.reduce((sum, card) => sum + count(card), 0);
    if (listed((c) => c.created.length) < entry.created || listed((c) => c.failed.length) < entry.failed) return null;
    return childrenFirst(entry).map(({ nodeId, table, created, failed }) =>
        [...created, ...failed].flatMap(({ id }) => (id && !entry.gone?.includes(id) ? [{ nodeId, table, id }] : [])),
    );
}

/** The tables a bulk-delete job for a run looks at, in delete order. An order may have been invoiced, and the log only knows the words of its status. */
export function loggedTables(entry: RunLogEntry): string[] {
    const cards = childrenFirst(entry);
    return [...new Set([...(cards.some((c) => c.table === "salesorder" && c.status !== null) ? ["invoice"] : []), ...cards.map((c) => c.table)])];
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
