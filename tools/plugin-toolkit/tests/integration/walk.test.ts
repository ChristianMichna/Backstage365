import { expect, test } from "vitest";
import { readRecording, type RawRecording } from "../../src/core/recording";
import { lineIn, openCalls, placesOf, walk, type Way } from "../../src/core/walk";

/** A plug-in with a constructor. Line 20 of its `Execute` calls `Add` twice, and then a lambda runs for two rows. */
const RAW: RawRecording = {
    durationMs: 9,
    outputs: [],
    target: [],
    error: null,
    methods: [".ctor", "Execute", "Add", "Execute lambda"].map((name) => ({ name: `Plugin.${name}`, file: "Plugin.cs" })),
    events: [
        ["e", 1, 0, 0],
        ["l", 1, 10, 0],
        ["e", 2, 1, 0],
        ["l", 2, 20, 1],
        ["e", 3, 2, 2],
        ["l", 3, 30, 2],
        ["e", 4, 2, 2],
        ["l", 4, 30, 3],
        ["l", 2, 21, 4],
        ["e", 5, 3, 2],
        ["l", 5, 22, 5],
        ["l", 5, 23, 6],
        ["e", 6, 3, 2],
        ["l", 6, 22, 7],
        ["l", 6, 23, 8],
        ["l", 2, 24, 9],
    ],
};
/** What a helper before 1.0.0.14 writes. */
const OLD: RawRecording = { ...RAW, events: RAW.events.map((event) => (event[0] === "e" ? ["e", event[1], event[2]] : event)) };

/** The line a way leads to, with the number of the call it is in. */
function leadsTo(raw: RawRecording, from: string, way: Way, by: 1 | -1 = 1): string | undefined {
    const recording = readRecording(raw);
    const places = placesOf(recording, () => false);
    const names = recording.steps.map(({ frame, line }) => `${frame}:${line}`);
    return names[walk(recording, places, names.indexOf(from), way, by) ?? -1];
}

test("goes from the constructor to the method Dataverse calls next, and back", () => {
    expect(leadsTo(RAW, "1:10", "over")).toBe("2:20");
    expect(leadsTo(RAW, "2:20", "over", -1)).toBe("1:10");
    // The constructor has not called it.
    expect(leadsTo(RAW, "1:10", "into")).toBeUndefined();
    expect(leadsTo(RAW, "1:10", "out")).toBeUndefined();
    expect(leadsTo(OLD, "1:10", "over")).toBe("2:20");
});

test("takes a method that is called next for no part of the one before", () => {
    expect(leadsTo(RAW, "2:20", "into")).toBe("3:30");
    expect(leadsTo(RAW, "2:20", "over")).toBe("2:21");
    expect(leadsTo(RAW, "3:30", "into")).toBeUndefined();
    expect(leadsTo(RAW, "3:30", "over")).toBe("2:21");
    expect(leadsTo(RAW, "4:30", "over", -1)).toBe("2:20");
    expect(leadsTo(RAW, "4:30", "out")).toBe("2:21");
});

test("leaves a lambda for the line that runs it, not for its next round", () => {
    expect(leadsTo(RAW, "2:21", "into")).toBe("5:22");
    expect(leadsTo(RAW, "5:23", "into")).toBeUndefined();
    expect(leadsTo(RAW, "5:23", "over")).toBe("2:24");
    expect(leadsTo(RAW, "6:22", "over", -1)).toBe("2:21");
    // The arrow keys go through all of them.
    expect(leadsTo(RAW, "5:23", "any")).toBe("6:22");
});

test("goes on where another thread takes over, once nothing is left of the method", () => {
    const events: RawRecording["events"] = [
        ["e", 1, 1, 0],
        ["l", 1, 20, 0],
        ["e", 2, 2, 1],
        ["l", 2, 30, 1],
        ["e", 3, 2, 0],
        ["l", 3, 31, 2],
        ["l", 1, 21, 3],
    ];
    const raw = { ...RAW, events };
    expect(leadsTo(raw, "1:20", "over")).toBe("1:21");
    expect(leadsTo(raw, "3:31", "over")).toBe("1:21");
    expect(leadsTo(raw, "3:31", "over", -1)).toBe("2:30");
});

