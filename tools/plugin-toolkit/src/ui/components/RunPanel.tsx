/** The right side: how the last run has ended, the code with what each line has done, and what came of it. */
import { useRef, type ReactNode } from "react";
import { flushSync } from "react-dom";
import type { FailedStart, Run } from "../../app/runStore";
import { callName, refusedOf } from "../../core/recording";
import type { Source } from "../../core/run";
import { fileName } from "../file";
import { useMessages } from "../i18n";
import { CodeView } from "./CodeView";
import { LineLink } from "./Details";
import { FailureNote } from "./LoadState";
import { Outcome } from "./Outcome";
import { Recorded, type RecordedProps } from "./Recorded";

export interface ClassCode {
    file: string;
    source: Source;
}

interface FinishedProps {
    /** The inputs are others by now. */
    isStale: boolean;
    /** The run before had another build. */
    isNewBuild: boolean;
    /** With the same inputs and the build before. */
    before: Run | null;
    onCompare: (before: Run) => void;
    /** Another plug-in had changed the values of the real call after the tool has heard them. */
    hasOldValues: boolean;
    /** Null when it has not run with the changed values. */
    onShowChanged: (() => void) | null;
    /** The next one is on its way to the environment. */
    isRunning: boolean;
    /** Opens the earlier runs. */
    actions: ReactNode;
}

function Finished({
    run,
    isStale,
    isNewBuild,
    before,
    onCompare,
    hasOldValues,
    onShowChanged,
    isRunning,
    actions,
    onStep,
}: FinishedProps & { run: Run; onStep: (step: number) => void }) {
    const m = useMessages();
    const { recording, keep, call, build } = run;
    const { crash, steps, durationMs } = recording;
    const at = crash && crash.origin.step !== null ? steps[crash.origin.step] : undefined;
    /** One that has ended the run is its crash. */
    const refused = crash ? [] : refusedOf(recording);
    const [firstRefused] = refused;
    const success = firstRefused ? m.result.refused(refused.length, recording.skipped > 0) : m.result.success;
    const title = !crash ? success : at ? m.result.crashAt(at.line, fileName(at.file)) : m.result.crash;
    const isKept = keep && !crash;
    const facts = [m.ms(durationMs), ...(isKept ? [] : [m.result.rolledBack])];
    return (
        <Outcome
            tone={isRunning ? "busy" : isStale || hasOldValues || firstRefused ? "warn" : crash ? "bad" : "good"}
            title={isRunning ? m.form.running : title}
            actions={actions}
        >
            {isStale && !isRunning && <p className="stale">{m.result.isStale}</p>}
            {hasOldValues && !isRunning && <p className="stale">{m.result.hasOldValues}</p>}
            {onShowChanged && !isRunning && (
                <button type="button" className="link" onClick={onShowChanged}>
                    {m.result.showChanged}
                </button>
            )}
            {isKept && <p className="stale">{m.result.isKept}</p>}
            {crash && (
                <p>
                    {crash.origin.message} <span className="technical">{crash.origin.type}</span>
                </p>
            )}
            {firstRefused && <p>{`${callName(firstRefused)}: ${firstRefused.error}`}</p>}
            {crash && crash.origin.message !== crash.message && (
                <p className="hint">
                    {m.result.reported} {crash.message}
                </p>
            )}
            <p className="hint">
                {firstRefused?.step != null && (
                    <>
                        <LineLink recording={recording} of={firstRefused.step} onStep={onStep} />,{" "}
                    </>
                )}
                {facts.join(", ")}
                {call && `. ${m.capture.with(m.exactTime(call.at))}`}
                {isNewBuild && `. ${m.result.newBuild(m.time(build.builtAt))}`}
            </p>
            {before && (
                <button type="button" className="link" onClick={() => onCompare(before)}>
                    {m.result.compare(m.time(before.build.builtAt))}
                </button>
            )}
        </Outcome>
    );
}

interface Props extends FinishedProps, Omit<RecordedProps, "run"> {
    /** Of the class in view. */
    className: string;
    /** The one in view. */
    run: Run | null;
    /** When the newest build was made, while the class has only run with older ones. */
    untried: number | null;
    /** Shows the code of that build. */
    onShowCode: () => void;
    /** The code of the class, to look at before the first run. Null while nobody knows it. */
    code: ClassCode | null;
    /** Why the last run has no recording. */
    failure: FailedStart | null;
    /** The earlier runs. */
    children: ReactNode;
}

export function RunPanel({ className, run, untried, onShowCode, code, failure, children, ...rest }: Props) {
    const { breakpoints, onBreakpoint, onOpenRecord, onSeeCallers, ...finished } = rest;
    const m = useMessages();
    const title = useRef<HTMLHeadingElement>(null);
    const { isRunning, actions } = finished;
    return (
        <main className="panel run">
            {failure && !isRunning && <FailureNote of={failure} title={m.form.failed} />}
            {failure && run && !isRunning && <p className="notice">{m.result.isBefore}</p>}
            {failure?.mayHaveWritten && !isRunning && <p className="problem">{m.form.mayHaveWritten}</p>}
            {run && untried !== null && !isRunning && (
                <p className="notice line wrap">
                    {m.result.newerBuild(m.time(untried))}
                    <button
                        type="button"
                        className="link"
                        onClick={() => {
                            flushSync(onShowCode);
                            title.current?.focus();
                        }}
                    >
                        {m.result.showCode}
                    </button>
                </p>
            )}
            {run ? (
                <Recorded key={run.id} run={run} breakpoints={breakpoints} onBreakpoint={onBreakpoint} onOpenRecord={onOpenRecord} onSeeCallers={onSeeCallers}>
                    {(onStep) => (
                        <>
                            <Finished run={run} onStep={onStep} {...finished} />
                            {children}
                        </>
                    )}
                </Recorded>
            ) : (
                <>
                    <Outcome
                        titleRef={title}
                        tone={isRunning ? "busy" : "idle"}
                        title={isRunning ? m.form.running : untried === null ? m.result.none : m.result.untried(m.time(untried))}
                        actions={actions}
                    >
                        {code && <p className="hint">{m.result.noneHint}</p>}
                    </Outcome>
                    {children}
                    {code?.source.isNewer && <p className="notice">{m.code.isNewer}</p>}
                    {code && (
                        <CodeView
                            className={className}
                            file={code.file}
                            source={code.source}
                            recording={null}
                            step={null}
                            onStep={() => {}}
                            onMove={() => {}}
                            breakpoints={breakpoints}
                            onBreakpoint={onBreakpoint}
                        />
                    )}
                </>
            )}
        </main>
    );
}
