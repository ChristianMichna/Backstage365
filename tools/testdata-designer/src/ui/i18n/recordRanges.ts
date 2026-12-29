/** How many ranges are named; what is left is three dots. */
const NAMED = 5;

/** Records by their numbers, in rising order: "1–4, 7". */
export function recordRanges(numbers: readonly number[]): string {
    const ranges: Array<{ from: number; to: number }> = [];
    for (const number of numbers) {
        const last = ranges.at(-1);
        if (last?.to === number - 1) last.to = number;
        else ranges.push({ from: number, to: number });
    }
    const named = ranges.slice(0, NAMED).map(({ from, to }) => (from === to ? String(from) : `${String(from)}–${String(to)}`));
    return [...named, ...(ranges.length > NAMED ? ["…"] : [])].join(", ");
}
