/** Below the bar: the inputs on the left, the run with its code on the right. */
import { useMemo, useState } from "react";
import type { CaptureState } from "../../app/captureStore";
import type { CaseState } from "../../app/caseStore";
import type { DeskState } from "../../app/deskStore";
import { enteredFor, NEW_DRAFT, undescribed } from "../../app/draft";
import { orderKey, type Run, type RunState } from "../../app/runStore";
import { beforeCorrection, type Work } from "../../app/work";
import type { KnownBuild } from "../../core/build";
import type { RealCall } from "../../core/capture";
import { caseTarget } from "../../core/cases";
import { imagesReadIn } from "../../core/code";
import type { DataverseClient } from "../../core/ports";
import { idOf } from "../../core/run";
import { caseInView, isCurrent, type KnownCase } from "../cases";
import { useMessages } from "../i18n";
import { CaseBox } from "./CaseBox";
import { CaseList } from "./CaseList";
import { CompareView } from "./CompareView";
import { History } from "./History";
import { Icon } from "./Icon";
import { InputPanel } from "./InputPanel";
import type { OpenRecordPage } from "./OpenRecord";
import { RunPanel, type ClassCode } from "./RunPanel";

interface Props {
    work: Work;
    desk: DeskState;
    runs: RunState;
    /** Those of the project. */
    ofProject: Run[];
    capture: CaptureState;
    cases: CaseState;
    known: KnownCase[];
    client: DataverseClient;
    build: KnownBuild;
    environment: string;
    code: ClassCode | null;
    /** The code is newer than the build. */
    changed: string[];
    /** Of the newest build. */
    onShowCode: () => void;
    formId: string;
    onStart: () => void;
    onOpenRecord: OpenRecordPage;
    /** See `RealCalls`. */
    onUpdateHelper: (() => void) | null;
    /** See `RunPanel`. */
    onSeeCallers: (() => void) | null;
}

export function Workspace({ work, desk, runs, ofProject, capture, cases, known, build, environment, ...rest }: Props) {
    const { client, code, changed, onShowCode, formId, onStart, onOpenRecord, onUpdateHelper, onSeeCallers } = rest;
    const m = useMessages();
    const [isHistoryOpen, setHistoryOpen] = useState(false);
    const { target, tried, draft, order, key, shown, earlier, compared } = work;

    const reads = useMemo(() => (code ? imagesReadIn(code.source.lines, target.className) : []), [code, target.className]);

    const inView = draft.isReal ? null : caseInView(known, desk.openedCase, tried, key);
    const attempt = runs.attempts[key];
    const outcome = attempt && isCurrent(attempt, tried, build.builtAt) ? attempt.outcome : null;
    const lastRun = work.runs.find(({ id }) => id === attempt?.run);
    const attemptOf = (call: RealCall) => runs.attempts[orderKey({ target: tried, inputs: [], record: null, call })];

    /** Its inputs come back with it, so that both sides belong together. */
    const showRun = (run: Run) => {
        desk.show(target, { draft: enteredFor(run) });
        runs.forgetFailure();
        runs.show(run.id);
    };
    const showCall = (call: RealCall) => {
        desk.show(target, { draft: { ...draft, call } });
        const run = work.runs.find(({ id }) => id === attemptOf(call)?.run);
        if (run) runs.show(run.id);
    };
    const showCase = ({ testCase, order, key }: KnownCase) => {
        if (!order) return;
        const { target, trigger } = undescribed(order.target);
        desk.show(target, { openedCase: testCase.id, draft: { ...NEW_DRAFT, inputs: order.typed, record: testCase.record, trigger } });
        const run = ofProject.find(({ id }) => id === runs.attempts[key ?? ""]?.run);
        if (run && !run.isPast) runs.show(run.id);
    };
    const runAll = () =>
        void runs.startAll(
            known.flatMap(({ order, testCase }) => (order?.isFit ? [{ target: order.target, inputs: order.typed, record: testCase.record }] : [])),
        );
    const failure = runs.failure && orderKey(runs.failure.order) === key ? runs.failure : null;
    const changedRun = work.changed?.run;
    const compare = (run: Run) => shown && runs.show(shown.id, run.id);
    return (
        <div className="workspace">
            <InputPanel
                reads={reads}
                id={formId}
                target={tried}
                client={client}
                environment={environment}
                draft={draft}
                problems={work.isChecked ? work.problems : {}}
                isConfirmed={work.isConfirmed}
                onDraft={(changed) => desk.enter(target, changed)}
                onConfirm={(isConfirmed) => desk.confirm(target, isConfirmed)}
                onOpenRecord={onOpenRecord}
                onStart={onStart}
                capture={capture}
                attemptOf={attemptOf}
                runs={work.runs}
                call={work.call}
                onCall={showCall}
                onUpdateHelper={onUpdateHelper}
            >
                <CaseList
                    store={cases}
                    cases={known}
                    selected={inView}
                    changed={changed}
                    canRun={runs.current === null && known.some(({ order }) => order?.isFit)}
                    isRunning={runs.current !== null}
                    className={target.className}
                    onOpen={showCase}
                    onRunAll={runAll}
                >
                    {cases.cases.status === "ready" && (
                        <CaseBox
                            key={key}
                            store={cases}
                            order={work.isWrong ? null : { of: caseTarget(order.target), inputs: order.inputs, record: order.record }}
                            outcome={outcome}
                            known={inView}
                            isChanged={inView?.key !== key || !inView.order?.isFit}
                            names={known.map(({ testCase }) => testCase.name)}
                            onShowRun={outcome && lastRun && lastRun !== shown ? () => runs.show(lastRun.id) : null}
                        />
                    )}
                </CaseList>
            </InputPanel>
            {shown && compared ? (
                <CompareView before={compared} after={shown} earlier={earlier} failure={failure} onBefore={compare} onBack={() => runs.show(shown.id)} />
            ) : (
                <RunPanel
                    className={target.className}
                    run={shown}
                    untried={work.isUntried ? build.builtAt : null}
                    onShowCode={onShowCode}
                    isStale={work.isStale}
                    isNewBuild={earlier[0] !== undefined && earlier[0].build.builtAt !== shown?.build.builtAt}
                    before={beforeCorrection(work)}
                    onCompare={compare}
                    hasOldValues={work.changed !== null}
                    onShowChanged={changedRun ? () => showRun(changedRun) : null}
                    isRunning={runs.isAwaited && runs.current !== null && idOf(runs.current.target) === idOf(tried)}
                    breakpoints={desk.breakpoints}
                    onBreakpoint={desk.toggle}
                    onOpenRecord={onOpenRecord}
                    code={code}
                    failure={failure}
                    onSeeCallers={onSeeCallers}
                    actions={
                        work.runs.length > 0 && (
                            <button type="button" className="button bare" aria-expanded={isHistoryOpen} onClick={() => setHistoryOpen(!isHistoryOpen)}>
                                <Icon name="history" />
                                {m.list.runs}
                            </button>
                        )
                    }
                >
                    {isHistoryOpen && <History runs={work.runs} shown={shown} earlier={earlier} onShow={showRun} onCompare={compare} />}
                </RunPanel>
            )}
        </div>
    );
}