test("goes through a second try whose caller is not known", () => {
    /** Line 20 calls a library, which runs `Add` twice because the first time has thrown. */
    const events: RawRecording["events"] = [
        ["e", 1, 1, 0],
        ["l", 1, 20, 0],
        ["e", 2, 2, 1],
        ["l", 2, 30, 1],
        ["x", 2, "System.Exception", "busy"],
        ["e", 3, 2],
        ["l", 3, 30, 2],
        ["e", 4, 3, 3],
        ["l", 4, 40, 3],
        ["l", 3, 31, 4],
        ["l", 1, 21, 5],
    ];
    const raw = { ...RAW, events };
    expect(leadsTo(raw, "3:30", "into")).toBe("4:40");
    expect(leadsTo(raw, "4:40", "out")).toBe("3:31");
    expect(leadsTo(raw, "3:31", "over")).toBe("1:21");
    const { steps } = readRecording(raw);
    expect(openCalls(readRecording(raw), 3).map((at) => steps[at]?.line)).toEqual([30, 40]);
});

test("goes on behind an await in the same method, although its caller has run on in the meantime", () => {
    /** Line 20 and 21 of `Execute` each start an `Add`, which waits in line 30. */
    const events: RawRecording["events"] = [
        ["e", 1, 1, 0],
        ["l", 1, 20, 0],
        ["e", 2, 2, 1],
        ["l", 2, 30, 1],
        ["l", 1, 21, 2],
        ["e", 3, 2, 1],
        ["l", 3, 30, 3],
        ["l", 1, 22, 4],
        ["e", 2, 2, 1],
        ["l", 2, 31, 5],
        ["e", 3, 2, 1],
        ["l", 3, 31, 6],
        ["l", 1, 23, 7],
        ["l", 3, 32, 8],
    ];
    const raw = { ...RAW, events };
    expect(leadsTo(raw, "2:30", "over")).toBe("2:31");
    expect(leadsTo(raw, "2:31", "over", -1)).toBe("2:30");
    expect(leadsTo(raw, "3:30", "over")).toBe("3:31");
    // Line 22 has not called the method that goes on behind it.
    expect(leadsTo(raw, "1:21", "into")).toBe("3:30");
    expect(leadsTo(raw, "1:22", "into")).toBeUndefined();
    // It runs beside its caller, which can come in between also where it has not waited.
    expect(leadsTo(raw, "3:31", "over")).toBe("3:32");
    // The caller has not waited between its lines.
    expect(leadsTo(raw, "1:20", "over")).toBe("1:21");
    expect(leadsTo(raw, "1:22", "over", -1)).toBe("1:21");
});

test.each([
    ["stays where it is", ["a;", "b;", "c;", "d;"], 3],
    ["moves with its statement", ["new;", "a;", "new;", "b;", "c;", "d;"], 5],
    ["stays at a statement that was changed", ["new;", "a;", "b;", "c(1);", "d;"], 4],
    ["stays at a changed one although the next has gone", ["a;", "b;", "c(1);"], 3],
    ["goes with its statement", ["a;", "b;", "d;"], null],
])("a breakpoint %s", (_, lines, line) => {
    expect(lineIn({ file: "Plugin.cs", line: 3, lines: ["a;", "b;", "c;", "d;"] }, { lines, isNewer: false })).toBe(line);
});

test("a breakpoint waits for the build before it moves", () => {
    const source = { lines: ["new;", "a;", "b;"], isNewer: true };
    expect(lineIn({ file: "Plugin.cs", line: 1, lines: ["a;", "b;"] }, source)).toBe(1);
});
