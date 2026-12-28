import { useMemo } from "react";
import { useStore } from "zustand";
import type { Clipboard, EnvironmentInfo, LinkOpener } from "../../core/ports";
import type { RunLogStore } from "../../app/runLogStore";
import type { RunState, RunStore } from "../../app/runStore";
import type { CreatedEvent, FailureEvent, RunEvent } from "../../core/run";
import { recordTotals } from "../../core/plan";
import type { Messages } from "../i18n";
import { useMessages } from "../i18n/useMessages";
import { failureHint } from "../failureHint";
import { recordTitle } from "../recordTitle";
import { ContinueRun } from "./ContinueRun";
import { CreatedRecord } from "./CreatedRecord";
import { Icon } from "./Icon";
import { ReadBack } from "./ReadBack";

interface RunPanelProps {
    run: RunStore;
    /** Knows whether records of the run were deleted since. */
    log: RunLogStore;
    /** Card labels by node id. */
    labels: Record<string, string>;
    /** Opens the cleanup tab, where the finished run's records can be removed. */
    onOpenCleanup: () => void;
    /** Selects a card on the canvas, so the failed record's card can be fixed. */
    onSelect: (nodeId: string) => void;
    /** Display name of a column of a card's table, falling back to the logical name. */
    columnName: (nodeId: string, column: string) => string;
    /** Where the tool is connected, for continuing a run. */
    environment: EnvironmentInfo | null;
    clipboard: Clipboard;
    links: LinkOpener;
}

const recordName = (event: RunEvent, labels: Record<string, string>) => `${labels[event.nodeId] ?? event.nodeId} ${String(event.number)}`;

/** A created record by the name it got in Dataverse (as the run log shows it); the card and its number when the table has no prefix column. */
const createdName = (event: CreatedEvent, labels: Record<string, string>) => event.name ?? recordName(event, labels);

function failureText(event: FailureEvent, m: Messages["run"], labels: Record<string, string>): string {
    if (event.outcome === "skipped") return event.link ? m.linksGivenUp(event.link.relationship) : m.skipped;
    if (event.link)
        return m.linkFailed(
            `${labels[event.link.otherNodeId] ?? event.link.otherNodeId} ${String(event.link.otherNumber)}`,
            event.link.relationship,
            event.message,
        );
    return event.id ? m.statusNotSet(event.message) : event.message;
}

/** A record that was created and only missed its status counts as failed, but it is there. */
const exists = (event: FailureEvent) => event.outcome === "failed" && event.id !== undefined;

/** How the run stands; one that finished is only done when nothing is missing. */
function phaseOf({ status, error, result, created, failures }: RunState): keyof Messages["run"]["phases"] {
    if (status === "running") return "running";
    if (error) return "failed";
    if (result?.aborted) return "aborted";
    if (result?.failed === 0 && result.skipped === 0) return "done";
    return created === 0 && !failures.some(exists) ? "nothing" : "withErrors";
}

