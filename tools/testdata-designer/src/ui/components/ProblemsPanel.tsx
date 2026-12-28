import { useEffect, useRef } from "react";
import { MANY_RECORDS_WARNING_THRESHOLD, type Issue, type PlanWarning } from "../../core/plan";
import { useMessages } from "../i18n/useMessages";
import { issueText } from "../issueText";
import { Icon } from "./Icon";

interface ProblemsPanelProps {
    issues: Issue[];
    /** Things worth knowing that do not stop a run; listed after the problems. */
    warnings: PlanWarning[];
    /** Card labels by node id. */
    labels: Record<string, string>;
    /** Display name of a column of a card's table, falling back to the logical name. */
    columnName: (nodeId: string, column: string) => string;
    onSelect: (nodeId: string) => void;
    /** Lets a lookup take the records its card's other links lead to. */
    onMatch: (edgeId: string) => void;
}

/** The problems tab: everything that would make a run fail, each one leading to its card, then the warnings, which never stop a run. */
export function ProblemsPanel({ issues, warnings, labels, columnName, onSelect, onMatch }: ProblemsPanelProps) {
    const m = useMessages();
    const list = useRef<HTMLUListElement>(null);
    // The row of a warning goes with it, and the focus would go too: it moves on to the next one, or to the tab.
    const matched = useRef(false);
    useEffect(() => {
        if (!matched.current) return;
        matched.current = false;
        (list.current?.querySelector<HTMLElement>(".warning .btn") ?? document.getElementById("dock-tab-problems"))?.focus();
    });
    if (issues.length === 0 && warnings.length === 0) return <p className="dock-note">{m.problems.none}</p>;
    return (
        <ul ref={list} className="problems" aria-label={m.problems.label}>
            {issues.map((issue) => (
                <li key={`${issue.nodeId}|${issue.code}|${issue.column ?? ""}`}>
                    <button type="button" className="problem" onClick={() => onSelect(issue.nodeId)}>
                        <Icon name="alert" size={14} />
                        <span className="problem-card">{labels[issue.nodeId]}:</span>{" "}
                        {issueText(issue, issue.column ? columnName(issue.nodeId, issue.column) : "", m)}
                    </button>
                </li>
            ))}
            {warnings.map((warning) =>
                warning.code === "many-records" ? (
                    <li key={warning.code}>
                        <p className="problem static warning">
                            <Icon name="alert" size={14} />
                            <span className="problem-card">{m.problems.warningTag}:</span>{" "}
                            {m.problems.manyRecords(warning.records, MANY_RECORDS_WARNING_THRESHOLD)}
                        </p>
                    </li>
                ) : (
                    <li key={warning.edgeId} className="problem static warning">
                        <Icon name="alert" size={14} />
                        <span>
                            <span className="visually-hidden">{m.problems.warningTag}: </span>
                            <span className="problem-card">{labels[warning.nodeId]}:</span>{" "}
                            {m.problems.canDiffer(labels[warning.to] ?? "", labels[warning.via] ?? "")}
                            {warning.records !== null && ` ${m.problems.countOnceMatched(warning.records, labels[warning.nodeId] ?? "")}`}
                        </span>
                        <button
                            type="button"
                            className="btn"
                            title={m.problems.matchTitle}
                            onClick={() => {
                                matched.current = true;
                                onMatch(warning.edgeId);
                            }}
                        >
                            {m.problems.match}
                        </button>
                    </li>
                ),
            )}
        </ul>
    );
}
