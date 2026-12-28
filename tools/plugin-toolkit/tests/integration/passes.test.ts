import { describe, expect, test } from "vitest";
import { passesOf } from "../../src/core/passes";
import { readRecording, type RawRecording } from "../../src/core/recording";

type Event = RawRecording["events"][number];

/** The time beside each line, counted from 0 in the order the lines ran, and null where a line has not run in the pass in view. */
function beside(events: Event[], step: number, code: string[] = Array<string>(42).fill("Do();")): Record<number, number | null> {
    const recording = readRecording({
        durationMs: 9,
        outputs: [],
        target: [],
        error: null,
        methods: [
            { name: "Plugin.Execute", file: "Plugin.cs", lines: [10, 30] },
            { name: "Plugin.Add", file: "Plugin.cs", lines: [40, 42] },
        ],
        events,
    });
    return Object.fromEntries([...passesOf(recording, "Plugin.cs", code)(step)].map(([line, { inPass }]) => [line, inPass]));
}

/** The code of the file from line 11 on. */
const codeFrom11 = (...own: string[]) => [...Array<string>(10).fill("Do();"), ...own, ...Array<string>(32 - own.length).fill("Do();")];

/** The lines `Execute` has run. */
const lines = (...all: number[]): Event[] => [["e", 1, 0, 0], ...all.map((line): Event => ["l", 1, line, 0])];

test("beside a loop stands what its lines do in the round in view, before and after the line in view", () => {
    // A loop from 11 to 14. Its first round goes on at 12, the second at 13.
    const loop = lines(10, 11, 12, 14, 11, 13, 14, 11, 15);
    expect(beside(loop, 0)).toEqual({ 10: 0, 11: 1, 12: 2, 13: 5, 14: 3, 15: 8 });
    expect(beside(loop, 2)).toEqual({ 10: 0, 11: 1, 12: 2, 13: null, 14: 3, 15: 8 });
    expect(beside(loop, 4)).toEqual({ 10: 0, 11: 4, 12: null, 13: 5, 14: 6, 15: 8 });
    // The last look at the head begins no round.
    expect(beside(loop, 7)).toEqual({ 10: 0, 11: 7, 12: null, 13: null, 14: null, 15: 8 });
    // Behind the loop the last time of each line is what is left.
    expect(beside(loop, 8)).toEqual({ 10: 0, 11: 7, 12: 2, 13: 5, 14: 6, 15: 8 });
});

test("a round of an outer loop has its own rounds of the inner one", () => {
    const code = codeFrom11("foreach (var row in rows)", "    foreach (var name in row.Names)", "        Do(name);", "Done();", "Do();");
    const loops = lines(11, 12, 13, 12, 13, 12, 11, 12, 13, 12, 11, 15);
    expect(beside(loops, 6, code)).toEqual({ 11: 6, 12: 7, 13: 8, 15: 11 });
    expect(beside(loops, 3, code)).toEqual({ 11: 0, 12: 3, 13: 4, 15: 11 });
    expect(beside(loops, 5, code)).toEqual({ 11: 0, 12: 5, 13: null, 15: 11 });
});

test("an inner loop that begins on the first line of the outer one does not end its round", () => {
    const code = codeFrom11("do", "{", "    do", "        Take();", "    while (HasMore());", "    Save();", "}", "while (Next());");
    const loops = lines(14, 15, 14, 15, 16, 18, 14, 15, 16, 18, 20);
    expect(beside(loops, 0, code)).toEqual({ 14: 0, 15: 1, 16: 4, 18: 5, 20: 10 });
    expect(beside(loops, 6, code)).toEqual({ 14: 6, 15: 7, 16: 8, 18: 9, 20: 10 });
});

