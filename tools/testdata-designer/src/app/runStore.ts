/**
 * The run of the current plan: starts executeRun with the plan's seed and metadata, keeps the
 * progress for the run tab and lets the user abort. Once a run has started the plan rolls a
 * new seed, so the next run gets a new run id and the preview shows the next run.
 */
import { createStore } from "zustand/vanilla";
import { aroundWriter } from "../core/aroundWriter";
import { abortWhenMoved, movedReason } from "../core/boundEnvironment";
import { messageOf } from "../core/errors";
import { createRunId, previewRun, type PreviewRecord } from "../core/generate";
import type { TableDetail } from "../core/metadata";
import { recordTotals, totalRecords, validateScenario, type Issue, type Scenario } from "../core/plan";
import type { DataverseClient, DataverseWriter, RequestHeaders } from "../core/ports";
import {
    BYPASS_PLUGINS_HEADERS,
    estimateRun,
    executeRun,
    findAutomation,
    impersonationHeaders,
    readBack as readComputedColumns,
    recordKey,
    resolveExistingRecords,
    withCorrections,
    type AutomationReport,
    type CreatedEvent,
    type FailureEvent,
    type ReadBackResult,
    type ResumeState,
    type RunEstimate,
    type RunEvent,
    type RunResult,
    type UnresolvedRecord,
} from "../core/run";
import type { PlanStore } from "./planStore";

/** Created records listed in the log; failures and skipped records are always kept. */
const RECENT_LIMIT = 50;
/**
 * Events of a run come in bursts (a batch of 100 records answers at once on a host with createMultiple) and by the thousand. They are applied to the
 * state together at most this often: one update per record would copy the growing record list every time.
 */
const EVENT_INTERVAL_MS = 100;

interface StartOptions {
    skipPlugins?: boolean;
    runAs?: string;
    /** Where the run goes, for the links to its records. */
    environmentUrl?: string;
}

/** What continuing a run needs from its start: the seed and time its records were generated with, the extra headers and the links made. */
interface Session {
    seed: number;
    started: Date;
    headers: RequestHeaders | undefined;
    /** False when the headers could not be worked out (a user to act as was not found): a run that never began must not continue without them. */
    headersReady: boolean;
    linked: Set<string>;
    /** Which plan was on the canvas (see `revision` of the plan store): only that one can correct the run. */
    revision: number;
    /** The records that existed when the run was continued, as they were created: a corrected card does not change them. */
    made: Map<string, PreviewRecord>;
    /** Records that exist in Dataverse but whose status steps failed, by record key: kept across parts, because only their failure event knows their id. */
    statusOnly: Map<string, string>;
    /** Set when records of the run are being or were deleted from the tool: the run cannot be continued any more. */
    deleted: boolean;
}

/** What the read-back after a run found: the calculated and rollup columns of the first records of each card. */
type ReadBackState = { status: "idle" } | { status: "reading"; recalculate: boolean } | { status: "done"; recalculate: boolean; result: ReadBackResult };

