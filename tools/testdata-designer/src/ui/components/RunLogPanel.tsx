import { useState } from "react";
import { useStore } from "zustand";
import type { RunLogStore } from "../../app/runLogStore";
import type { Clipboard, LinkOpener } from "../../core/ports";
import type { RunLogEntry } from "../../core/run";
import { cardLabels } from "../cardLabels";
import { useMessages } from "../i18n/useMessages";
import { failureHint } from "../failureHint";
import { recordTitle } from "../recordTitle";
import { CreatedRecord } from "./CreatedRecord";
import { Icon } from "./Icon";

interface RunLogPanelProps {
    log: RunLogStore;
    clipboard: Clipboard;
    links: LinkOpener;
    tableName: (table: string) => string;
}

/**
 * The tab "Letzte Läufe": every run with the records it created per card, each with a link to its
 * form in the environment the run wrote to. The newest run starts open, older ones open on request.
 */
export function RunLogPanel({ log, clipboard, links, tableName }: RunLogPanelProps) {
    const m = useMessages();
    const entries = useStore(log, (s) => s.entries);
    const saveError = useStore(log, (s) => s.saveError);
    const loadError = useStore(log, (s) => s.loadError);
    /** Runs the user opened or closed; every other run follows the default (only the newest is open). */
    const [toggled, setToggled] = useState<Record<string, boolean>>({});
    if (entries.length === 0 && !saveError && !loadError) return <p className="dock-note">{m.runLog.empty}</p>;

    return (
        <div className="fields-scroll">
            {loadError && (
                <p className="dock-note" role="alert">
                    {m.runLog.loadFailed(loadError)}
                </p>
            )}
            {saveError && (
                <p className="dock-note" role="alert">
                    {m.runLog.saveFailed(saveError)}
                </p>
            )}
            <ul className="runlog" role="list" aria-label={m.runLog.listLabel}>
                {entries.map((entry, index) => {
                    const expanded = toggled[entry.runId] ?? index === 0;
                    return (
                        <li key={entry.runId}>
                            <RunLogHead entry={entry} open={expanded} onToggle={() => setToggled((t) => ({ ...t, [entry.runId]: !expanded }))} />
                            {expanded && <RunLogBody entry={entry} clipboard={clipboard} links={links} tableName={tableName} />}
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}

function RunLogHead({ entry, open, onToggle }: { entry: RunLogEntry; open: boolean; onToggle: () => void }) {
    const messages = useMessages();
    const m = messages.runLog;
    const problems = [...(entry.failed > 0 ? [m.failed(entry.failed)] : []), ...(entry.skipped > 0 ? [m.skipped(entry.skipped)] : [])];
    return (
        <button type="button" className="runlog-head" aria-expanded={open} onClick={onToggle}>
            <span className="runlog-id">{m.title(entry.runId)}</span>
            <span>{m.time(new Date(entry.at))}</span>
            <span>{entry.environment?.name ?? m.unknownEnvironment}</span>
            {entry.runAs && <span>{messages.run.asUser(entry.runAs)}</span>}
            <span>{m.created(entry.created)}</span>
            {entry.deleted && <span>{m.deleted[entry.deleted]}</span>}
            {(problems.length > 0 || entry.outcome !== "done") && (
                <span className="runlog-trouble">
                    <Icon name="alert" size={14} />
                    {[...(entry.outcome === "done" ? [] : [m.outcomes[entry.outcome]]), ...problems].join(" · ")}
                </span>
            )}
        </button>
    );
}

function RunLogBody({ entry, clipboard, links, tableName }: Omit<RunLogPanelProps, "log"> & { entry: RunLogEntry }) {
    const messages = useMessages();
    const m = messages.runLog;
    const labels = cardLabels({ nodes: entry.cards.map((c) => ({ id: c.nodeId, table: c.table, alias: c.alias })) }, tableName);
    const failures = entry.cards.flatMap((card) =>
        card.failed.map((f) => ({
            key: `${card.nodeId}#${String(f.number)}`,
            text: `${recordTitle(labels[card.nodeId] ?? card.table, f.number, f.name, entry.runId)}: `,
            failure: f,
        })),
    );
    return (
        <div className="runlog-body">
            {entry.deleted && <p className="runlog-note">{m.deletedNote[entry.deleted]}</p>}
            {entry.error && (
                <p role="status" className="runlog-note">
                    <Icon name="alert" size={14} />
                    {m.interrupted(entry.error)}
                </p>
            )}
            {failures.length > 0 && (
                <ul className="problems" role="list" aria-label={messages.run.failuresLabel}>
                    {failures.map(({ key, text, failure }) => {
                        const hint = failureHint(failure.message, messages.run);
                        return (
                            <li key={key} className="problem static">
                                <Icon name="alert" size={14} />
                                <span className="problem-body">
                                    <span>
                                        <span className="problem-card">{text}</span>
                                        {failure.id ? messages.run.statusNotSet(failure.message) : failure.message}
                                    </span>
                                    {hint && <span className="problem-hint">{hint}</span>}
                                </span>
                            </li>
                        );
                    })}
                </ul>
            )}
            {entry.cards
                .filter((card) => card.createdCount > 0)
                .map((card) => (
                    <section key={card.nodeId} className="runlog-card">
                        <h3>
                            {labels[card.nodeId] ?? card.table} <span className="count">{card.createdCount}</span>
                            {card.status && <span className="runlog-status">{m.status(card.status)}</span>}
                        </h3>
                        <ul role="list" aria-label={labels[card.nodeId] ?? card.table}>
                            {card.created.map((record) => {
                                const name = record.name ?? `${labels[card.nodeId] ?? card.table} ${String(record.number)}`;
                                return (
                                    <li key={`${String(record.number)}-${record.id}`}>
                                        <CreatedRecord
                                            name={name}
                                            table={card.table}
                                            id={record.id}
                                            // A deleted record has no form to open.
                                            environmentUrl={entry.deleted === "all" ? null : (entry.environment?.url ?? null)}
                                            clipboard={clipboard}
                                            links={links}
                                        />
                                    </li>
                                );
                            })}
                            {card.createdCount > card.created.length && <li className="runlog-more">{m.more(card.createdCount - card.created.length)}</li>}
                        </ul>
                    </section>
                ))}
        </div>
    );
}
