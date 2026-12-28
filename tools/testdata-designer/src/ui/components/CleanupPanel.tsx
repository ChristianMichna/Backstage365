import { useId, useRef, useState } from "react";
import { useStore } from "zustand";
import type { CleanupStore } from "../../app/cleanupStore";
import type { PlanStore } from "../../app/planStore";
import type { RunLogStore } from "../../app/runLogStore";
import type { RunStore } from "../../app/runStore";
import type { TableDetails } from "../../app/tableDetails";
import { cleanupQueries, RUN_PREFIX_START, runPrefixPattern, tableQueries, type CleanupQuery } from "../../core/plan";
import type { Clipboard, EnvironmentInfo } from "../../core/ports";
import { loggedTables, type DeleteSteps, type RunLogEntry } from "../../core/run";
import { runCards } from "../runCards";
import { useMessages } from "../i18n/useMessages";
import { deletionQuestion, useRunDeletion } from "../useRunDeletion";
import { useRunTables } from "../useRunTables";
import { ConfirmCleanup, type AskCleanup } from "./ConfirmCleanup";
import { DeletionStatus, Refusal } from "./DeletionStatus";

interface CleanupPanelProps {
    plan: PlanStore;
    run: RunStore;
    cleanup: CleanupStore;
    log: RunLogStore;
    details: TableDetails;
    /** Named in the confirmation, so it is clear where the records are deleted. */
    environment: EnvironmentInfo | null;
    clipboard: Clipboard;
    tableName: (table: string) => string;
}

/** The choice of the row that stands for every run, of colleagues too. */
const ALL = "all";

/**
 * The cleanup tab. First what the tool does itself, after a confirmation: delete the records of one run from the log, or create one bulk-delete
 * job for a run or for everything. Folded away below it the way by hand: one FetchXML per table, in the order the jobs should run.
 */
export function CleanupPanel({ plan, run, cleanup, log, details, environment, clipboard, tableName }: CleanupPanelProps) {
    const messages = useMessages();
    const m = messages.cleanup;
    const scenario = useStore(plan, (s) => s.scenario);
    const planTables = useStore(plan, (s) => s.tables);
    const entries = useStore(log, (s) => s.entries);
    const job = useStore(cleanup, (s) => s.job);
    const deleting = useStore(cleanup, (s) => s.deleting.status);
    const { leftOf, busy } = useRunDeletion(run, cleanup, environment);
    const ask = useRef<AskCleanup | null>(null);
    const title = useId();
    /** What the user picked; until then the latest run. Everything at once is never picked for the user. */
    const [picked, setPicked] = useState<string | null>(null);

    const runs = entries.flatMap((entry) => {
        const left = leftOf(entry);
        return left ? [{ entry, left }] : [];
    });
    const all = picked === ALL;
    const chosen = runs.find(({ entry }) => entry.runId === (picked ?? runs[0]?.entry.runId));
    const tables = chosen ? loggedTables(chosen.entry) : [];
    const runTables = useRunTables(
        details,
        // The query for invoices needs no metadata.
        tables.filter((t) => t !== "invoice"),
    );
    // A job without one of the tables would leave records behind and not say so.
    const unread = all ? null : runTables.unread;
    const queries = all
        ? cleanupQueries(scenario, planTables, null)
        : chosen && runTables.tables && !unread
          ? tableQueries(tables, runTables.tables, chosen.entry.runId)
          : [];
    if (runs.length === 0 && scenario.nodes.length === 0 && deleting === "idle") return <p className="dock-note">{m.noCards}</p>;

    const askForJob = () => {
        const runId = chosen?.entry.runId ?? null;
        ask.current?.({
            title: m.createJobTitle,
            body: m.createJobBody(runPrefixPattern(runId), queries.length),
            notes: queries.some((q) => q.table === "businessunit") ? [m.businessUnits] : [],
            confirm: m.createJobConfirm,
            onConfirm: () => void cleanup.getState().createBulkDeleteJob(queries, runId),
        });
    };
    const askToDelete = (entry: RunLogEntry, records: DeleteSteps) => {
        // The run stays the choice when it is gone, so that nothing else is chosen under the pointer.
        setPicked(entry.runId);
        ask.current?.(deletionQuestion(m, entry, records, () => void cleanup.getState().deleteRun(entry.runId, records)));
    };
    const records = chosen?.left.records;

    return (
        <>
            <div className="fields-scroll">
                <section className="cleanup-tool" aria-label={m.directTitle}>
                    <h3 id={title}>{m.which}</h3>
                    <div className="cleanup-runs" role="radiogroup" aria-labelledby={title}>
                        {runs.length === 0 && <p className="cleanup-none">{m.noRuns}</p>}
                        {runs.map(({ entry, left }) => (
                            <label key={entry.runId}>
                                <input type="radio" name="cleanup-run" checked={chosen?.entry === entry} onChange={() => setPicked(entry.runId)} />
                                <span className="runlog-id">{entry.runId}</span>
                                <span>{messages.runLog.when(new Date(entry.at), new Date())}</span>
                                <strong>{left.count > 0 ? m.records(left.count) : m.perhapsSome}</strong>
                                <Cards text={runCards(entry, left.count > 0 ? left.records : [], tableName)} />
                            </label>
                        ))}
                        {scenario.nodes.length > 0 && (
                            <label className="cleanup-all">
                                <input type="radio" name="cleanup-run" checked={all} onChange={() => setPicked(ALL)} />
                                <span>
                                    <strong>{m.allOfTables}</strong>
                                    {m.fromColleagues} <code>{RUN_PREFIX_START}</code>
                                </span>
                            </label>
                        )}
                    </div>
                    {!all && chosen?.left.count === 0 && <p className="cleanup-hint">{m.perhapsSomeWhy}</p>}
                    {unread && (
                        <Refusal role="alert">
                            {m.unread(unread.tables.map(tableName).join(", "), unread.reason)}{" "}
                            <button type="button" className="link-btn" onClick={runTables.retry}>
                                {m.readAgain}
                            </button>
                        </Refusal>
                    )}
                    <div className="cleanup-direct">
                        {records && (
                            <button type="button" className="btn primary" onClick={() => askToDelete(chosen.entry, records)} disabled={busy}>
                                {m.deleteRun(chosen.left.count, chosen.entry.runId)}
                            </button>
                        )}
                        {(all || chosen) && (
                            <button
                                type="button"
                                className={records ? "btn" : "btn primary"}
                                onClick={askForJob}
                                disabled={queries.length === 0 || job.status === "creating" || busy}
                            >
                                {records ? m.createJobInstead : m.createJob}
                            </button>
                        )}
                    </div>
                    <div role="status" className="cleanup-status">
                        {job.status === "created" && <p>{m.jobCreated(job.name)}</p>}
                        {job.status === "failed" && <Refusal role="alert">{m.jobFailed(job.error)}</Refusal>}
                        <DeletionStatus cleanup={cleanup} tableName={tableName} />
                    </div>
                </section>
                {queries.length > 0 && <ByHand queries={queries} clipboard={clipboard} tableName={tableName} />}
            </div>
            <ConfirmCleanup askRef={ask} environment={environment} />
        </>
    );
}