export interface RunState {
    status: "idle" | "running" | "finished";
    runId: string | null;
    /** When the run started. */
    startedAt: Date | null;
    /** The plan and metadata the last run used, so its cleanup still matches after the plan changes; `mixedStatus` are the cards whose status changed on the way. */
    ran: { scenario: Scenario; tables: Record<string, TableDetail>; mixedStatus: string[] } | null;
    /** Records the run will create. */
    total: number;
    created: number;
    /** Failed and skipped records, in the order they happened. */
    failures: FailureEvent[];
    /** The most recently created records, newest last. */
    recent: CreatedEvent[];
    /** Every created record: the answer to an AI, the run log and the cleanup read it once the run is finished. */
    records: CreatedEvent[];
    result: RunResult | null;
    /** Set when the run stopped on an unexpected error rather than a failed record, or because the window got another connection on the way. */
    error: string | null;
    /** Why the last start or continuation did not even begin: the window has another connection. The run before it is untouched. */
    refusal: string | null;
    /** True from the click until the connection is checked: no other run may begin, and the plan of an AI cannot be discarded. */
    checking: boolean;
    /** The environment the run was started for; null when the start did not say. */
    environmentUrl: string | null;
    /** The user the run acts as, by the name that was typed; null for the signed-in one. */
    runAs: string | null;
    /** True when the run finished but did not create everything (aborted, interrupted, or with failed records): `resume` can continue it. */
    resumable: boolean;
    /** What reacts to the tables of the plan (plug-ins, workflows, flows); null until `checkAutomation` has answered. */
    automation: AutomationReport | null;
    /** Reads the automation on the tables the plan writes to, for the confirmation. */
    checkAutomation(): Promise<void>;
    /** The cards for existing records whose record is not there or could not be looked up; null until `checkExisting` has answered. */
    missing: UnresolvedRecord[] | null;
    /** Looks up the existing records the plan points to, for the confirmation: without them the run would stop before it creates anything. */
    checkExisting(): Promise<void>;
    /** What a run of the plan on the canvas would cost on this host, for the confirmation. */
    estimate(): RunEstimate;
    /**
     * `skipPlugins` sends the header that skips custom plug-ins with every request of the run; `runAs` is the full name
     * of a user the run acts as (found before anything is written, the run stops with an error when nobody has that name).
     */
    start(options?: StartOptions): Promise<void>;
    /** Tells the store that records of the run are being deleted: it cannot be continued any more. */
    recordsDeleted(): void;
    /** What `resume` would take over from the canvas: the unfinished cards corrected since the run, and the problems the run would have with them. */
    continuation(): { corrected: string[]; issues: Issue[] };
    /**
     * Continues the run that finished without everything created: the same run id and headers; only what is missing is
     * created (records that failed or were never sent, status steps that failed, links not made). Failed records are tried again,
     * with what was corrected on their cards since; does nothing while a corrected card has a problem.
     */
    resume(): Promise<void>;
    /** The read-back of the last run (see `readComputed`); starts again when the run is continued or a new one begins. */
    readBack: ReadBackState;
    /** True once the records of the last run are being deleted: there is nothing left to read back. */
    recordsGone: boolean;
    /**
     * Reads the calculated and rollup columns of the records the last run created (the first ones of each card), after the run
     * has ended; with `recalculate` the rollups are worked out first. Does nothing without a client or while a run is under way.
     */
    readComputed(recalculate: boolean): Promise<void>;
    abort(): void;
}

/** The extra headers of a run: the plug-in bypass and the user to act as (found first; a user that is asked for but cannot be looked up stops the run). */
async function runHeaders(client: DataverseClient | undefined, options?: StartOptions): Promise<RequestHeaders | undefined> {
    if (options?.runAs && !client) throw new Error("This host cannot look up users, so the run cannot act as one and nothing was created.");
    const asUser = options?.runAs && client ? await impersonationHeaders(client, options.runAs) : {};
    const headers = { ...(options?.skipPlugins ? BYPASS_PLUGINS_HEADERS : {}), ...asUser };
    return Object.keys(headers).length > 0 ? headers : undefined;
}

export type RunStore = ReturnType<typeof createRunStore>;

