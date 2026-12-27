/**
 * The order of the buttons in a list of the bar. Measured on a real environment: only the sequence of the button counts, not
 * the one of its action, and an own button stands behind every other one with the same number. Among own ones with the same number the
 * sequence of the action decides, and where that is the same too, the order the environment returns them in. That one is only known
 * once they are stored, so new buttons need a number of their own. The app draws them as they come.
 */

/** Some of Microsoft's buttons stand behind ones with a greater number. They keep their place, right behind those. */
export function ordersOf(sequences: Array<number | null>): number[] {
    const orders: number[] = [];
    for (const sequence of sequences) {
        const last = orders.at(-1) ?? 0;
        orders.push(sequence !== null && sequence >= last ? sequence : Math.floor(last) + 0.5);
    }
    return orders;
}

/** Where Dataverse puts a button with this number among the others. */
export function placeFor(sequence: number, others: Array<number | null>): number {
    const next = ordersOf(others).findIndex((order) => order > sequence);
    return next < 0 ? others.length : next;
}

/** Puts elements among others that stand already, one after the other. One without a number goes to the end. */
export function sortedIn<T extends { sequence: number | null }>(others: T[], added: T[]): T[] {
    const all = [...others];
    for (const each of added)
        all.splice(
            placeFor(
                each.sequence ?? Infinity,
                all.map(({ sequence }) => sequence),
            ),
            0,
            each,
        );
    return all;
}

/**
 * Puts modern commands among the buttons of the ribbon. Each stands before the one with the same number, as was measured in the real app.
 * The app gets no hidden button, so it stands by its number among the others first, and only then among the hidden ones between those two.
 */
function withModern<T extends { sequence: number | null; modern?: unknown; isHidden?: true }>(ofRibbon: T[], modern: T[]): T[] {
    const all = [...ofRibbon];
    for (const each of modern) {
        const own = each.sequence ?? 0;
        const nextIn = (others: T[]) => {
            const orders = ordersOf(others.map(({ sequence }) => sequence));
            return others.find((other, index) => (orders[index] ?? 0) > own || (orders[index] === own && !other.modern));
        };
        const inApp = all.filter(({ isHidden }) => !isHidden);
        const next = nextIn(inApp);
        const previous = inApp[next ? inApp.indexOf(next) - 1 : inApp.length - 1];
        const place = (other: T | undefined) => (other ? all.indexOf(other) : all.length);
        const first = previous ? all.indexOf(previous) + 1 : 0;
        all.splice(Math.max(first, Math.min(place(next), place(nextIn(all)))), 0, each);
    }
    return all;
}

/** A list the way the app has it. Own buttons of the ribbon stand among all of Microsoft, and modern commands go by both. */
export const inOrder = <T extends { sequence: number | null; modern?: unknown; isHidden?: true }>(others: T[], added: T[]): T[] => {
    const isOfRibbon = ({ modern }: T) => !modern;
    return withModern(
        sortedIn(others.filter(isOfRibbon), added.filter(isOfRibbon)),
        [...others, ...added].filter((each) => !isOfRibbon(each)),
    );
};

/** The distance between own buttons, wherever there is room for it. */
const STEP = 10;

/**
 * Numbers for own buttons that stand next to each other, the best ones first: only the new one gets another number, or all do.
 * @param run The numbers they have now.
 * @param index The new one.
 * @param from The first number that is free.
 * @param to The first one behind it that is not, or Infinity.
 * @param published The numbers they have in the environment. A button that gets it back somewhere else would not count as changed, and its
 * neighbours would seem to have moved instead. So it is avoided, unless there is no room.
 * @returns None when there is not enough room.
 */
export function numbersFor(run: Array<number | null>, index: number, from: number, to: number, published: Array<number | undefined> = []): number[][] {
    const found: number[][] = [];
    const isBack = (number: number, each: number) => number === published[each] && (each === index || number !== run[each]);
    const known = run.flatMap((sequence, each) => (sequence === null && each !== index ? [] : [sequence ?? 0]));
    if (known.length === run.length) {
        const low = Math.max(from, (known[index - 1] ?? -1) + 1);
        const high = Math.min(to, known[index + 1] ?? to) - 1;
        const middle = high === Infinity ? low + STEP - 1 : Math.floor((low + high) / 2);
        const number = isBack(middle, index) && middle < high ? middle + 1 : middle;
        if (low <= high) found.push(known.map((sequence, each) => (each === index ? number : sequence)));
    }
    if (to - from >= run.length) {
        const step = Math.min(STEP, Math.floor((to - from) / (run.length + 1)));
        const shiftedBy = (shift: number) => run.map((_, each) => (step ? from + step * (each + 1) - shift : from + each));
        const costOf = (numbers: number[]) => numbers.reduce((cost, number, each) => cost + (isBack(number, each) ? (each === index ? run.length : 1) : 0), 0);
        const possible = Array.from({ length: step + 1 }, (_, shift) => shiftedBy(shift));
        found.push(possible.reduce((best, each) => (costOf(each) < costOf(best) ? each : best)));
    }
    return found.sort((a, b) => Number(isBack(a[index] ?? 0, index)) - Number(isBack(b[index] ?? 0, index)));
}
