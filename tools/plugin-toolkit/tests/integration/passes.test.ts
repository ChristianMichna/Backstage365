import { describe, expect, test } from "vitest";
import { passesOf } from "../../src/core/passes";
import { readRecording, type RawRecording } from "../../src/core/recording";

type Event = RawRecording["events"][number];

/** The time beside each line, counted from 0 in the order the lines ran, and null where a line has not run in the pass in view. */
function beside(events: Event[], step: number, code: string[] = Array<string>(42).fill("Do();"), lambda = [20]): Record<number, number | null> {
    const recording = readRecording({
        durationMs: 9,
        outputs: [],
        target: [],
        error: null,
        methods: [
            { name: "Plugin.Execute", file: "Plugin.cs", lines: [10, 30] },
            { name: "Plugin.Add", file: "Plugin.cs", lines: [40, 42] },
            { name: "Plugin.Execute", file: "Plugin.cs", lines: lambda },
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
    const code = codeFrom11("while (HasMore())", "{   Take();", "    Skip();", "}", "Do();");
    // A loop from 11 to 14. Its first round goes on at 12, the second at 13.
    const loop = lines(10, 11, 12, 14, 11, 13, 14, 11, 15);
    expect(beside(loop, 0, code)).toEqual({ 10: 0, 11: 1, 12: 2, 13: 5, 14: 3, 15: 8 });
    expect(beside(loop, 2, code)).toEqual({ 10: 0, 11: 1, 12: 2, 13: null, 14: 3, 15: 8 });
    expect(beside(loop, 4, code)).toEqual({ 10: 0, 11: 4, 12: null, 13: 5, 14: 6, 15: 8 });
    // The last look at the head begins no round.
    expect(beside(loop, 7, code)).toEqual({ 10: 0, 11: 7, 12: null, 13: null, 14: null, 15: 8 });
    // Behind the loop the last time of each line is what is left.
    expect(beside(loop, 8, code)).toEqual({ 10: 0, 11: 7, 12: 2, 13: 5, 14: 6, 15: 8 });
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
    const code = codeFrom11("for (var i = 0;", "    i < 3;", "    i++)", "{   Take();", "    Skip(); }", "Do();");
    // The head from 11 to 13, the body from 14 to 15.
    const loop = lines(11, 12, 14, 15, 13, 12, 14, 15, 13, 12, 16);
    expect(beside(loop, 6, code)).toEqual({ 11: 0, 12: 5, 13: 8, 14: 6, 15: 7, 16: 10 });
    expect(beside(loop, 4, code)).toEqual({ 11: 0, 12: 1, 13: 4, 14: 2, 15: 3, 16: 10 });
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
        [
            "a loop that is all there is in another one",
            ["foreach (var row in rows) do", "{", "    if (IsOther())", "        continue;", "    Take();", "}", "while (Next());"],
        ],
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

test("a goto that goes back begins a round", () => {
    const code = codeFrom11("again:", "Take();", "if (IsOther())", "    Skip();", "if (HasFailed())", "    goto again;", "Do();");
    const tried = lines(12, 13, 14, 15, 16, 12, 13, 15, 17);
    expect(beside(tried, 6, code)).toEqual({ 12: 5, 13: 6, 14: null, 15: 7, 16: null, 17: 8 });
    expect(beside(tried, 1, code)).toEqual({ 12: 0, 13: 1, 14: 2, 15: 3, 16: 4, 17: 8 });
});

describe("a lambda in a loop", () => {
    /** Two rounds, each with the lines of `Execute` and two calls of the lambda. */
    const rounds = (before: number[], lambda: number[], after: number[]): Event[] => [
        ["e", 1, 0, 0],
        ...[0, 1].flatMap((round): Event[] => [
            ...before.map((line): Event => ["l", 1, line, 0]),
            ...[2, 3].flatMap((call): Event[] => [["e", round * 2 + call, 2, 1], ...lambda.map((line): Event => ["l", round * 2 + call, line, 0])]),
            ...after.map((line): Event => ["l", 1, line, 0]),
        ]),
    ];

    test("shows the round it was called in, and its own call", () => {
        const code = codeFrom11(
            "foreach (var limit in limits)",
            "{",
            "    found += all.Count(amount =>",
            "    {",
            "        var isBig = amount > limit;",
            "        return isBig;",
            "    });",
            "    Done();",
            "}",
        );
        const calls = rounds([11, 12, 13], [15, 16], [18]);
        // The second call in the first round, and the first one in the second round.
        expect(beside(calls, 5, code, [15, 16])).toEqual({ 11: 0, 12: 1, 13: 2, 15: 5, 16: 6, 18: 7 });
        expect(beside(calls, 11, code, [15, 16])).toEqual({ 11: 8, 12: 9, 13: 10, 15: 11, 16: 12, 18: 15 });
    });

    test("shows the whole statement beside a lambda on one line", () => {
        const code = codeFrom11("foreach (var limit in limits)", "{", "    found += all.Count(amount => amount > limit);", "    Done();", "}");
        const calls = rounds([11, 13], [13], [14]);
        expect(beside(calls, 3, code, [13])).toEqual({ 11: 0, 13: 1, 14: 4 });
        expect(beside(calls, 8, code, [13])).toEqual({ 11: 5, 13: 6, 14: 9 });
        expect(beside(calls, 4, code, [13])).toEqual({ 11: 0, 13: 1, 14: 4 });
    });

    test("shows nothing of the call before it in a method that is called again", () => {
        const code = codeFrom11("Do();", "found = all.Count(amount =>", "{", "    return amount > limit;", "});");
        const call = (frame: number): Event[] => [
            ["e", frame, 0, 0],
            ["l", frame, 11, 0],
            ["l", frame, 12, 0],
            ["e", frame + 1, 2, frame],
            ["l", frame + 1, 14, 0],
        ];
        expect(beside([...call(1), ...call(3)], 3, code, [14])).toEqual({ 11: 3, 12: 4, 14: 5 });
        expect(beside([...call(1), ...call(3)], 1, code, [14])).toEqual({ 11: 0, 12: 1, 14: 2 });
    });

    describe("whose method calls itself", () => {
        /** Every list is a frame of `Execute` or, when it has only line 14, of the lambda, with its caller. */
        const frames = (...all: [frame: number, caller: number, line: number][]): Event[] =>
            all.flatMap(([frame, caller, line], index) => [
                ...(all.findIndex(([each]) => each === frame) === index ? [["e", frame, line === 14 ? 2 : 0, caller] as Event] : []),
                ["l", frame, line, 0] as Event,
            ]);

        test("belongs to the call that has made it", () => {
            const code = codeFrom11("var own = id * 10;", "return own + Children(id)", "", "    .Sum(child => Total(child));");
            // Two children, one after the other.
            const tree = frames([1, 0, 11], [1, 0, 12], [2, 1, 14], [3, 2, 11], [3, 2, 12], [4, 1, 14], [5, 4, 11], [5, 4, 12]);
            expect(beside(tree, 5, code, [14])).toEqual({ 11: 0, 12: 1, 14: 5 });
            expect(beside(tree, 1, code, [14])).toEqual({ 11: 0, 12: 1, 14: 2 });
            // A call without children has not run the lambda.
            expect(beside(tree, 4, code, [14])).toEqual({ 11: 3, 12: 4, 14: null });
        });

        test("shows what it does before and after the call inside", () => {
            const code = codeFrom11("Total(id);", "Do();", "Children(id)", "    .Sum(child => 1);", "Do();");
            const inner = frames([1, 0, 11], [2, 1, 11], [2, 1, 13], [3, 2, 14], [2, 1, 15], [1, 0, 13], [4, 1, 14], [1, 0, 15]);
            expect(beside(inner, 0, code, [14])).toEqual({ 11: 0, 13: 5, 14: 6, 15: 7 });
            expect(beside(inner, 5, code, [14])).toEqual({ 11: 0, 13: 5, 14: 6, 15: 7 });
            expect(beside(inner, 1, code, [14])).toEqual({ 11: 1, 13: 2, 14: 3, 15: 4 });
        });

        test("shows the closest time when the helper has not noted who has called", () => {
            const code = codeFrom11("Total(id);", "Do();", "Children(id)", "    .Sum(child => 1);", "Do();");
            const untold = (events: Event[]) => events.map((event): Event => (event[0] === "e" ? ["e", event[1], event[2]] : event));
            const inner = untold(frames([1, 0, 11], [2, 1, 11], [2, 1, 13], [3, 2, 14], [2, 1, 15], [1, 0, 13], [4, 1, 14], [1, 0, 15]));
            expect(beside(inner, 0, code, [14])).toMatchObject({ 11: 0, 13: 5, 14: 3, 15: 7 });
            expect(beside(inner, 5, code, [14])).toMatchObject({ 11: 0, 13: 5, 14: 3, 15: 7 });
            // The call in view is one inside the lambda, and does not run it.
            const last = untold(frames([1, 0, 13], [2, 1, 14], [3, 2, 11], [3, 2, 13], [4, 1, 14], [1, 0, 15]));
            expect(beside(last, 2, code, [14])).toMatchObject({ 11: 2, 13: 3, 14: 1 });
        });
    });

    test.each([
        ["an expression", [40], "List<string> Save(string[] names) =>", "    names.Select(name =>"],
        ["its last statement", [39, 40], "var prefix = Prefix();", "return names.Select(name =>"],
    ])("belongs to the method whose code is %s", (_, own, before, begin) => {
        const code = [...Array<string>(38).fill("Do();"), before, begin, "{", "    return name;", "}).ToList();"];
        const recording = readRecording({
            durationMs: 9,
            outputs: [],
            target: [],
            error: null,
            methods: [
                { name: "Plugin.Save", file: "Plugin.cs", lines: own },
                { name: "Plugin.Save", file: "Plugin.cs", lines: [42] },
            ],
            // The second call has no names.
            events: [
                ["e", 1, 0, 0],
                ["l", 1, 40, 0],
                ["e", 2, 1, 1],
                ["l", 2, 42, 0],
                ["e", 3, 0, 0],
                ["l", 3, 40, 0],
            ],
        });
        const times = passesOf(recording, "Plugin.cs", code);
        expect(times(2).get(42)).toEqual({ closest: 1, inPass: null });
        expect(times(0).get(42)).toEqual({ closest: 1, inPass: 1 });
    });

    test("shows the closest time when nobody has noted who called a method that ends with a call of itself", () => {
        const code = [...Array<string>(39).fill("Do();"), "int Total(int id) =>", "    Next(id) + Children(id).Sum(child => {", "    return 1; });"];
        const recording = readRecording({
            durationMs: 9,
            outputs: [],
            target: [],
            error: null,
            methods: [
                { name: "Plugin.Total", file: "Plugin.cs", lines: [40] },
                { name: "Plugin.Total", file: "Plugin.cs", lines: [42] },
            ],
            // The inner call and its lambda, then the lambda of the outer one.
            events: [
                ["e", 1, 0],
                ["l", 1, 40, 0],
                ["e", 2, 0],
                ["l", 2, 40, 0],
                ["e", 3, 1],
                ["l", 3, 42, 0],
                ["e", 4, 1],
                ["l", 4, 42, 0],
            ],
        });
        expect(passesOf(recording, "Plugin.cs", code)(0).get(42)).toEqual({ closest: 2, inPass: 2 });
    });

    test.each([
        [
            "a do loop",
            [
                "do",
                "{",
                "    page++;",
                "    names = names.Concat(rows.Select(row =>",
                "    {",
                "        return row + page;",
                "    }));",
                "}",
                "while (page < 2);",
            ],
        ],
        [
            "a loop left by break",
            [
                "while (true)",
                "{",
                "    page++;",
                "    names = names.Concat(rows.Select(row =>",
                "    {",
                "        return row + page;",
                "    }));",
                "    if (page == 2)",
                "        break; }",
            ],
        ],
    ])("does not count for the last round of %s when it runs behind it", (_, loop) => {
        const code = codeFrom11(...loop, "return names.ToList();");
        const paging: Event[] = [...lines(13, 14, 19, 13, 14, 19, 20), ["e", 2, 2, 1], ["l", 2, 16, 0], ["e", 3, 2, 1], ["l", 3, 16, 0]];
        expect(beside(paging, 1, code, [16])).toEqual({ 13: 0, 14: 1, 16: null, 19: 2, 20: 6 });
        expect(beside(paging, 4, code, [16])).toEqual({ 13: 3, 14: 4, 16: null, 19: 5, 20: 6 });
        expect(beside(paging, 6, code, [16])).toEqual({ 13: 3, 14: 4, 16: 7, 19: 5, 20: 6 });
    });

    test("shows the closest time of one that runs after its method", () => {
        const code = codeFrom11("var wanted = limit;", "return all.Where(amount =>", "{", "    return amount > wanted;", "});");
        // The method twice, and then what each of them has returned, both called by somebody else.
        const later: Event[] = [
            ...[1, 2].flatMap((frame): Event[] => [
                ["e", frame, 0, 9],
                ["l", frame, 11, 0],
                ["l", frame, 12, 0],
            ]),
            ...[3, 4].flatMap((frame): Event[] => [
                ["e", frame, 2, 9],
                ["l", frame, 14, 0],
            ]),
        ];
        expect(beside(later, 0, code, [14])).toEqual({ 11: 0, 12: 1, 14: 4 });
        expect(beside(later, 2, code, [14])).toEqual({ 11: 2, 12: 3, 14: 4 });
    });

    test("shows the closest time of the method around it when that one can pause", () => {
        const code = codeFrom11("foreach (var limit in limits)", "{", "    found += all.Count(amount => amount > limit);", "    await Done();", "}");
        expect(beside(rounds([11, 13], [13], [14]), 2, code, [13])).toEqual({ 11: 0, 13: 1, 14: 4 });
    });
});

test("a goto that goes back to a case begins a round", () => {
    const code = codeFrom11(
        "switch (state)",
        "{",
        "    case 1:",
        "        if (IsNew())",
        "            Take();",
        "        break;",
        "    case 2:",
        "        Skip();",
        "        goto case 1;",
        "}",
    );
    const moved = lines(14, 15, 18, 19, 14, 16);
    expect(beside(moved, 4, code)).toEqual({ 14: 4, 15: null, 16: 5, 18: null, 19: null });
});

test("an endless loop goes back to its head or, after a continue, to its first statement", () => {
    const code = codeFrom11(
        "while (true)",
        "{",
        "    var name = names.Dequeue();",
        '    if (name == "")',
        "    {",
        "        skipped++;",
        "        continue;",
        "    }",
        "    saved++;",
        "}",
    );
    // As a Release build runs it. The second round skips.
    const names = lines(13, 14, 19, 11, 13, 14, 16, 13, 14, 19, 11, 13);
    expect(beside(names, 7, code)).toEqual({ 11: null, 13: 7, 14: 8, 16: null, 19: 9 });
    expect(beside(names, 4, code)).toEqual({ 11: 3, 13: 4, 14: 5, 16: 6, 19: null });
});

test("the head of an endless loop inside a do belongs to the round of the do", () => {
    const code = codeFrom11(
        "do",
        "{",
        "    while (true)",
        "    {",
        "        Take();",
        "        if (IsDone())",
        "            break;",
        "    }",
        "}",
        "while (Next());",
    );
    // As a Release build runs it. Only the first round of the outer loop has two of the inner one.
    const nested = lines(15, 16, 13, 15, 16, 17, 20, 15, 16, 17, 20);
    expect(beside(nested, 10, code)).toEqual({ 13: null, 15: 7, 16: 8, 17: 9, 20: 10 });
    expect(beside(nested, 3, code)).toEqual({ 13: 2, 15: 3, 16: 4, 17: 5, 20: 6 });
});

test("a filter that runs before the finally above it is no loop", () => {
    const code = codeFrom11(
        "while (IsOpen())",
        "    try { Take(); }",
        "    finally { Close(); }",
        "    catch (Exception) when (IsKnown())",
        "    { Skip();",
        "        Wait(); }",
        "Do();",
    );
    // Two rounds from 11 to 16, with the finally block at 13 and the filter at 14.
    const retried = lines(11, 12, 14, 13, 15, 16, 11, 12, 14, 13, 15, 16, 11, 17);
    expect(beside(retried, 9, code)).toEqual({ 11: 6, 12: 7, 13: 9, 14: 8, 15: 10, 16: 11, 17: 13 });
    expect(beside(retried, 2, code)).toEqual({ 11: 0, 12: 1, 13: 3, 14: 2, 15: 4, 16: 5, 17: 13 });
});

test("a finally that runs after a filter below its loop belongs to the round before", () => {
    const code = codeFrom11(
        "try {",
        "    foreach (var row in rows)",
        "        try { Take(row);",
        "            Save(row); }",
        "        finally { Close(); }",
        "}",
        "catch (Exception) when (IsKnown())",
        "{ Skip(); }",
    );
    const failed = lines(12, 13, 14, 15, 12, 13, 17, 15, 18);
    expect(beside(failed, 7, code)).toEqual({ 12: 4, 13: 5, 14: null, 15: 7, 17: 6, 18: 8 });
    expect(beside(failed, 5, code)).toEqual({ 12: 4, 13: 5, 14: null, 15: 7, 17: 6, 18: 8 });
    // A lambda in the `finally` of the first round comes to that line from above, but in a call of its own.
    const [first, second] = [lines(12, 13, 14, 15), lines(12, 13, 17, 15, 18).slice(1)];
    const withLambda: Event[] = [...first, ["e", 2, 2, 1], ["l", 2, 15, 0], ...second];
    expect(beside(withLambda, 6, code, [15])).toEqual({ 12: 5, 13: 6, 14: null, 15: 8, 17: 7, 18: 9 });
});

test("a method shows the call in view, and the loop around it the round it was called in", () => {
    const code = codeFrom11("while (HasMore())", "{   Add();", "    Skip(); }");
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
    expect(beside(calls, 7, code)).toEqual({ 11: 5, 12: 6, 13: null, 40: 7, 41: null, 42: 8 });
    expect(beside(calls, 3, code)).toEqual({ 11: 0, 12: 1, 13: 4, 40: 2, 41: 3, 42: null });
});

test("fields that stand below the constructor are no loop", () => {
    expect(beside(lines(28, 29, 10, 11), 3)).toEqual({ 10: 2, 11: 3, 28: 0, 29: 1 });
});

test("does not take a round before a gap for the one behind it", () => {
    const code = codeFrom11("while (HasMore())", "{   Take();", "    Skip(); }", "Do();");
    const cut = [...lines(11, 12, 13, 11, 12), ["skip", 900], ["l", 1, 13, 0], ["l", 1, 11, 0], ["l", 1, 15, 0]] as Event[];
    expect(beside(cut, 5, code)).toEqual({ 11: null, 12: null, 13: 5, 15: 7 });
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
