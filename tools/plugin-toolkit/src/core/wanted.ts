/** What should come of a run in the words of the user, who has entered it. Only what stands there is checked. */
import { isSameText } from "./matching";
import type { Difference, Fact, Outcome } from "./outcome";
import { hasStandIn } from "./standIns";

export interface Wanted {
    /** A part of the message, empty for any error. Null when there must be none. */
    error: string | null;
    /** Outputs, and columns of the Target. An empty text stands for no value. */
    values: Array<{ name: string; text: string }>;
    /** How often a call such as "Create task" is made. */
    counts: Array<{ name: string; count: number }>;
}

const inOneLine = (text: string): string => text.trim().replace(/\s+/g, " ");
const isNamed = (one: string, other: string): boolean => inOneLine(one).toLowerCase() === inOneLine(other).toLowerCase();

/** Somebody who enters names for dates and new records means those, and otherwise what really stands there. */
const seenBy = (entered: string, { text, exact }: Pick<Fact, "text" | "exact">): string => (hasStandIn(entered) ? text : (exact ?? text)) ?? "";

/** What is left of a value without the way it is written: quotes, zeros at the end of a number, or the time zone, which is always UTC. */
function bare(text: string, isText: boolean): string {
    const plain = inOneLine(text).replace(/^"(.*)"$/, "$1");
    if (isText) return plain;
    const value = plain.toLowerCase().replace(/ utc$/, "");
    if (value === "null") return "";
    return /^-?\d+\.\d+$/.test(value) ? value.replace(/\.?0+$/, "") : value;
}

export function differencesFrom({ error, values, counts }: Wanted, outcome: Outcome): Difference[] {
    const wantedError: Fact | null = error === null ? null : { name: "", type: null, text: error };
    if (outcome.error !== null) {
        const text = seenBy(error ?? "", { text: outcome.error, exact: outcome.exactError });
        const isWanted = error !== null && inOneLine(text).toLowerCase().includes(inOneLine(error).toLowerCase());
        return isWanted ? [] : [{ kind: "error", expected: wantedError, got: { name: "", type: null, text } }];
    }
    // Without the error that was expected, the rest does not matter.
    if (wantedError) return [{ kind: "error", expected: wantedError, got: null }];
    const others = values.flatMap(({ name, text }): Difference[] => {
        const fact = outcome.values.find((each) => isNamed(each.name, name));
        const got = fact ? seenBy(text, fact) : "";
        const isText = fact?.type === "string";
        if (isSameText(bare(got, isText), bare(text, isText))) return [];
        return [{ kind: "value", expected: { name, type: null, text }, got: fact ? { ...fact, text: got } : null }];
    });
    const otherCounts = counts.flatMap(({ name, count }): Difference[] => {
        const made = outcome.calls.filter((call) => isNamed(call.name, name)).length;
        const fact = (number: number): Fact => ({ name, type: null, text: String(number) });
        return made === count ? [] : [{ kind: "count", expected: fact(count), got: fact(made) }];
    });
    return [...others, ...otherCounts];
}
