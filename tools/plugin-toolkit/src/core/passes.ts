/** Which time of a line belongs beside the code: a loop runs its lines many times, and those of different rounds do not fit together. */
import { codeOnly, lastLineOf, loopsIn, type Lines } from "./code";
import { visitsOf } from "./lineNotes";
import { hasGap, type Recording, type Step } from "./recording";
import { openCalls } from "./walk";

interface Loop extends Lines {
    /** The line its rounds begin with. When the first line is another one, that one has no round, such as the `var i = 0` of a `for (…)` over several lines. */
    head: number;
    /** A step of the method it belongs to. A lambda inside a loop is a method of its own, without that loop. */
    of: Step;
}

/** The round of a loop that is open at a step. */
interface Round extends Loop {
    at: number;
    from: number;
    /** The step the next round begins with. */
    until: number;
}

/** The call of a method that is open at a step. */
interface Call {
    at: number;
    step: Step;
    /** The lines of the method, up to the end of its last statement. */
    lines: Lines;
    /**
     * The steps from which on and until which a lambda in its code belongs to it, when nobody knows who has called that: until the method is called again. With
     * calls of one method inside each other that is no answer, and every step can belong to it.
     */
    from: number;
    until: number;
}

export interface Time {
    /** The one that is the closest to what is in view. */
    closest: number;
    /** The one in the same round of every loop around it, and in the same call of the method. Null when the line has not run there. */
    inPass: number | null;
}

const isInside = (line: number, { first, last }: Lines) => first <= line && line <= last;

const isSameMethod = (one: Step | undefined, other: Step | undefined) =>
    one?.method === other?.method && one?.first === other?.first && one?.length === other?.length;

/** The innermost loop that is around both lines. */
const loopAround = <T extends Lines>(loops: T[], one: number, other: number) => loops.findLast((loop) => isInside(one, loop) && isInside(other, loop));

/** Every step in a file with the lines its frame has run before it. */
function* stepsIn({ steps }: Recording, file: string): Generator<{ step: Step; at: number; before: number[]; previous: number }> {
    const frames = new Map<number, number[]>();
    for (const [at, step] of steps.entries()) {
        if (step.file !== file) continue;
        const before = frames.get(step.frame) ?? [];
        frames.set(step.frame, before);
        yield { step, at, before, previous: before.at(-1) ?? 0 };
        before.push(step.line);
    }
}

/** The loops that have gone back at least once. That they did is in the recording, but where they are is in the code. */
function loopsOf(recording: Recording, file: string, code: string[]): Loop[] {
    const written = loopsIn(code);
    const found = new Map<Lines, Loop>();
    for (const { step, before, previous } of stepsIn(recording, file)) {
        const { line } = step;
        const loop = line < previous && loopAround(written, line, previous);
        if (!loop) continue;
        const sinceEntry = before.slice(before.findLastIndex((each) => !isInside(each, loop)) + 1);
        // The first line of `while (true)` runs only when the first round is over. Any other line that is new begins no round, such as a `finally`.
        if (line !== loop.first && !sinceEntry.includes(line)) continue;
        // A `for (…)` over several lines goes back to more than one of them.
        found.set(loop, { ...loop, head: Math.min(line, found.get(loop)?.head ?? line), of: step });
    }
    return written.flatMap((loop) => found.get(loop) ?? []);
}

/** The steps at which the rounds of a loop begin: where a method comes into it, and where it goes back to its head or to where it came in. */
function roundStartsOf(recording: Recording, file: string, loops: Loop[], loop: Loop): number[] {
    /** The lines at which it was entered from above. */
    const entries = new Set<number>();
    const starts: number[] = [];
    for (const { step, at, previous } of stepsIn(recording, file)) {
        if (!isSameMethod(step, loop.of)) continue;
        const { line } = step;
        const isFromOutside = isInside(line, loop) && !isInside(previous, loop);
        if (isFromOutside && line > previous) entries.add(line);
        // A filter below the loop runs before a `finally` in it, which is no way into the loop.
        const isEntered = isFromOutside && entries.has(line);
        // A `continue` in `while (true)` can leave out the head of a Release build.
        const isAtBegin = line === loop.head || entries.has(line);
        const isNext = isAtBegin && line < previous && loopAround(loops, line, previous) === loop;
        if (isEntered || isNext) starts.push(at);
    }
    return starts;
}