/** The run tab: progress of the current run, every failed or skipped record and the records created last. */
export function RunPanel({ run, log, labels, onOpenCleanup, onSelect, columnName, environment, clipboard, links }: RunPanelProps) {
    const messages = useMessages();
    const m = messages.run;
    const state = useStore(run);
    const deleted = useStore(log, (s) => s.entries.find((e) => e.runId === state.runId)?.deleted);
    const refusal = state.refusal && (
        <p className="dock-note" role="alert">
            {m.nothingNew(state.refusal)}
        </p>
    );
    if (state.status === "idle") return refusal || <p className="dock-note">{m.idle}</p>;

    const tableOf = Object.fromEntries((state.ran?.scenario.nodes ?? []).map((n) => [n.id, n.table]));
    const linked = state.result?.associated ?? 0;
    const phase = phaseOf(state);
    const succeeded = phase === "done";
    return (
        <>
            <div className="dock-filters">
                <span className="preview-run">{messages.preview.runId(state.runId ?? "")}</span>
                <span className={`run-phase${succeeded ? " done" : state.status === "finished" ? " failed" : ""}`}>
                    {state.status === "finished" && <Icon name={succeeded ? "check" : "alert"} size={14} />}
                    {m.phases[phase]}
                </span>
                {state.runAs && <span className="run-status">{m.asUser(state.runAs)}</span>}
                <progress
                    className={succeeded ? "run-progress done" : "run-progress"}
                    aria-label={m.progressLabel}
                    max={Math.max(state.total, 1)}
                    value={state.created}
                />
                <span className="run-status" role="status" aria-live="polite">
                    {linked > 0 ? m.progressWithLinks(state.created, state.total, linked) : m.progress(state.created, state.total)}
                </span>
                <div className="run-actions">
                    {state.status === "running" && (
                        <button type="button" className="btn" onClick={() => state.abort()}>
                            {m.abort}
                        </button>
                    )}
                    <ContinueRun run={run} environment={environment} labels={labels} columnName={columnName} />
                    {state.status === "finished" && (state.created > 0 || state.failures.some(exists)) && deleted !== "all" && (
                        <button type="button" className="btn" onClick={onOpenCleanup}>
                            {m.cleanUpRun}
                        </button>
                    )}
                </div>
            </div>
            <div className="fields-scroll">
                {refusal}
                {state.error && (
                    <p className="dock-note" role="alert">
                        {m.interrupted(state.error)}
                    </p>
                )}
                {deleted && <p className="dock-note">{messages.runLog.deletedNote[deleted]}</p>}
                {state.failures.length > 0 && (
                    <ul className="problems" aria-label={m.failuresLabel}>
                        {state.failures.map((event, index) => {
                            // A failed link is not about a column of the card, so the hints for values and columns do not fit it.
                            const hint = event.outcome === "failed" && !event.link ? failureHint(event.message, m) : null;
                            return (
                                <li key={`${event.nodeId}#${String(event.number)}#${String(index)}`} className="problem static">
                                    <Icon name="alert" size={14} />
                                    <span className="problem-body">
                                        <span>
                                            <span className="problem-card">
                                                {recordTitle(labels[event.nodeId] ?? event.nodeId, event.number, event.name, state.runId)}:
                                            </span>{" "}
                                            {failureText(event, m, labels)}
                                        </span>
                                        {hint && <span className="problem-hint">{hint}</span>}
                                    </span>
                                    {/* A card that was deleted since the run has nothing to show. */}
                                    {labels[event.nodeId] && (
                                        <button
                                            type="button"
                                            className="btn"
                                            aria-label={m.showCardFor(recordName(event, labels))}
                                            onClick={() => onSelect(event.nodeId)}
                                        >
                                            {m.showCard}
                                        </button>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                )}
                <CreatedPerCard run={run} labels={labels} />
                <ul className="run-log" aria-label={m.recentLabel}>
                    {state.recent.map((event) => (
                        <li key={event.id}>
                            <CreatedRecord
                                name={createdName(event, labels)}
                                card={labels[event.nodeId]}
                                table={tableOf[event.nodeId]}
                                id={event.id}
                                environmentUrl={deleted === "all" ? null : state.environmentUrl}
                                clipboard={clipboard}
                                links={links}
                            />
                        </li>
                    ))}
                </ul>
                <ReadBack run={run} labels={labels} />
            </div>
        </>
    );
}

/** How many records every card of the run got: the answer to "did it create what I planned?". */
function CreatedPerCard({ run, labels }: { run: RunStore; labels: Record<string, string> }) {
    const m = useMessages().run;
    const ran = useStore(run, (s) => s.ran);
    const records = useStore(run, (s) => s.records);
    const created = useMemo(() => {
        const counts = new Map<string, number>();
        for (const { nodeId } of records) counts.set(nodeId, (counts.get(nodeId) ?? 0) + 1);
        return counts;
    }, [records]);
    if (!ran || records.length === 0) return null;
    const planned = recordTotals(ran.scenario);
    return (
        <ul className="run-cards" aria-label={m.perCardLabel}>
            {ran.scenario.nodes
                .filter((n) => !n.existing)
                .map((n) => (
                    <li key={n.id}>
                        {labels[n.id] ?? n.table}
                        <strong>{m.perCard(created.get(n.id) ?? 0, planned.get(n.id) ?? 0)}</strong>
                    </li>
                ))}
        </ul>
    );
}