test("a head over several lines is one loop", () => {
    // The head from 11 to 13, the body from 14 to 15.
    const loop = lines(11, 12, 14, 15, 13, 12, 14, 15, 13, 12, 16);
    expect(beside(loop, 6)).toEqual({ 11: 0, 12: 5, 13: 8, 14: 6, 15: 7, 16: 10 });
    expect(beside(loop, 4)).toEqual({ 11: 0, 12: 1, 13: 4, 14: 2, 15: 3, 16: 10 });
});

describe("a round that leaves its loop", () => {
    test("does not show what the guard has done in the round before", () => {
        const code = codeFrom11(
            "foreach (var name in new[] { a, b, null })",
            "{",
            "    if (IsKnown(name))",
            "    {",
            '        trace.Trace("skip }");',
            "        continue;",
            "    }",
            "    sum += name.Length;",
            "}",
        );
        // Both known names go on at 13, the third one fails at 18.
        const crashed = lines(11, 12, 13, 15, 16, 11, 12, 13, 15, 16, 11, 12, 13, 18);
        expect(beside(crashed, 13, code)).toEqual({ 11: 10, 12: 11, 13: 12, 15: null, 16: null, 18: 13 });
        expect(beside(crashed, 2, code)).toEqual({ 11: 0, 12: 1, 13: 2, 15: 3, 16: 4, 18: null });
    });

    test("ends a loop without brackets with its statement", () => {
        const code = codeFrom11(
            "foreach (var row in rows)",
            "    if (IsOther(row))",
            "        Skip();",
            "    else",
            "    {",
            "        found = row;",
            "        break;",
            "    }",
        );
        const found = lines(11, 12, 13, 11, 12, 16, 17, 19);
        expect(beside(found, 1, code)).toEqual({ 11: 0, 12: 1, 13: 2, 16: null, 17: null, 19: 7 });
        expect(beside(found, 5, code)).toEqual({ 11: 3, 12: 4, 13: null, 16: 5, 17: 6, 19: 7 });
    });

    test.each([
        ["an endless loop", ["while (true)", "{", "    if (IsOther())", "        continue;", "    Take();", "}", "Do();"]],
        ["a loop with its condition at the end", ["do", "{", "    if (IsOther())", "        continue;", "    Take();", "}", "while (Next());"]],
    ])("knows the end of %s, whose head does not run", (_, code) => {
        const left = lines(13, 14, 13, 14, 13, 15, 20);
        expect(beside(left, 0, codeFrom11(...code))).toEqual({ 13: 0, 14: 1, 15: null, 20: 6 });
        expect(beside(left, 5, codeFrom11(...code))).toEqual({ 13: 4, 14: null, 15: 5, 20: 6 });
    });
});

test.each(["while (true)", "for (; ; page++)"])("sees two rounds of a loop whose head runs only between them: %s", (head) => {
    const code = [
        ...Array<string>(10).fill("Do();"),
        head,
        "{",
        "    if (page == 1)",
        "        First();",
        "    if (page == last)",
        "        break;",
        "    Next();",
        "}",
    ];
    const pages = lines(13, 14, 15, 17, 11, 13, 15, 16, 19);
    expect(beside(pages, 6, code)).toEqual({ 11: 4, 13: 5, 14: null, 15: 6, 16: 7, 17: null, 19: 8 });
    expect(beside(pages, 1, code)).toEqual({ 11: null, 13: 0, 14: 1, 15: 2, 16: null, 17: 3, 19: 8 });
});

test("a filter that runs before the finally above it is no loop", () => {
    // Two rounds from 11 to 16, with the finally block at 13 and the filter at 14.
    const retried = lines(11, 12, 14, 13, 15, 16, 11, 12, 14, 13, 15, 16, 11, 17);
    expect(beside(retried, 9)).toEqual({ 11: 6, 12: 7, 13: 9, 14: 8, 15: 10, 16: 11, 17: 13 });
    expect(beside(retried, 2)).toEqual({ 11: 0, 12: 1, 13: 3, 14: 2, 15: 4, 16: 5, 17: 13 });
});

