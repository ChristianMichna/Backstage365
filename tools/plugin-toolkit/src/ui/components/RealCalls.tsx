/** The real calls of a step, each with what came of it with the code of the user. New ones come in by themselves. */
import { Fragment } from "react";
import type { CaptureState } from "../../app/captureStore";
import type { Attempt, Run } from "../../app/runStore";
import type { RealCall } from "../../core/capture";
import { refusedOf } from "../../core/recording";
import type { PluginStep } from "../../core/steps";
import { useMessages, type Messages } from "../i18n";
import { toneOf } from "../tone";
import { FailureNote, LoadState } from "./LoadState";

interface Props {
    step: PluginStep;
    environment: string;
    capture: CaptureState;
    /** What became of a call with the code of the user. */
    attemptOf: (call: RealCall) => Attempt | undefined;
    runs: Run[];
    /** The one that is chosen. */
    call: RealCall | null;
    onCall: (call: RealCall) => void;
    /** Leads to the newer helper. Null when the one in the environment hears calls at once, too. */
    onUpdateHelper: (() => void) | null;
}

/** Those one click has set off, the newest click first, but its calls in their order. */
function bySave(calls: RealCall[]): RealCall[][] {
    const saves = new Map<string, RealCall[]>();
    for (const call of calls) saves.set(call.save, [...(saves.get(call.save) ?? []), call]);
    return [...saves.values()].map((save) => save.sort((a, b) => a.at - b.at || a.depth - b.depth));
}

function tell(run: Run | undefined, attempt: Attempt | undefined, m: Messages): { text: string; tone: string } {
    if (attempt?.failure) return { text: m.calls.notRun, tone: "bad" };
    if (attempt && !run) return { text: m.calls.isGone, tone: "idle" };
    if (!run) return { text: m.calls.open, tone: "idle" };
    const { crash, steps } = run.recording;
    const refused = refusedOf(run.recording).length;
    const success = refused ? m.list.succeeded(run.keep, refused) : m.calls.good;
    const text = crash ? m.list.crashed(steps[crash.origin.step ?? -1]?.line ?? null) : success;
    return { text: run.isNew ? `${m.calls.isNew}, ${text}` : text, tone: toneOf(run.recording) };
}

export function RealCalls({ step, environment, capture, attemptOf, runs, call, onCall, onUpdateHelper }: Props) {
    const m = useMessages();
    const { calls, phase, isListening, isOver, failure, open, wait, stop } = capture;
    const { id, isActive } = step;
    const saves = calls.status === "ready" ? bySave(calls.value) : [];
    const isWaiting = phase === "waiting" || phase === "starting";
    const isSlow = phase === "waiting" && !isListening && onUpdateHelper !== null;
    return (
        <>
            <section className="card" aria-label={m.calls.title}>
                <div role="status">
                    <strong className="line">
                        <span className={isWaiting ? "light busy" : "light idle"} />
                        {phase === "starting" ? m.calls.starting : phase === "waiting" ? m.calls.waiting : phase === "ending" ? m.calls.ending : m.calls.off}
                    </strong>
                </div>
                {phase === "waiting" && <p className="hint">{m.calls.hint(m.step.on(step.message, step.table), isListening)}</p>}
                {isSlow && <p className="hint">{m.calls.sooner}</p>}
                {!isActive && <p className="notice">{m.calls.isOff}</p>}
                {isOver && <p className="notice">{m.calls.isOver}</p>}
                {failure && <FailureNote of={failure} title={m.capture.failed} />}
                {isWaiting && (
                    <div className="line wrap">
                        <button type="button" className="button" onClick={stop}>
                            {m.calls.stop}
                        </button>
                        {isSlow && (
                            <button type="button" className="button" onClick={onUpdateHelper}>
                                {m.calls.toUpdate}
                            </button>
                        )}
                    </div>
                )}
                {phase === "off" && isActive && (
                    <button type="button" className="button" onClick={() => void wait()}>
                        {m.calls.wait}
                    </button>
                )}
                <details className="hint">
                    <summary>{m.calls.how}</summary>
                    {m.calls.about(environment)}
                </details>
            </section>
            <LoadState of={calls} onRetry={() => id && void open(id)} />
            {calls.status === "ready" && !saves.length && !isWaiting && <p className="hint">{m.calls.none}</p>}
            {saves.map((save) => {
                const [first] = save;
                if (!first) return null;
                const title = m.step.on(first.message, first.table);
                return (
                    <section key={first.save} className="stack tight" aria-label={`${title}, ${m.exactTime(first.at)}`}>
                        <div className="line spread">
                            <strong>{title}</strong>
                            <span className="secondary">
                                {save.length > 1 && `${m.calls.count(save.length)}, `}
                                {m.exactTime(first.at)}
                            </span>
                        </div>
                        {save.map((each) => {
                            const attempt = attemptOf(each);
                            const { text, tone } = tell(
                                runs.find((run) => run.id === attempt?.run),
                                attempt,
                                m,
                            );
                            return (
                                <Fragment key={each.id}>
                                    <button
                                        type="button"
                                        className={each.depth > 1 ? "row nested-call" : "row"}
                                        aria-pressed={each.id === call?.id}
                                        onClick={() => onCall(each)}
                                    >
                                        <span className={`light ${tone}`} />
                                        <span className="row-text">
                                            <span>{text}</span>
                                            <span className="secondary whole">
                                                {each.depth > 1 ? m.calls.byPlugin(each.depth) : m.calls.byClick}
                                                {each.error !== null && `. ${m.calls.wasRefused(each.error)}`}
                                            </span>
                                        </span>
                                    </button>
                                    {attempt?.failure && <FailureNote of={attempt.failure} title={m.calls.notRun} />}
                                </Fragment>
                            );
                        })}
                    </section>
                );
            })}
        </>
    );
}
