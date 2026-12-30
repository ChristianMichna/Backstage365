/** Goes through the recording of a run like a debugger, forwards and backwards. */
import { startsOf, visitsOf } from "./lineNotes";
import { compareTexts } from "./matching";
import { hasGap, hasWaited, type Recording, type Step } from "./recording";
import type { Source } from "./run";

export interface Breakpoint {
    file: string;
    line: number;
    /** The code of the file when the user has set it. A later build may have moved the line. */
    lines: string[];
}

const plain = (path: string) => path.replaceAll("\\", "/").toLowerCase();

/** The PDB keeps the path the way it was typed at the build, such as `c:\source` for what the disk calls `C:\Source`. */
const isSameFile = (one: string, other: string): boolean => plain(one) === plain(other);

/** Where the statement of a breakpoint stands in the code of a build. Null when it has gone. */
export function lineIn({ line, lines }: Breakpoint, source: Source): number | null {
    // What has run is still the code from before, and nobody knows whether the breakpoint is from there.
    if (source.isNewer) return line;
    const places = compareTexts(lines, source.lines).lines;
    const own = places[line - 1];
    if (own) return own;
    // The statement itself was changed: it is still between those around it.
    const before = places.findLastIndex((place, index) => index < line - 1 && place !== null);
    const place = (places[before] ?? 0) + line - 1 - before;
    const after = places.find((each, index) => index >= line && each !== null) ?? source.lines.length + 1;
    return place < after ? place : null;
}

/** By the line of a file, the breakpoints that stand there. Two from different builds can come to the same one. */
export function breakpointsIn(breakpoints: Breakpoint[], file: string, source: Source | undefined): Map<number, Breakpoint[]> {
    const found = new Map<number, Breakpoint[]>();
    for (const each of breakpoints) {
        if (!isSameFile(each.file, file)) continue;
        const line = source ? lineIn(each, source) : each.line;
        if (line !== null) found.set(line, [...(found.get(line) ?? []), each]);
    }
    return found;
}

/** Every time the run has come to one of the breakpoints. */
export const hitsOf = (recording: Recording, sources: Record<string, Source>, breakpoints: Breakpoint[]): number[] =>
    [...new Set(recording.steps.map(({ file }) => file))]
        .flatMap((file) => {
            const own = breakpointsIn(breakpoints, file, sources[file]);
            return own.size ? [...visitsOf(recording, file)].flatMap(([line, visits]) => (own.has(line) ? visits : [])) : [];
        })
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
    /** Whether the method of a step has waited between here and there. */
    const hasWaitedUntil = (to: number | undefined): boolean => {
        const [here, there] = [steps[from], to === undefined ? undefined : steps[to]];
        return here !== undefined && there !== undefined && hasWaited(recording, there, here);
    };
    switch (way) {
        case "any":
            return next;
        case "over": {
            // A method that has waited goes on there, whatever its caller has run in the meantime.
            const same = ahead.find((each) => frameOf(each) === own);
            if (hasWaitedUntil(same)) return same;
            // Such as from the constructor to `Execute`, nothing may be left around it.
            return ahead.find((each) => isAround(recording, frameOf(each), own)) ?? next;
        }
        case "into": {
            const inner = next === undefined ? own : frameOf(next);
            // One that only goes on there was called further up.
            return !hasWaitedUntil(next) && (callers.has(inner) ? callers.get(inner) === own : inner > own) ? next : undefined;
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
