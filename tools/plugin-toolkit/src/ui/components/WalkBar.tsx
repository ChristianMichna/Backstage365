/** The way through a run that has ended, line by line and from breakpoint to breakpoint, with the keys of Visual Studio. */
import { useEffect, useMemo } from "react";
import { visitsOf } from "../../core/lineNotes";
import type { Recording } from "../../core/recording";
import { walk } from "../../core/walk";
import { useMessages } from "../i18n";
import { Icon, type IconName } from "./Icon";

type Move = "back" | "next" | "into" | "out" | "lastStop" | "nextStop";

const KEYS: Record<Move, { key: string; isShift: boolean }> = {
    back: { key: "F10", isShift: true },
    next: { key: "F10", isShift: false },
    into: { key: "F11", isShift: false },
    out: { key: "F11", isShift: true },
    lastStop: { key: "F5", isShift: true },
    nextStop: { key: "F5", isShift: false },
};

const STEPS: Array<{ move: Move; icon: IconName }> = [
    { move: "back", icon: "left" },
    { move: "next", icon: "right" },
    { move: "into", icon: "into" },
    { move: "out", icon: "out" },
];

interface Props {
    recording: Recording;
    /** See `placesOf`. */
    places: number[];
    /** See `hitsOf`. */
    hits: number[];
    step: number;
    onStep: (step: number) => void;
}

export function WalkBar({ recording, places, hits, step, onStep }: Props) {
    const { walk: m } = useMessages();
    const { steps, skipped } = recording;
    const last = Math.max(steps.length - 1, 1);
    const to: Record<Move, number | undefined> = {
        back: walk(recording, places, step, "over", -1),
        next: walk(recording, places, step, "over"),
        into: walk(recording, places, step, "into"),
        out: walk(recording, places, step, "out"),
        lastStop: hits.findLast((each) => each < step),
        nextStop: hits.find((each) => each > step),
    };
    const go = (move: Move) => {
        const there = to[move];
        if (there !== undefined) onStep(there);
    };
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.ctrlKey || event.altKey || event.metaKey) return;
            const move = (Object.keys(KEYS) as Move[]).find((each) => KEYS[each].key === event.key && KEYS[each].isShift === event.shiftKey);
            if (!move) return;
            // Not a new page or the whole screen, also at the end of the way.
            event.preventDefault();
            go(move);
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    });
    const now = steps[step];
    const visits = useMemo(() => (now ? visitsOf(recording, now.file).get(now.line) : null) ?? [], [recording, now]);
    const visit = visits.filter((each) => each <= step).length;
    /** In thousandths of the way. A long loop comes to a breakpoint thousands of times, but nobody can tell their dots apart. */
    const dots = useMemo(() => [...new Set(hits.map((each) => Math.round((each / last) * 250) * 4))], [hits, last]);
    const hint = (move: Move) => `${m.hints[move]} (${KEYS[move].isShift ? "⇧" : ""}${KEYS[move].key})`;
    const jump = (move: "lastStop" | "nextStop", icon: IconName) =>
        hits.length > 0 && (
            <button type="button" className="icon-button" aria-label={m[move]} title={hint(move)} disabled={to[move] === undefined} onClick={() => go(move)}>
                <Icon name={icon} />
            </button>
        );
    const place = m.at(step + 1, steps.length);
    return (
        <div className="walk" role="group" aria-label={m.title}>
            {STEPS.map(({ move, icon }) => (
                <button key={move} type="button" className="button" title={hint(move)} disabled={to[move] === undefined} onClick={() => go(move)}>
                    <Icon name={icon} />
                    {m[move]}
                </button>
            ))}
            {jump("lastStop", "left")}
            <div className="track">
                <input
                    type="range"
                    aria-label={m.title}
                    aria-valuetext={place}
                    max={steps.length - 1}
                    value={step}
                    onChange={({ target }) => onStep(Number(target.value))}
                />
                {dots.map((each) => (
                    <span key={each} className="hit" style={{ "--at": each / 1000 } as React.CSSProperties} />
                ))}
            </div>
            {jump("nextStop", "right")}
            <span className="secondary">
                {place}
                {visits.length > 1 && visit > 0 && `, ${m.visit(now?.line ?? 0, visit, visits.length, skipped > 0)}`}
            </span>
        </div>
    );
}
