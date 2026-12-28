/** Which time of a line belongs beside the code: a loop runs its lines many times, and those of different rounds do not fit together. */
import { codeOnly, loopsIn } from "./code";
import { visitsOf } from "./lineNotes";
import { hasGap, type Recording, type Step } from "./recording";
import { openCalls } from "./walk";

interface Loop {
    head: number;
    /** The last line that belongs to it. */
    last: number;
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

/**
 * The loops of a file, as the run shows them: it goes back to a line it has come from. Where such a loop ends is in the code, because a round that leaves it
 * goes on further down than those that go back. What goes back without a loop in the code ends with the last line of its rounds.
 */
function loopsOf({ steps }: Recording, file: string, code: string[]): Loop[] {
    const lasts = new Map<number, number>();
    /** By the frame, the lines it has run. */
    const lines = new Map<number, number[]>();
    for (const { file: of, frame, line } of steps) {
        if (of !== file) continue;
        const before = lines.get(frame) ?? [];
        const start = line < (before.at(-1) ?? 0) ? before.lastIndexOf(line) : -1;
        const round = start < 0 ? [] : before.slice(start);
        // Where a line above has run since, `start` was in an earlier round of a loop around it. Such as the last line of a `for (…)` over several lines.
        if (round.length && round.every((each) => each >= line)) lasts.set(line, Math.max(lasts.get(line) ?? 0, ...round));
        before.push(line);
        lines.set(frame, before);
    }
    const written = lasts.size ? loopsIn(codeOnly(code)) : [];
    // The innermost one begins last.
    const endOf = (head: number) => written.findLast(({ first, last }) => first <= head && head <= last)?.last ?? 0;
    return [...lasts].map(([head, last]) => ({ head, last: Math.max(last, endOf(head)) }));
}

const isAround = (line: number, { head, last }: Loop) => head <= line && line <= last;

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
            .filter((loop) => isAround(steps[at]?.line ?? 0, loop))
            .map((loop) => {
                const heads = (visits.get(loop.head) ?? []).filter((each) => steps[each]?.frame === steps[at]?.frame);
                return { ...loop, at, from: heads.findLast((each) => each <= at) ?? 0, until: heads.find((each) => each > at) ?? steps.length };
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
            const around = rounds.filter((round) => isAround(line, round));
            const inPass = all.filter(
                (time) => (call === undefined || steps[time]?.frame === steps[call]?.frame) && around.every((round) => isInRound(time, round)),
            );
            return { closest: closestOf(all) ?? 0, inPass: closestOf(inPass) ?? null };
        };
        return new Map([...visits].map(([line, all]) => [line, timeOf(line, all)]));
    };
}