const Cards = ({ text }: { text: string }) => (
    <span className="cleanup-cards" title={text}>
        {text}
    </span>
);

/** The way without the tool: the steps in D365 and one query per table to copy. */
function ByHand({ queries, clipboard, tableName }: { queries: readonly CleanupQuery[]; clipboard: Clipboard; tableName: (table: string) => string }) {
    const m = useMessages().cleanup;
    /** The text last copied, or the one whose copy failed. */
    const [copy, setCopy] = useState<{ text: string; ok: boolean } | null>(null);
    const copyText = (text: string) => {
        clipboard.copyText(text).then(
            () => setCopy({ text, ok: true }),
            () => setCopy({ text, ok: false }),
        );
    };
    const labelOf = (text: string, before: string) => (copy?.text !== text ? before : copy.ok ? m.copied : m.copyFailed);
    // Each query gets a comment with its table, so the text still says which job it belongs to.
    const everything = queries.map((q, index) => `<!-- ${index + 1}. ${q.table} -->\n${q.fetchXml}`).join("\n\n");
    return (
        <details className="cleanup-manual">
            <summary>{m.manualTitle}</summary>
            <div className="cleanup-manual-head">
                <p>{m.intro}</p>
                <button type="button" className="btn" aria-label={m.copyAllLabel} onClick={() => copyText(everything)}>
                    {labelOf(everything, m.copyAll)}
                </button>
            </div>
            {queries.some((q) => q.table === "businessunit") && <p className="cleanup-first">{m.businessUnitsByHand}</p>}
            <ol className="cleanup-help">
                {m.help.map((step) => (
                    <li key={step}>{step}</li>
                ))}
            </ol>
            <ol className="cleanup-steps" aria-label={m.orderLabel}>
                {queries.map((q, index) => (
                    <li key={q.table}>
                        <div className="cleanup-head">
                            <h3>
                                {index + 1}. {tableName(q.table)}
                            </h3>
                            <code>
                                {q.table} · {q.column}
                            </code>
                            <button type="button" className="btn" aria-label={m.copyQuery(tableName(q.table))} onClick={() => copyText(q.fetchXml)}>
                                {labelOf(q.fetchXml, m.copy)}
                            </button>
                        </div>
                        <pre>{q.fetchXml}</pre>
                    </li>
                ))}
            </ol>
        </details>
    );
}
