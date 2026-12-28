/** Which time of a line belongs beside the code: a loop runs its lines many times, and those of different rounds do not fit together. */
import { codeOnly, loopsIn, type Lines } from "./code";
import { visitsOf } from "./lineNotes";
import { hasGap, type Recording, type Step } from "./recording";
import { openCalls } from "./walk";

interface Loop extends Lines {
    /** The line its rounds begin with. The ones above it, such as the first of a `for (…)` over several lines, have no round. */
    head: number;
    /** A step of the method it belongs to. A lambda inside a loop is a method of its own, without that loop. */
    of: Step;
}

/** What is open at a step: the round of a loop, or the call of a method. */
interface Pass {
    at: number;
    from: number;
    /** The step the next one begins with. */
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
    const written = loopsIn(codeOnly(code));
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

/** The steps at which the rounds of each loop begin: where a method comes into it, and where it goes back to its head. */
function startsOf(recording: Recording, file: string, loops: Loop[]): Map<Loop, number[]> {
    const starts = new Map(loops.map((loop) => [loop, [] as number[]]));
    for (const { step, at, previous } of stepsIn(recording, file))
        for (const loop of loops) {
            const isEntered = isInside(step.line, loop) && !isInside(previous, loop);
            const isNext = step.line === loop.head && step.line < previous && loopAround(loops, step.line, previous) === loop;
            if (isEntered || isNext) starts.get(loop)?.push(at);
        }
    return starts;
}

/** The lines of the method that a step is in. */
const linesOf = (step: Step | undefined): Lines => ({ first: step?.first ?? 0, last: step ? step.first + step.length : 0 });

/** Whether a method can go on as another frame. Then nobody can tell its calls and rounds apart, and without its code nobody knows whether it can. */
const canPause = (code: string[], { first, length }: Step) =>
    !code.length || code.slice(first - 1, first + length).some((line) => /\b(?:await|yield)\b/.test(line));

/** @param code The lines of its file, empty when they are not those that have run. @returns When each line was run, for the step in view. */
export function passesOf(recording: Recording, file: string, code: string[]): (step: number | null) => Map<number, Time> {
    const { steps } = recording;
    const visits = visitsOf(recording, file);
    const loops = loopsOf(recording, file, code);
    const starts = startsOf(recording, file, loops);

    const isLeftOut = (one: number, other: number) => {
        const [first, second] = [steps[Math.min(one, other)], steps[Math.max(one, other)]];
        return first !== undefined && second !== undefined && hasGap(recording, first, second);
    };
    const roundsAt = (at: number): (Loop & Pass)[] =>
        loops
            .filter((loop) => isInside(steps[at]?.line ?? 0, loop) && isSameMethod(loop.of, steps[at]))
            .map((loop) => {
                const own = (starts.get(loop) ?? []).filter((each) => steps[each]?.frame === steps[at]?.frame);
                return { ...loop, at, from: own.findLast((each) => each <= at) ?? 0, until: own.find((each) => each > at) ?? steps.length };
            });
    const isInRound = (time: number, { at, from, until }: Pass) => time >= from && time < until && !isLeftOut(time, at);
    /** The open calls in the file that are one frame each. */
    const callsAt = (step: number) =>
        openCalls(recording, step).filter((at) => {
            const call = steps[at];
            return call?.file === file && !canPause(code, call);
        });

    const callAt = (at: number): Pass & { own: Step | undefined } => {
        const own = steps[at];
        const again = steps.findIndex((each, index) => index > at && each.frame > (own?.frame ?? 0) && isSameMethod(each, own));
        return { own, at, from: steps.findIndex(({ frame }) => frame === own?.frame), until: again < 0 ? steps.length : again };
    };
    /** A lambda in the code of a method is a call of its own, and belongs to that method until it is called again. */
    const isInCall = (time: number, { own, from, until }: ReturnType<typeof callAt>) =>
        isSameMethod(own, steps[time]) ? steps[time]?.frame === own?.frame : time >= from && time < until;

    return (step) => {
        const open = step === null ? [] : callsAt(step);
        const rounds = open.flatMap(roundsAt);
        /** The innermost one of each method, which can call itself. */
        const calls = open.filter((at, index) => !open.slice(index + 1).some((inner) => isSameMethod(steps[inner], steps[at]))).map(callAt);
        const closestOf = (times: number[]) => (step === null ? undefined : times.findLast((each) => each <= step)) ?? times[0];
        const timeOf = (line: number, all: number[]): Time => {
            /** The method of the line, which can be a lambda in the code of an open one. */
            const { first, last } = linesOf(steps[all[0] ?? -1]);
            const callsAround = calls.filter(({ own }) => isInside(first, linesOf(own)) && isInside(last, linesOf(own)));
            const roundsAround = rounds.filter(({ head, last }) => head <= line && line <= last);
            const inPass = all.filter((time) => callsAround.every((call) => isInCall(time, call)) && roundsAround.every((round) => isInRound(time, round)));
            return { closest: closestOf(all) ?? 0, inPass: closestOf(inPass) ?? null };
        };
        return new Map([...visits].map(([line, all]) => [line, timeOf(line, all)]));
    };
}
