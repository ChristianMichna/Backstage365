/** Which time of a line belongs beside the code: a loop runs its lines many times, and those of different rounds do not fit together. */
import { visitsOf } from "./lineNotes";
import { hasGap, type Recording, type Step } from "./recording";
import { openCalls } from "./walk";

interface Loop {
    head: number;
    /** The last line that has run in one of its rounds. */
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

/** The loops of a file, as the run shows them: it goes back to a line it has come from. */
function loopsOf({ steps }: Recording, file: string): Loop[] {
    const lasts = new Map<number, number>();
    /** By the frame, the lines it has run. */
    const lines = new Map<number, number[]>();
    for (const { file: of, frame, line } of steps) {
        if (of !== file) continue;
        const before = lines.get(frame) ?? [];
        const start = line < (before.at(-1) ?? 0) ? before.lastIndexOf(line) : -1;
        if (start >= 0)
            lasts.set(
                line,
                before.slice(start).reduce((last, each) => Math.max(last, each), lasts.get(line) ?? 0),
            );
        before.push(line);
        lines.set(frame, before);
    }
    return [...lasts].map(([head, last]) => ({ head, last }));
}

const isAround = (line: number, { head, last }: Loop) => head <= line && line <= last;

const isSameMethod = (one: Step | undefined, other: Step | undefined) =>
    one?.method === other?.method && one?.first === other?.first && one?.length === other?.length;

/** Whether a method can go on as another frame. Without its code nobody knows. */
const canPause = (code: string[], { first, length }: Step) =>
    !code.length || code.slice(first - 1, first + length).some((line) => /\b(?:await|yield)\b/.test(line));

/** @param code Its file as `codeOnly` leaves it, empty when it is not the one that has run. @returns When each line was run, for the step in view. */
export function passesOf(recording: Recording, file: string, code: string[]): (step: number | null) => Map<number, Time> {
    const { steps } = recording;
    const visits = visitsOf(recording, file);
    const loops = loopsOf(recording, file);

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
    /** The frame that runs the method of a line. Undefined when none does, or when the method may have run other lines in the frames before. */
    const frameOf = (open: number[], visit: number | undefined) => {
        const call = steps[open.findLast((at) => isSameMethod(steps[at], steps[visit ?? -1])) ?? -1];
        return call && !canPause(code, call) ? call.frame : undefined;
    };

    return (step) => {
        const open = step === null ? [] : openCalls(recording, step).filter((at) => steps[at]?.file === file);
        const rounds = open.flatMap(roundsAt);
        const closestOf = (times: number[]) => (step === null ? undefined : times.findLast((each) => each <= step)) ?? times[0];
        const timeOf = (line: number, all: number[]): Time => {
            const frame = frameOf(open, all[0]);
            const around = rounds.filter((round) => isAround(line, round));
            const inPass = all.filter((time) => (frame === undefined || steps[time]?.frame === frame) && around.every((round) => isInRound(time, round)));
            return { closest: closestOf(all) ?? 0, inPass: closestOf(inPass) ?? null };
        };
        return new Map([...visits].map(([line, all]) => [line, timeOf(line, all)]));
    };
}
