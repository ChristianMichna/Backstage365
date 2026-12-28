/** What the user is about to publish: every change in words and in the XML, and whether it may be sent. */
import { useId, useMemo, useState, type MouseEvent } from "react";
import type { DraftChanges, RibbonState } from "../../app/ribbonStore";
import { ownChains, type Chain } from "../../core/ribbon/ownChains";
import type { Environment } from "../../core/ports";
import type { ChangeGroup } from "../../core/ribbon/changeGroups";
import type { OwnRibbon } from "../../core/ribbon/ownRibbon";
import { isWholeApp } from "../../core/ribbon/wholeApp";
import { groupText, partText } from "../changeText";
import { useMessages } from "../i18n";
import { problemText } from "../ribbonText";
import { lackOf } from "../workspace";
import { focusAround } from "../focusAround";
import { Icon } from "./Icon";
import { LoadState } from "./LoadState";
import { Splitter } from "./Splitter";
import { RibbonDiff } from "./RibbonDiff";

interface Props {
    state: RibbonState;
    changes: DraftChanges;
    before: OwnRibbon;
    draft: OwnRibbon;
    /** Null when it is not known where the window is connected. */
    environment: Environment | null | undefined;
    /** Whether an earlier draft may have arrived although its publish broke off. */
    isInDoubt: boolean;
    onConnect: () => void;
    /** Null while nothing can be sent. */
    onPublish: (() => void) | null;
    onBack: () => void;
}

/** The buttons without an action, and the menus without an entry. */
const unfinishedIn = (chains: Chain[]) =>
    chains.flatMap((chain) => {
        const { id, label } = chain.button;
        const lack = lackOf(chain, chains);
        return lack ? [{ id, label, lack }] : [];
    });

/** Every part is in one group only. */
const partKey = ({ changes }: ChangeGroup) => changes.map(({ part }) => `${part.kind}|${part.id}`)[0];

/** The list closes up after the first click, so the second one would take the next change back, too. */
const isDoubleClick = ({ detail }: MouseEvent) => detail > 1;

/** Takes one change back. When others only make sense with it, the user has to agree first. */
function TakeBack({ group, state }: { group: ChangeGroup; state: RibbonState }) {
    const m = useMessages();
    const [asked, setAsked] = useState<{ along: ChangeGroup[]; draft: OwnRibbon } | null>(null);
    const draft = state.edits?.draft;
    // The answer is only true for the draft it was asked for.
    const along = asked && asked.draft === draft ? asked.along : [];
    const { title } = groupText(group, m);
    const isBusy = state.isTakingBack || state.bar.status !== "ready";
    if (along.length)
        return (
            <div className="take-back-along" role="alert">
                <span>{m.changes.takesAlong([...new Set(along.map((each) => groupText(each, m).title))])}</span>
                <div className="buttons">
                    <button
                        type="button"
                        className="take-back"
                        disabled={isBusy}
                        onClick={(event) => {
                            if (isDoubleClick(event)) return;
                            focusAround(event);
                            void state.takeBack(group, true);
                        }}
                    >
                        <Icon name="undo" size={14} />
                        {m.changes.takeAllBack}
                    </button>
                    <button
                        type="button"
                        className="take-back"
                        onClick={(event) => {
                            if (isDoubleClick(event)) return;
                            focusAround(event);
                            setAsked(null);
                        }}
                    >
                        {m.changes.keep}
                    </button>
                </div>
            </div>
        );
    return (
        <button
            type="button"
            className="take-back"
            aria-label={m.changes.takeBackOf(title)}
            disabled={isBusy}
            onClick={(event) => {
                if (isDoubleClick(event)) return;
                focusAround(event);
                void state.takeBack(group).then((others) => draft && setAsked({ along: others, draft }));
            }}
        >
            <Icon name="undo" size={14} />
            {m.changes.takeBack}
        </button>
    );
}

