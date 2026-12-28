/** The code of a file, with what each line has done beside it. */
import { memo, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { codeOnly, indentOf, insideOf, statementsIn } from "../../core/code";
import { notesOf, type LineNote } from "../../core/lineNotes";
import { passesOf, type Time } from "../../core/passes";
import { callName, type Recording } from "../../core/recording";
import type { Source } from "../../core/run";
import { breakpointsIn, type Breakpoint } from "../../core/walk";
import { fileName } from "../file";
import { tokensOf } from "../highlight";
import { useMessages, type Messages } from "../i18n";
import { Icon } from "./Icon";

export const Line = memo(function Line({ text }: { text: string }) {
    return tokensOf(text).map(({ text: part, kind }, index) =>
        kind ? (
            <span key={index} className={`code-${kind}`}>
                {part}
            </span>
        ) : (
            part
        ),
    );
});

/** A longer one stands in full below the code. */
const MOST_CHARACTERS = 240;
const cut = (text: string) => (text.length > MOST_CHARACTERS ? `${text.slice(0, MOST_CHARACTERS)}…` : text);

function tell(note: LineNote, isNamed: boolean, m: Messages): string {
    switch (note.kind) {
        case "value":
            return `${isNamed ? `${note.name} = ` : ""}${note.before === null ? "" : `${note.before} → `}${note.text}`;
        case "call": {
            const { error, durationMs } = note.call;
            return `${callName(note.call)}, ${error === null ? m.ms(durationMs) : `${m.code.refused}: ${error}`}`;
        }
        case "thrown":
            return `${note.type.replace(/^[\w.]*\./, "")}: ${note.message}`;
        case "trace":
            return `${m.code.trace} ${note.text}`;
        case "condition":
            return note.isMet ? m.code.isMet : m.code.isNotMet;
    }
}

const isBad = (note: LineNote) => (note.kind === "thrown" && note.isCrash) || (note.kind === "call" && note.call.error !== null);

const inWords = (notes: LineNote[], m: Messages): string[] => {
    const isNamed = notes.filter(({ kind }) => kind === "value").length > 1;
    return notes.map((note) => tell(note, isNamed, m));
};

function Notes({ of }: { of: LineNote[] }) {
    const texts = inWords(of, useMessages());
    return of.map((note, index) => (
        <span key={index} className={`note-${isBad(note) ? "bad" : note.kind}`} title={texts[index]}>
            {cut(texts[index] ?? "")}
        </span>
    ));
}

interface Props {
    /** The one that is run. It may stand in another file. */
    className: string;
    file: string;
    /** Null when the tool cannot read it. */
    source: Source | null;
    /** Null before the first run. */
    recording: Recording | null;
    /** The one in view. */
    step: number | null;
    onStep: (step: number) => void;
    /** One line back or on. */
    onMove: (by: 1 | -1) => void;
    breakpoints: Breakpoint[];
    /** Sets one, or takes away those that stand there. */
    onBreakpoint: (breakpoint: Breakpoint, there: Breakpoint[]) => void;
}

export function CodeView({ className, file, source, recording, step, onStep, onMove, breakpoints, onBreakpoint }: Props) {
    const messages = useMessages();
    const { code: m } = messages;
    const [isWhole, setWhole] = useState(false);
    const lines = useMemo(() => source?.lines ?? [], [source]);
    const code = useMemo(() => codeOnly(lines), [lines]);
    const inside = useMemo(() => insideOf(code, [className.split(/[.+]/).at(-1) ?? className, fileName(file).replace(/\.\w+$/, "")]), [code, className, file]);
    /** Below the bracket that closes the class. */
    const hasMore = code.slice(inside.last + 1).some((line) => /[^\s}]/.test(line));
    // The lines of a newer file are others than those that ran.
    const timesAt = useMemo(() => (recording ? passesOf(recording, file, source?.isNewer ? [] : lines) : null), [recording, file, source, lines]);
    const now = step === null ? undefined : recording?.steps[step];
    const isOutside = now !== undefined && (now.line < inside.first || now.line > inside.last);
    const { first, last, indent } = isWhole || isOutside ? { first: 1, last: lines.length, indent: 0 } : inside;
    const times = useMemo(() => timesAt?.(step) ?? new Map<number, Time>(), [timesAt, step]);
    const notes = useMemo(
        () =>
            new Map(
                [...times].map(([line, { inPass }]) => [line, recording && inPass !== null ? notesOf(recording, inPass, source?.isNewer ? [] : code) : []]),
            ),
        [recording, times, source, code],
    );
    const stops = useMemo(() => breakpointsIn(breakpoints, file, source ?? undefined), [breakpoints, file, source]);
    const stoppable = recording?.stoppable.get(file);
    const guessed = useMemo(() => statementsIn(code, inside), [code, inside]);
    const current = useRef<HTMLLIElement>(null);
    /** The lines around it matter as well when a run comes into view. After that, only as much moves as has to. */
    const scrolled = useRef<Recording | null>(null);
    useEffect(() => {
        current.current?.scrollIntoView({ block: scrolled.current === recording ? "nearest" : "center" });
        scrolled.current = recording;
    }, [step, file, recording]);
    if (!source) return <p className="notice">{m.noSource(file)}</p>;
    const crash = recording?.crash?.origin.step;
    const crashLine = crash == null ? undefined : recording?.steps[crash];
    const onKeyDown = (event: KeyboardEvent) => {
        const by = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key] as 1 | -1 | undefined;
        if (!by || step === null || event.ctrlKey || event.altKey || event.metaKey) return;
        // The line comes into view by itself.
        event.preventDefault();
        onMove(by);
    };
    return (
        <div className="code-box" role="group" aria-label={m.of(fileName(file))} tabIndex={0} onKeyDown={onKeyDown}>
            {inside.first > 1 && !isOutside && (
                <button type="button" className="fold" aria-expanded={isWhole} onClick={() => setWhole(!isWhole)}>
                    <Icon name={isWhole ? "close" : "plus"} size={12} />
                    {isWhole ? m.hideHead : m.head(inside.first - 1)}
                </button>
            )}
            <ol className={recording ? "code noted" : "code"}>
                {lines.slice(first - 1, last).map((text, index) => {
                    const line = first + index;
                    const isNow = line === now?.line;
                    const time = times.get(line);
                    const hasBreakpoint = stops.has(line);
                    const canStop = hasBreakpoint || (stoppable ? stoppable.has(line) : guessed.has(line));
                    const hasNotRun = Boolean(stoppable?.has(line)) && (time === undefined || time.inPass === null) && recording?.skipped === 0;
                    const missed = !hasNotRun ? undefined : time ? m.notInPass : m.didNotRun;
                    const isCrash = crashLine?.file === file && crashLine.line === line;
                    const colour = [isNow && "now", isCrash && "bad", hasNotRun && "idle"].filter(Boolean).join(" ");
                    const indented = { "--indent": `${Math.max(indentOf(text) - indent, 0)}ch` } as React.CSSProperties;
                    const shown = (
                        <code style={indented}>
                            <Line text={text.trim()} />
                        </code>
                    );
                    return (
                        <li key={line} ref={isNow ? current : null} className={colour || undefined} aria-current={isNow ? "step" : undefined} title={missed}>
                            {canStop ? (
                                <button
                                    type="button"
                                    className="breakpoint"
                                    aria-label={m.breakpoint(line)}
                                    title={hasBreakpoint ? m.removeBreakpoint : m.setBreakpoint}
                                    aria-pressed={hasBreakpoint}
                                    onClick={() => onBreakpoint({ file, line, lines }, stops.get(line) ?? [])}
                                >
                                    {line}
                                </button>
                            ) : (
                                <span className="breakpoint">{line}</span>
                            )}
                            {time === undefined ? (
                                shown
                            ) : (
                                // The arrow keys do the same, so that nobody has to go through all of them.
                                <button type="button" className="line-text" tabIndex={-1} onClick={() => onStep(time.closest)}>
                                    {shown}
                                </button>
                            )}
                            <span className="line-notes">
                                {missed && <span className="unseen">{missed}</span>}
                                <Notes of={notes.get(line) ?? []} />
                            </span>
                        </li>
                    );
                })}
            </ol>
            {hasMore && !isOutside && !isWhole && (
                <button type="button" className="fold" aria-expanded={false} onClick={() => setWhole(true)}>
                    <Icon name="plus" size={12} />
                    {m.tail(inside.last + 1, lines.length)}
                </button>
            )}
            {/* For those who hear it: with the arrow keys nothing else tells where they are. */}
            <p className="unseen" aria-live="polite">
                {now?.file === file && [m.at(now.line, lines[now.line - 1]?.trim() ?? ""), ...inWords(notes.get(now.line) ?? [], messages)].join(", ")}
            </p>
        </div>
    );
}