/** `client` looks up the records that cards for existing records stand for, finds automation and reads back calculated values; without it those are left out. */
export function createRunStore(writer: DataverseWriter, plan: PlanStore, now: () => Date = () => new Date(), client?: DataverseClient) {
    let controller: AbortController | null = null;
    /** Counts the automation checks, so the answer of an older one never replaces a newer one. */
    let checks = 0;
    /** The same for the look at the existing records. */
    let lookups = 0;
    /** Counts what makes a read-back stale: a new or continued run, or the records being deleted. */
    let reads = 0;
    let waiting: RunEvent[] = [];
    let flushTimer: ReturnType<typeof setTimeout> | undefined;
    /** What the last run started with, to continue it. */
    let session: Session | null = null;

    return createStore<RunState>()((set, get) => {
        /** Applies the events that came in since the last time, in one update. */
        const applyEvents = () => {
            clearTimeout(flushTimer);
            flushTimer = undefined;
            const events = waiting;
            waiting = [];
            if (events.length === 0) return;
            const created = events.filter((e): e is CreatedEvent => e.outcome === "created");
            const failures = events.filter((e): e is FailureEvent => e.outcome !== "created");
            // A record kept from an earlier part because only its failure knows its id is replaced by what this part says about it.
            const touched = new Set(events.map(recordKey));
            set((s) => ({
                created: s.created + created.length,
                recent: [...s.recent, ...created].slice(-RECENT_LIMIT),
                records: created.length > 0 ? s.records.concat(created) : s.records,
                failures:
                    failures.length > 0 || created.length > 0
                        ? [...s.failures.filter((f) => !(f.outcome === "failed" && f.id && touched.has(recordKey(f)))), ...failures]
                        : s.failures,
            }));
        };
        /** The plan a run goes on with: its own, with what was corrected on its unfinished cards since, unless another plan was opened. */
        function planToContinue({ scenario, tables }: NonNullable<RunState["ran"]>): ReturnType<typeof withCorrections> & { issues: Issue[] } {
            const { scenario: current, revision, rules } = plan.getState();
            if (!session || revision !== session.revision) return { scenario, corrected: [], newStatus: [], issues: [] };
            const totals = recordTotals(scenario);
            const done = get().records;
            const missingStatus = [...session.statusOnly.keys()];
            const next = withCorrections(scenario, current, (node) => {
                const total = totals.get(node.id) ?? 0;
                const created = done.filter((e) => e.nodeId === node.id).length;
                if (node.existing) return "records";
                if (created >= total) return "nothing";
                return created + missingStatus.filter((key) => key.startsWith(`${node.id}#`)).length >= total ? "status" : "records";
            });
            return { ...next, issues: next.corrected.length > 0 ? validateScenario(next.scenario, tables, [], rules) : [] };
        }
        /** Remembers the records that exist as they were created, before the plan of the run changes. */
        function keepMade(current: Session, { scenario, tables }: NonNullable<RunState["ran"]>) {
            const exists = new Set([...get().records.map(recordKey), ...current.statusOnly.keys()]);
            const { records } = previewRun(scenario, tables, { seed: current.seed, now: current.started, kept: current.made });
            for (const record of records) if (exists.has(recordKey(record))) current.made.set(recordKey(record), record);
        }
        /** True when the window still has its connection. Asked before anything of the last run is replaced: a refusal must leave it as it is. */
        async function mayBegin() {
            if (get().checking) return false;
            set({ checking: true });
            try {
                await client?.getEnvironment();
                set({ refusal: null, checking: false });
                return true;
            } catch (error) {
                set({ refusal: messageOf(error), checking: false });
                return false;
            }
        }
        /** Runs the plan of `ran` (a first run, or the rest of one) and records how it ended. */
        async function runIt(
            scenario: Scenario,
            tables: Record<string, TableDetail>,
            current: Session,
            headers: Promise<RequestHeaders | undefined> | RequestHeaders | undefined,
            again?: ResumeState,
        ) {
            const work = new AbortController();
            controller = work;
            waiting = [];
            const { signal } = work;
            const watched = abortWhenMoved(work);
            const running = Promise.resolve(headers).then((h) =>
                executeRun(scenario, tables, aroundWriter(writer, watched), {
                    ...(client && { client: { ...client, getJson: (url: string) => watched(() => client.getJson(url)) } }),
                    ...(h ? { headers: h } : {}),
                    seed: current.seed,
                    now: current.started,
                    signal,
                    linked: current.linked,
                    ...(again ? { resume: again } : {}),
                    onEvent: (event) => {
                        // The core reads `statusOnly` when a group starts, before that group's events: changing it here is safe.
                        if (event.outcome === "created") current.statusOnly.delete(recordKey(event));
                        else if (event.outcome === "failed" && event.id && !event.link) current.statusOnly.set(recordKey(event), event.id);
                        waiting.push(event);
                        flushTimer ??= setTimeout(applyEvents, EVENT_INTERVAL_MS);
                    },
                }),
            );
            try {
                const result = await running;
                applyEvents();
                // A continued run reports the links of the part before it too, and everything created so far.
                set((s) => ({ result: { ...result, created: s.created, associated: current.linked.size }, error: movedReason(signal) }));
            } catch (error) {
                applyEvents();
                set({ error: messageOf(error) });
            } finally {
                controller = null;
                const { result, error, failures } = get();
                set({
                    status: "finished",
                    resumable: current.headersReady && !current.deleted && (Boolean(result?.aborted) || error !== null || failures.length > 0),
                });
            }
        }
        return {
            status: "idle",
            runId: null,
            startedAt: null,
            ran: null,
            total: 0,
            created: 0,
            failures: [],
            recent: [],
            records: [],
            result: null,
            error: null,
            refusal: null,
            checking: false,
            environmentUrl: null,
            runAs: null,
            resumable: false,
            automation: null,
            missing: null,
            readBack: { status: "idle" },
            recordsGone: false,
            async readComputed(recalculate) {
                const { status, ran, records, readBack: reading, recordsGone } = get();
                if (!client || status !== "finished" || !ran || recordsGone || reading.status === "reading") return;
                const mine = ++reads;
                set({ readBack: { status: "reading", recalculate } });
                try {
                    const result = await readComputedColumns(client, ran.scenario, ran.tables, records, { recalculate });
                    // A run that started or went on, or records that were deleted, in the meantime make this answer stale.
                    if (mine === reads) set({ readBack: { status: "done", recalculate, result } });
                } catch (error) {
                    // Every read answers for itself, so this is a bug; the buttons must not stay locked because of it.
                    if (mine === reads) set({ readBack: { status: "idle" } });
                    throw error;
                }
            },
            estimate() {
                const { scenario, tables } = plan.getState();
                return estimateRun(scenario, tables, { batches: writer.createMany !== undefined });
            },
            async checkAutomation() {
                const check = ++checks;
                set({ automation: null });
                const { scenario } = plan.getState();
                // Cards for existing records are only read, so what reacts to writes on their tables does not matter.
                const written = scenario.nodes.filter((n) => !n.existing).map((n) => n.table);
                const report = client ? await findAutomation(client, written) : { tables: [], incomplete: false };
                if (check === checks) set({ automation: report });
            },
            async checkExisting() {
                const lookup = ++lookups;
                set({ missing: null });
                const { scenario, tables } = plan.getState();
                const { unresolved } = await resolveExistingRecords(scenario, tables, client);
                if (lookup === lookups) set({ missing: unresolved });
            },
            async start(options) {
                if (get().status === "running") return;
                // The plan the user confirmed, whatever happens to it during the check.
                const { scenario, tables, seed, revision } = plan.getState();
                if (!(await mayBegin())) return;
                const started = now();
                set({
                    status: "running",
                    runId: createRunId(seed),
                    startedAt: started,
                    ran: { scenario, tables, mixedStatus: [] },
                    total: totalRecords(scenario),
                    created: 0,
                    failures: [],
                    recent: [],
                    records: [],
                    result: null,
                    error: null,
                    environmentUrl: options?.environmentUrl ?? null,
                    runAs: options?.runAs ?? null,
                    resumable: false,
                    readBack: { status: "idle" },
                    recordsGone: false,
                });
                reads++;
                session = {
                    seed,
                    started,
                    headers: undefined,
                    headersReady: false,
                    linked: new Set(),
                    revision,
                    statusOnly: new Map(),
                    made: new Map(),
                    deleted: false,
                };
                const current = session;
                const headers = runHeaders(client, options).then((h) => {
                    current.headers = h;
                    current.headersReady = true;
                    return h;
                });
                plan.getState().reseed();
                await runIt(scenario, tables, current, headers);
            },
            recordsDeleted() {
                if (session) session.deleted = true;
                reads++;
                set({ resumable: false, recordsGone: true, readBack: { status: "idle" } });
            },
            continuation() {
                const { ran } = get();
                if (!ran) return { corrected: [], issues: [] };
                const { corrected, issues } = planToContinue(ran);
                return { corrected, issues };
            },
            async resume() {
                const { status, resumable, ran, records, failures } = get();
                if (status === "running" || !resumable || !ran || !session) return;
                const current = session;
                // What the user confirmed, whatever happens to the plan during the check.
                const { scenario, newStatus, issues } = planToContinue(ran);
                if (issues.length > 0) return;
                // Its records can be deleted during the check.
                if (!(await mayBegin()) || !get().resumable) return;
                // Everything that failed is tried again, so the list starts empty, except records that exist but are not in their status:
                // only their failure knows their id (cleanup and the run log need it) until a part of the run takes them there.
                const keep = failures.filter((f) => f.outcome === "failed" && f.id && !f.link);
                reads++;
                keepMade(current, ran);
                const changed = newStatus.filter((id) => records.some((e) => e.nodeId === id));
                set({
                    status: "running",
                    ran: { ...ran, scenario, mixedStatus: [...new Set([...ran.mixedStatus, ...changed])] },
                    failures: keep,
                    result: null,
                    error: null,
                    resumable: false,
                    readBack: { status: "idle" },
                });
                const again = { done: new Map(records.map((e) => [recordKey(e), e.id])), statusOnly: current.statusOnly, made: current.made };
                await runIt(scenario, ran.tables, current, current.headers, again);
            },
            abort() {
                controller?.abort();
            },
        };
    });
}