/** Whether a method can go on as another frame. Then nobody can tell its calls and rounds apart, and without its code nobody knows whether it can. */
const canPause = (code: string[], { first, last }: Lines) =>
    !code.some(Boolean) || code.slice(first - 1, last).some((line) => /\b(?:await|yield)\b/.test(line));

/** @param lines The file, empty when it is not the one that has run. @returns When each line was run, for the step in view. */
export function passesOf(recording: Recording, file: string, lines: string[]): (step: number | null) => Map<number, Time> {
    const { steps, callers } = recording;
    const code = codeOnly(lines);
    const visits = visitsOf(recording, file);
    const loops = loopsOf(recording, file, code);
    const starts = new Map(loops.map((loop) => [loop, roundStartsOf(recording, file, loops, loop)]));

    const isLeftOut = (one: number, other: number) => {
        const [first, second] = [steps[Math.min(one, other)], steps[Math.max(one, other)]];
        return first !== undefined && second !== undefined && hasGap(recording, first, second);
    };
    const roundsAt = ({ at }: Call): Round[] =>
        loops
            .filter((loop) => isInside(steps[at]?.line ?? 0, loop) && isSameMethod(loop.of, steps[at]))
            .map((loop) => {
                const own = (starts.get(loop) ?? []).filter((each) => steps[each]?.frame === steps[at]?.frame);
                return { ...loop, at, from: own.findLast((each) => each <= at) ?? 0, until: own.find((each) => each > at) ?? steps.length };
            });
    const isInRound = (time: number, { at, from, until }: Round) => time >= from && time < until && !isLeftOut(time, at);

    /** The first and the last step of each frame, in the order they begin. */
    const frames = new Map<number, { step: Step; from: number; to: number }>();
    steps.forEach((step, at) => frames.set(step.frame, { step, from: at, ...frames.get(step.frame), to: at }));

    const callAt = (at: number): Call | null => {
        const step = steps[at];
        const own = step && frames.get(step.frame);
        if (step?.file !== file || !own) return null;
        // The helper knows where the last statement begins, and it can go on.
        const all = { first: step.first, last: lastLineOf(code, step.first + step.length) };
        if (canPause(code, all)) return null;
        const calls = [...frames.values()].filter((each) => isSameMethod(each.step, step));
        /** How far the calls of the method and its lambdas before the one in turn go. */
        let reached = 0;
        let callsItself = false;
        for (const each of frames.values()) {
            if (each.step.method !== step.method) continue;
            callsItself ||= each.from < reached && isSameMethod(each.step, step);
            reached = Math.max(reached, each.to);
        }
        const until = calls.find(({ from }) => from > own.from)?.from ?? steps.length;
        return { at, step, lines: all, ...(callsItself ? { from: 0, until: steps.length } : { from: own.from, until }) };
    };
    /** Whether a step runs the method of a call, or a lambda in the code of it, which has the same name. */
    const isPartOf = (step: Step | undefined, { step: { method }, lines: all }: Call) =>
        step?.method === method && isInside(step.first, all) && isInside(step.first + step.length, all);
    const isInCall = (time: number, call: Call) => {
        for (let frame = steps[time]?.frame; frame; frame = callers.get(frame))
            if (isSameMethod(frames.get(frame)?.step, call.step)) return frame === call.step.frame;
        return time >= call.from && time < call.until;
    };

    return (step) => {
        const open = (step === null ? [] : openCalls(recording, step)).flatMap((at) => callAt(at) ?? []);
        /** Without those around another call of the same method, which has run its own lines since. */
        const calls = open.filter((call, index) => !open.slice(index + 1).some((inner) => isPartOf(call.step, inner)));
        const rounds = calls.flatMap(roundsAt);
        const closestOf = (times: number[]) => (step === null ? undefined : times.findLast((each) => each <= step)) ?? times[0];
        const timeOf = (line: number, all: number[]): Time => {
            const callsAround = calls.filter((call) => isPartOf(steps[all[0] ?? -1], call));
            const roundsAround = rounds.filter(({ first, head, last }) => (line > first || line === head) && line <= last);
            const inPass = all.filter((time) => callsAround.every((call) => isInCall(time, call)) && roundsAround.every((round) => isInRound(time, round)));
            return { closest: closestOf(all) ?? 0, inPass: closestOf(inPass) ?? null };
        };
        return new Map([...visits].map(([line, all]) => [line, timeOf(line, all)]));
    };
}