test("a method shows the call in view, and the loop around it the round it was called in", () => {
    const calls: Event[] = [
        ["e", 1, 0, 0],
        ["l", 1, 11, 0], // 0
        ["l", 1, 12, 0],
        ["e", 2, 1, 1],
        ["l", 2, 40, 0], // 2
        ["l", 2, 41, 0],
        ["l", 1, 13, 0], // 4
        ["l", 1, 11, 0],
        ["l", 1, 12, 0], // 6
        ["e", 3, 1, 1],
        ["l", 3, 40, 0], // 7
        ["l", 3, 42, 0],
        ["l", 1, 11, 0], // 9
    ];
    expect(beside(calls, 7)).toEqual({ 11: 5, 12: 6, 13: null, 40: 7, 41: null, 42: 8 });
    expect(beside(calls, 3)).toEqual({ 11: 0, 12: 1, 13: 4, 40: 2, 41: 3, 42: null });
});

test("fields that stand below the constructor are no loop", () => {
    expect(beside(lines(28, 29, 10, 11), 3)).toEqual({ 10: 2, 11: 3, 28: 0, 29: 1 });
});

test("does not take a round before a gap for the one behind it", () => {
    const cut = [...lines(11, 12, 13, 11, 12), ["skip", 900], ["l", 1, 13, 0], ["l", 1, 11, 0], ["l", 1, 15, 0]] as Event[];
    expect(beside(cut, 5)).toEqual({ 11: null, 12: null, 13: 5, 15: 7 });
});

describe("a method that goes on as another frame", () => {
    /** Every list of lines is a frame of `Execute`. */
    const frames = (...all: number[][]): Event[] =>
        all.flatMap((lines, index) => [["e", index + 1, 0, 0], ...lines.map((line): Event => ["l", index + 1, line, 0])] as Event[]);
    const codeWith = (line: number, text: string) => Array.from({ length: 42 }, (_, index) => (index === line - 1 ? text : "Do();"));

    test("shows what ran before and after an await", () => {
        const twice = frames([10, 11, 12], [13, 14]);
        const code = codeWith(12, "await Pause();");
        expect(beside(twice, 3, code)).toEqual({ 10: 0, 11: 1, 12: 2, 13: 3, 14: 4 });
        expect(beside(twice, 1, code)).toEqual({ 10: 0, 11: 1, 12: 2, 13: 3, 14: 4 });
        // Without its code nobody knows whether it has an `await`.
        expect(beside(twice, 3, [])).toEqual({ 10: 0, 11: 1, 12: 2, 13: 3, 14: 4 });
        expect(beside(twice, 3)).toEqual({ 10: null, 11: null, 12: null, 13: 3, 14: 4 });
    });

    test.each(["await Pause();", "yield return 1;"])("shows the closest time when each round of its loop is another one: %s", (text) => {
        // A loop from 11 to 14 that pauses at 13.
        const words = frames([10, 11, 12, 13], [14, 11, 12, 13], [14, 11, 15]);
        const code = codeWith(13, text);
        expect(beside(words, 4, code)).toEqual({ 10: 0, 11: 1, 12: 2, 13: 3, 14: 4, 15: 10 });
        expect(beside(words, 6, code)).toEqual({ 10: 0, 11: 5, 12: 6, 13: 3, 14: 4, 15: 10 });
        expect(beside(words, 9, code)).toEqual({ 10: 0, 11: 9, 12: 6, 13: 7, 14: 8, 15: 10 });
    });

    test("shows no later round as the one in view when only some rounds pause", () => {
        // A loop from 11. The first and the third round go on at 13 without a pause, the others pause at 14.
        const rows = frames([11, 12, 13, 11, 12, 14], [11, 12, 13, 11, 12, 14], [11, 15]);
        expect(beside(rows, 4, codeWith(14, "yield return row;"))).toEqual({ 11: 3, 12: 4, 13: 2, 14: 5, 15: 13 });
    });
});