export function ChangesView({
    state,
    changes: { groups, pushedAside, alongWithOthers },
    before,
    draft,
    environment,
    isInDoubt,
    onConnect,
    onPublish,
    onBack,
}: Props) {
    const m = useMessages();
    const prefix = useId();
    const { findings, table, location } = state;
    const chains = useMemo(() => ownChains(draft, null), [draft]);
    const buttons = chains.map((chain) => chain.button);

    const problems = findings.status === "ready" ? findings.value.filter((finding) => finding.blocks) : [];
    const isSound = findings.status === "ready" && !problems.length;
    const changed = new Set(groups.flatMap(({ button, facts }) => [button?.id, ...facts.map((fact) => fact.button.id)]));
    const wasUnfinished = useMemo(() => new Set(unfinishedIn(ownChains(before, null)).map(({ id }) => id)), [before]);
    // It breaks nothing, but nobody means to publish it like that. Those that are live like that already are no news.
    const unfinished = unfinishedIn(chains).filter(({ id }) => changed.has(id) && !wasUnfinished.has(id));

    return (
        <main className="workspace">
            <nav className="panel side changes" tabIndex={-1}>
                <h1>{m.changes.count(groups.length - pushedAside.size)}</h1>
                {groups.map((group, index) => {
                    if (pushedAside.has(group)) return null;
                    const { title, facts } = groupText(group, m);
                    return (
                        <div key={partKey(group)} className="change">
                            {/* The section takes the focus, and the browser scrolls to it. */}
                            <button type="button" className="row" onClick={() => document.getElementById(`${prefix}${index}`)?.focus()}>
                                <span className="row-text wrap">
                                    <span>{title}</span>
                                    {facts.map((fact, line) => (
                                        <span key={line} className="secondary">
                                            {fact}
                                        </span>
                                    ))}
                                </span>
                            </button>

                            {!alongWithOthers.has(group) && <TakeBack group={group} state={state} />}
                        </div>
                    );
                })}
                {/* Without the bar nobody knows where a button goes back to. */}
                {groups.length > 0 && <LoadState of={state.bar} onRetry={() => void state.selectLocation(location)} />}
                {pushedAside.size > 0 && <p className="hint">{m.changes.pushedAside(pushedAside.size)}</p>}
                {(groups.length > 0 || isInDoubt) && (
                    <section aria-label={m.publish.checked}>
                        <h2>{problems.length ? m.publish.problems : m.publish.checked}</h2>
                        {findings.status === "loading" && <p className="hint">{m.findings.checking}</p>}
                        {findings.status === "failed" && table && (
                            <LoadState of={findings} what={m.findings.failed} onRetry={() => void state.openTable(table, location)} />
                        )}
                        {isSound && (
                            <ul className="plain checks">
                                {(["schema", "references", "ids"] as const)
                                    // A harmless one is no reason to stop, but it is missing.
                                    .filter((check) => check !== "references" || !findings.value.length)
                                    .map((check) => (
                                        <li key={check}>
                                            <Icon name="check" />
                                            {m.publish.checks[check]}
                                        </li>
                                    ))}
                            </ul>
                        )}
                        {problems.map(({ part, problem }, index) => (
                            <p key={index} className="notice">
                                {partText(part, buttons)}
                                <span className="more">{problemText(problem, m)}</span>
                            </p>
                        ))}
                        {unfinished.map(({ id, label, lack }) => (
                            <p key={id} className="notice">
                                {m.publish.unfinished(label, m.chain[lack])}
                            </p>
                        ))}
                    </section>
                )}
                <span className="space" />
                {groups.length > 0 && (
                    <button type="button" className="button" onClick={() => state.replaceDraft(before)}>
                        <Icon name="undo" />
                        {m.changes.discard}
                    </button>
                )}
            </nav>
            <Splitter panel="changes" />
            <div className="panel diff-panel">
                {groups.length ? (
                    <RibbonDiff
                        before={before}
                        after={draft}
                        changes={groups}
                        names={{ before: m.changes.inEnvironment, after: m.changes.draft }}
                        idOf={(index) => `${prefix}${index}`}
                    />
                ) : (
                    <p className="hint nothing-changed">{isInDoubt ? m.changes.inDoubt : m.changes.none}</p>
                )}
                {environment === null && (
                    <div className="failure" role="alert">
                        {m.publish.noEnvironment}
                        <button type="button" className="button" onClick={onConnect}>
                            {m.load.retry}
                        </button>
                    </div>
                )}
                <footer>
                    <Icon name="save" size={18} />
                    <div className="row-text wrap">
                        <span>{m.publish.safety}</span>
                        <span className="secondary">{isWholeApp(draft.table) ? m.publish.ofWholeApp.safetyHint : m.publish.safetyHint}</span>
                    </div>
                    <div className="buttons">
                        <button type="button" className="button" onClick={onBack}>
                            {m.publish.back}
                        </button>
                        <button
                            type="button"
                            className="button primary"
                            disabled={!onPublish || !isSound || !(groups.length || isInDoubt)}
                            onClick={() => onPublish?.()}
                        >
                            {environment ? m.publish.send(environment.name) : m.publish.open}
                        </button>
                    </div>
                </footer>
            </div>
        </main>
    );
}
