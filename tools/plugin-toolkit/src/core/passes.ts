/** Which time of a line belongs beside the code: a loop runs its lines many times, and those of different rounds do not fit together. */
import { codeOnly, loopsIn } from "./code";
import { visitsOf } from "./lineNotes";
import { hasGap, type Recording, type Step } from "./recording";
import { openCalls } from "./walk";

interface Loop {
    first: number;
    /** The line its rounds begin with. The ones above it, such as the first of a `for (…)` over several lines, have no round. */
    head: number;
    /** The last line that belongs to it. */
    last: number;
    /** The steps its rounds begin with. */
    starts: number[];
}

/** The round of a loop that is open at a step. */
interface Round extends Loop {
    at: number;
    from: number;
    /** The step the next round begins with. */
    until: number;
}

export interface Time {
    /** The one that is the closest to what is in view. */
    closest: number;
    /** The one in the same round of every loop around it, and in the same call of the method. Null when the line has not run there. */
    inPass: number | null;
}

const isInside = (line: number, { first, last }: { first: number; last: number }) => first <= line && line <= last;

/** Every step in a file with the lines its frame has run before it. */
function* linesBefore({ steps }: Recording, file: string): Generator<{ at: number; line: number; before: number[] }> {
    const frames = new Map<number, number[]>();
    for (const [at, { file: of, frame, line }] of steps.entries()) {
        if (of !== file) continue;
        const before = frames.get(frame) ?? [];
        frames.set(frame, before);
        yield { at, line, before };
        before.push(line);
    }
}

/**
 * The loops of a file that have gone back at least once. That they did is in the recording, and where they end is in the code, because a round that leaves a
 * loop goes on further down than those that go back. A `goto` goes back without a loop in the code: that one ends with the last line of its rounds.
 */
function loopsOf(recording: Recording, file: string, code: string[]): Loop[] {
    const written = loopsIn(codeOnly(code));
    const jumps = { first: 0, last: Infinity };
    /** The innermost loop around two lines. It is the one that begins last. */
    const around = (one: number, other: number) => written.findLast((loop) => isInside(one, loop) && isInside(other, loop)) ?? jumps;

    const found = new Map<{ first: number; last: number }, { head: number; last: number }>();
    for (const { line, before } of linesBefore(recording, file)) {
        const previous = before.at(-1) ?? 0;
        if (line >= previous) continue;
        const loop = around(line, previous);
        const since = before.slice(before.findLastIndex((each) => !isInside(each, loop)) + 1);
        // The head of `while (true)` runs for the first time when the first round is over. Any other line that has not run yet begins no round, such as a `finally`.
        if (line !== loop.first && !since.includes(line)) continue;
        const known = found.get(loop);
        // Of several lines a loop goes back to, the first one is its head: a `for (…)` over several lines has more.
        const last = loop === jumps ? Math.max(known?.last ?? 0, ...before.slice(before.lastIndexOf(line))) : loop.last;
        found.set(loop, { head: Math.min(known?.head ?? line, line), last });
    }

    const loops = [...found].map(([loop, range]) => ({ loop, ...range, first: loop === jumps ? range.head : loop.first, starts: [] as number[] }));
    for (const { at, line, before } of linesBefore(recording, file)) {
        const previous = before.at(-1) ?? 0;
        for (const each of loops) {
            const isEntered = isInside(line, each) && !isInside(previous, each);
            const isNext = line === each.head && line < previous && around(line, previous) === each.loop;
            if (isEntered || isNext) each.starts.push(at);
        }
    }
    return loops;
}

const isSameMethod = (one: Step | undefined, other: Step | undefined) =>
    one?.method === other?.method && one?.first === other?.first && one?.length === other?.length;

/** Whether a method can go on as another frame. Then nobody can tell its calls and rounds apart, and without its code nobody knows whether it can. */
const canPause = (code: string[], { first, length }: Step) =>
    !code.length || code.slice(first - 1, first + length).some((line) => /\b(?:await|yield)\b/.test(line));

/** @param code The lines of its file, empty when they are not those that have run. @returns When each line was run, for the step in view. */
export function passesOf(recording: Recording, file: string, code: string[]): (step: number | null) => Map<number, Time> {
    const { steps } = recording;
    const visits = visitsOf(recording, file);
    const loops = loopsOf(recording, file, code);

    const isLeftOut = (one: number, other: number) => {
        const [first, second] = [steps[Math.min(one, other)], steps[Math.max(one, other)]];
        return first !== undefined && second !== undefined && hasGap(recording, first, second);
    };
    const roundsAt = (at: number): Round[] =>
        loops
            .filter((loop) => isInside(steps[at]?.line ?? 0, loop))
            .map((loop) => {
                const starts = loop.starts.filter((each) => steps[each]?.frame === steps[at]?.frame);
                return { ...loop, at, from: starts.findLast((each) => each <= at) ?? 0, until: starts.find((each) => each > at) ?? steps.length };
            });
    const isInRound = (time: number, { at, from, until }: Round) => time >= from && time < until && !isLeftOut(time, at);
    /** The open calls in the file that are one frame each. */
    const callsAt = (step: number) =>
        openCalls(recording, step).filter((at) => {
            const call = steps[at];
            return call?.file === file && !canPause(code, call);
        });

    return (step) => {
        const open = step === null ? [] : callsAt(step);
        const rounds = open.flatMap(roundsAt);
        const closestOf = (times: number[]) => (step === null ? undefined : times.findLast((each) => each <= step)) ?? times[0];
        const timeOf = (line: number, all: number[]): Time => {
            /** The one that runs the method of the line. */
            const call = open.findLast((at) => isSameMethod(steps[at], steps[all[0] ?? -1]));
            const around = rounds.filter(({ head, last }) => head <= line && line <= last);
            const inPass = all.filter(
                (time) => (call === undefined || steps[time]?.frame === steps[call]?.frame) && around.every((round) => isInRound(time, round)),
            );
            return { closest: closestOf(all) ?? 0, inPass: closestOf(inPass) ?? null };
        };
        return new Map([...visits].map(([line, all]) => [line, timeOf(line, all)]));
    };
}
