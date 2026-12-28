/** The code of a run with the way through it, and below it what is known at the line in view. */
import { useMemo, useState, type ReactNode } from "react";
import type { Run } from "../../app/runStore";
import type { Step } from "../../core/recording";
import { nameOf, type Source } from "../../core/run";
import { hitsOf, openCalls, placesOf, walk, type Breakpoint } from "../../core/walk";
import { fileName } from "../file";
import { useMessages } from "../i18n";
import { CodeView } from "./CodeView";
import { Details, type Tab } from "./Details";
import type { OpenRecordPage } from "./OpenRecord";
import { WalkBar } from "./WalkBar";

const isBracket = (line: string | undefined) => /^\s*[{}]\s*$/.test(line ?? "");

const isIdle =
    (sources: Record<string, Source>) =>
    ({ file, line }: Step): boolean =>
        isBracket(sources[file]?.lines[line - 1]);

/** Where the user begins: at their breakpoint, where it has crashed, or at the first line that is neither the constructor nor the base class most projects have. */
function firstStep({ recording, target }: Run, places: number[], hits: number[]): number | null {
    const { steps, crash } = recording;
    const own = places.find((each) => {
        const { method = "" } = steps[each] ?? {};
        return method.startsWith(`${nameOf(target)}.`) && !method.endsWith(".ctor");
    });
    return steps.length ? (hits[0] ?? crash?.origin.step ?? own ?? 0) : null;
}

export interface RecordedProps {
    run: Run;
    breakpoints: Breakpoint[];
    onBreakpoint: (breakpoint: Breakpoint, there: Breakpoint[]) => void;
    onOpenRecord: OpenRecordPage;
    /** Leads to the newer helper, which also says which method has called which. Null when there is none. */
    onSeeCallers: (() => void) | null;
}

interface Props extends RecordedProps {
    /** How the run has ended, with a way to its lines. */
    children: (onStep: (step: number) => void) => ReactNode;
}

export function Recorded({ run, breakpoints, onBreakpoint, onOpenRecord, onSeeCallers, children }: Props) {
    const m = useMessages();
    const { recording, sources, target, build } = run;
    const { steps, crash, callers, skipped, valuesUntil } = recording;
    const places = useMemo(() => placesOf(recording, isIdle(sources)), [recording, sources]);
    const hits = useMemo(() => hitsOf(recording, sources, breakpoints), [recording, sources, breakpoints]);
    const [step, setStep] = useState(() => firstStep(run, places, hits));
    const [tab, setTab] = useState<Tab>(crash || hits.length ? "variables" : "changes");
    const file = steps[step ?? -1]?.file;
    const open = step === null ? [] : openCalls(recording, step);
    const files = [...new Set(steps.map((each) => each.file))];
    /** The open calls lead to the others. */
    const others = open.length > 1 ? files.filter((each) => !open.some((at) => steps[at]?.file === each)) : files.length > 1 ? files : [];
    const isLackingCallers = onSeeCallers !== null && callers.size === 0 && steps.some(({ frame }) => frame !== steps[0]?.frame);
    const look = (next: number) => {
        // What came of the run stays the same on every line, but who goes through them wants to see the values.
        if (tab === "changes") setTab("variables");
        setStep(next);
    };
    return (
        <>
            {children(look)}
            {!steps.length && <p className="notice">{build.pdb ? m.result.noLines : m.result.noSteps}</p>}
            {step !== null && <WalkBar recording={recording} places={places} hits={hits} step={step} onStep={look} />}
            {skipped > 0 && <p className="notice">{m.result.skipped(skipped)}</p>}
            {valuesUntil !== null && <p className="notice">{m.result.noValues(valuesUntil + 1)}</p>}
            {file !== undefined && sources[file]?.isNewer && <p className="notice">{m.code.isNewer}</p>}
            {open.length > 1 && (
                <div className="files" role="group" aria-label={m.walk.calls}>
                    {open.map((at) => (
                        <button key={at} type="button" aria-pressed={at === step} onClick={() => look(at)}>
                            {steps[at]?.method}
                            <span className="secondary">:{steps[at]?.line}</span>
                        </button>
                    ))}
                </div>
            )}
            {(others.length > 0 || isLackingCallers) && (
                <div className="files">
                    {others.length > 0 && (
                        <div role="group" aria-label={m.code.files}>
                            {others.map((each) => (
                                <button key={each} type="button" aria-pressed={each === file} onClick={() => look(steps.findIndex((at) => at.file === each))}>
                                    {fileName(each)}
                                </button>
                            ))}
                        </div>
                    )}
                    {isLackingCallers && (
                        <button type="button" className="link" onClick={onSeeCallers}>
                            {m.walk.seeCalls}
                        </button>
                    )}
                </div>
            )}
            {file !== undefined && (
                <CodeView
                    key={file}
                    className={target.className}
                    file={file}
                    source={sources[file] ?? null}
                    recording={recording}
                    step={step}
                    onStep={look}
                    onMove={(by) => step !== null && look(walk(recording, places, step, "any", by) ?? step)}
                    breakpoints={breakpoints}
                    onBreakpoint={onBreakpoint}
                />
            )}
            <Details run={run} step={step} tab={tab} onTab={setTab} onStep={setStep} onOpenRecord={onOpenRecord} />
        </>
    );
}
