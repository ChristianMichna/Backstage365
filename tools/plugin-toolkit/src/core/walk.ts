/** Goes through the recording of a run like a debugger, forwards and backwards. */
import { startsOf, visitsOf } from "./lineNotes";
import { hasGap, type Recording, type Step } from "./recording";

export interface Breakpoint {
    file: string;
    line: number;
}

const plain = (path: string) => path.replaceAll("\\", "/").toLowerCase();

/** The PDB keeps the path the way it was typed at the build, such as `c:\source` for what the disk calls `C:\Source`. */
export const isSame = (one: Breakpoint, other: Breakpoint): boolean => plain(one.file) === plain(other.file) && one.line === other.line;

/** Every time the run has come to one of the breakpoints. */
export const hitsOf = (recording: Recording, breakpoints: Breakpoint[]): number[] =>
    [...new Set(recording.steps.map(({ file }) => file))]
        .flatMap((file) => [...visitsOf(recording, file)].flatMap(([line, visits]) => (breakpoints.some((each) => isSame(each, { file, line })) ? visits : [])))
        .sort((one, other) => one - other);

/** The steps where a line begins that does something. @param isIdle Whether a step does nothing, like a lone bracket. */
export const placesOf = (recording: Recording, isIdle: (step: Step) => boolean): number[] =>
    startsOf(recording).filter((number) => {
        const step = recording.steps[number];
        return step && !isIdle(step);
    });

/** Whether a call is another one or has led to it. Where the recording does not say who has called it, an earlier call counts as one that has. */
function isAround({ callers }: Recording, outer: number, inner: number): boolean {
    let frame = inner;
    for (let caller = callers.get(frame); caller !== undefined; caller = callers.get(frame)) {
        if (frame === outer) return true;
        frame = caller;
    }
    return outer <= frame;
}

/** To the next line anywhere, in the same method, in the one it calls, or in the one that has called it. */
export type Way = "any" | "over" | "into" | "out";

/** Where a way leads from a step. Undefined when nothing is there. @param places See `placesOf`. */
export function walk(recording: Recording, places: number[], from: number, way: Way, by: 1 | -1 = 1): number | undefined {
    const { steps, callers } = recording;
    const frameOf = (number: number) => steps[number]?.frame ?? 0;
    const own = frameOf(from);
    const ahead = by === 1 ? places.filter((each) => each > from) : places.filter((each) => each < from).toReversed();
    const [next] = ahead;
    switch (way) {
        case "any":
            return next;
        case "over":
            return (
                ahead.find((each) => isAround(recording, frameOf(each), own)) ??
                // Such as from the constructor to `Execute`: no line of the build has called them.
                ahead.find((each) => !callers.get(frameOf(each)))
            );
        case "into": {
            const inner = next === undefined ? own : frameOf(next);
            return (callers.size ? callers.get(inner) === own : inner > own) ? next : undefined;
        }
        case "out":
            return ahead.find((each) => frameOf(each) !== own && isAround(recording, frameOf(each), own));
    }
}

/** The calls of methods that are open at a step, the innermost last, each with the step it is in. Only as far as the recording knows them for certain. */
export function openCalls(recording: Recording, number: number): number[] {
    const { steps, callers } = recording;
    const inner = steps[number];
    if (!inner) return [];
    const caller = steps.findLastIndex(({ frame }, index) => index < number && frame === callers.get(inner.frame));
    const outer = steps[caller];
    return outer && !hasGap(recording, outer, inner) ? [...openCalls(recording, caller), number] : [number];
}
