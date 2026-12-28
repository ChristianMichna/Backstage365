/** What came of a run, in a way that two runs with other builds can be compared by it. */
import { createdBy, GUID, naming } from "./compare";
import { isSameText } from "./matching";
import { callName, isWrite, type Recording } from "./recording";
import { differencesFrom, type Wanted } from "./wanted";

/** Something that came of a run. */
export interface Fact {
    name: string;
    type: string | null;
    /** Null for a column that was removed. */
    text: string | null;
    /** With its ids and dates, where names stand for some. */
    exact?: string;
}

/** What a run comes to. Ids of new records and dates are other ones in every run, so names stand for them. */
export interface Outcome {
    /** What Dataverse would show, or null without an error. */
    error: string | null;
    exactError?: string;
    /** The outputs, and the columns of the Target a step has changed. */
    values: Fact[];
    /** Calls that do more than read, such as "Create task", each with its request. */
    calls: Fact[];
}

/** What the user expects: the same as in another run, or what they have entered. */
export type Expected = Outcome | Wanted;
export const isEntered = (expected: Expected): expected is Wanted => "counts" in expected;

const ANY_DATE = "<date>";
const NEW_RECORD = "<new record";
/** The way the helper writes them, and the one of ISO 8601. */
const DATE = /(?<![\w-])\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])(?:[ T]\d\d:\d\d(?::\d\d(?:\.\d+)?)?)?(?:Z| UTC|[+-]\d\d:\d\d)?(?![\w-])/g;

const CREATED = new RegExp(`${NEW_RECORD}(?:: (.*?))?>`, "g");

/** Whether a text has names that stand for ids or dates. */
export const hasNames = (text: string): boolean => text.includes(ANY_DATE) || text.includes(NEW_RECORD);

/** Turns the names that stand for ids and dates into words. @param record For what a new record was created with, if that is known. */
export const inWords = (text: string, record: (what: string | undefined) => string, date: string): string =>
    text.replace(CREATED, (_, what?: string) => record(what)).replaceAll(ANY_DATE, date);

interface Node {
    line: string;
    below: Node[];
}

/** The lines of a value the way the helper writes it: what belongs to a line stands below it, further in. A text over several lines counts as one. */
function treeOf(text: string): Node[] {
    const root: Node = { line: "", below: [] };
    const path = [{ node: root, depth: -1 }];
    let open: Node | null = null;
    const lines = text.split("\n");
    lines.forEach((line, index) => {
        if (open) open.line += `\n${line}`;
        else {
            const depth = depthOf(line);
            while ((path.at(-1)?.depth ?? -1) >= depth) path.pop();
            const node: Node = { line, below: [] };
            path.at(-1)?.node.below.push(node);
            path.push({ node, depth });
            if (/^ *(?:[\w.]+: )?"/.test(line)) open = node;
        }
        // The helper writes quotes inside a text as they are, so the end is one that a column, another item or nothing follows.
        const next = lines[index + 1];
        const isOnlyBegun = /^ *(?:[\w.]+: )?"$/.test(open?.line ?? "");
        if (/"$/.test(line) && !isOnlyBegun && (next === undefined || /^ *(?:[\w.]+(?:: | |$)|"|…$)/.test(next))) open = null;
    });
    return root.below;
}

const depthOf = (line: string): number => line.search(/\S|$/);
/** Such as "[2]" or "Targets: [2]". */
const IS_LIST = /\[[1-9]\d*\]$/;

/** The same text for the same columns, in whatever order the code has set them. The order of a list stays. */
function sorted(text: string): string {
    const write = (nodes: Node[], isList: boolean): string[] => {
        const parts = nodes.map(({ line, below }) => [line, ...write(below, IS_LIST.test(line))].join("\n"));
        return isList ? parts : parts.sort();
    };
    return write(treeOf(text), false).join("\n");
}

/** What only one of two texts has: its lines, each compared together with those it belongs to. */
export function otherLines(one: string, other: string): [one: string[], other: string[]] {
    const linesOf = (text: string) => {
        const read = (nodes: Node[], above: string): Array<{ line: string; path: string }> =>
            nodes.flatMap(({ line, below }) => [{ line: line.trim(), path: above + line }, ...read(below, `${above}${line}\n`)]);
        return read(treeOf(text), "");
    };
    const [own, rest] = [linesOf(one), linesOf(other)];
    const left = own.filter(({ path }) => {
        const index = rest.findIndex((each) => each.path === path);
        if (index >= 0) rest.splice(index, 1);
        return index < 0;
    });
    return [left.map(({ line }) => line), rest.map(({ line }) => line)];
}

/** Names every record a run has created after its table and the first text it was created with, so that a link to another one of them shows. */
function nameRecords({ calls, newId }: Recording) {
    const names = new Map(newId ? [[newId.toLowerCase(), `${NEW_RECORD}>`]] : []);
    for (const call of calls) {
        const text = /"(.*?)"/.exec(sorted(call.request))?.[1]?.replace(GUID, "").replace(DATE, "").replace(/[<>]/g, "").trim();
        const ids = createdBy(call);
        ids.forEach((id, index) => {
            const what = [call.table, text && `"${text}"`, ids.length > 1 && index + 1].filter(Boolean).join(" ");
            names.set(id.toLowerCase(), `${NEW_RECORD}: ${what}>`);
        });
    }
    return naming(names);
}

export function outcomeOf(recording: Recording): Outcome {
    const { crash, outputs, target, calls } = recording;
    const named = nameRecords(recording);
    const plain = (text: string) => named(text).replace(DATE, ANY_DATE);
    /** Only a text of its own has lines that are no columns. */
    const inOrder = (type: string | null, text: string) => (type === "string" ? text : sorted(text));
    const valueOf = (name: string, type: string | null, text: string): Fact => {
        const [named, exact] = [inOrder(type, plain(text)), inOrder(type, text)];
        return { name, type, text: named, ...(exact !== named && { exact }) };
    };
    // Dataverse takes back what the run has written, and the caller gets nothing but the error.
    if (crash) {
        const error = plain(crash.message);
        return { error, ...(error !== crash.message && { exactError: crash.message }), values: [], calls: [] };
    }
    return {
        error: null,
        values: [...outputs, ...target].map(({ name, type, text }) => (text === null ? { name, type, text } : valueOf(name, type, text))),
        calls: calls
            .filter((call) => !call.error && isWrite(call))
            .map((call) => {
                const { message, request, answer } = call;
                // An Upsert says only there whether it has found a record.
                const isNew = message === "Upsert" ? /RecordCreated: \w+/.exec(answer ?? "")?.[0] : undefined;
                return { name: callName(call), type: null, text: [sorted(plain(request)), isNew].filter(Boolean).join("\n") };
            }),
    };
}

/** A record without its columns and without an id. */
const IS_BARE = /^(?:Target: )?[a-z]\w*$/i;

/** What the recorder leaves out (ValueText.cs): the end of long texts and lists, the values of a record or list deep inside, and alternate keys. */
function lacksSomething({ name, text }: Fact): boolean {
    if (!text) return false;
    const tree = treeOf(text);
    const isCutOff = ({ line, below }: Node): boolean =>
        (!below.length && (IS_LIST.test(line) || /^ {6,}[a-z]\w*(?: [\da-f-]{36})?$/i.test(line))) || below.some(isCutOff);
    /** For a Create it is nothing special to have no id. */
    const isKeyed =
        /^(?:Update|Upsert|Delete)/.test(name) &&
        tree.flatMap((node) => (node.line.startsWith("Targets: ") ? node.below : [node])).some(({ line }) => IS_BARE.test(line.trim()));
    return (
        isKeyed ||
        /^(?:Execute(?:Multiple|Transaction)|UpsertMultiple)/.test(name) ||
        text.includes("…") ||
        text.includes(" 00000000-0000-0000-0000-000000000000") ||
        tree.some(isCutOff)
    );
}

/** Whether the code has written something that the recording is known to lack. Records that are saved along with another one do not show at all. */
export const isIncomplete = (expected: Expected): boolean => !isEntered(expected) && [...expected.values, ...expected.calls].some(lacksSomething);

/** Something that did not come out as expected. Null on the side that does not have it. */
export interface Difference {
    kind: "error" | "value" | "call" | "count";
    expected: Fact | null;
    got: Fact | null;
}

const isSame = (one: Fact, other: Fact) => one.name === other.name && one.type === other.type && isSameText(one.text, other.text);

/** @param expected Null when there only has to be no error. */
export function differencesOf(expected: Expected | null, outcome: Outcome): Difference[] {
    if (expected && isEntered(expected)) return differencesFrom(expected, outcome);
    const errorIn = ({ error }: Outcome): Fact[] => (error === null ? [] : [{ name: "", type: null, text: error }]);
    /** Those that are the same belong together, and of the others those with the same name. */
    const compare = (kind: Difference["kind"], wanted: Fact[], all: Fact[]): Difference[] => {
        const got = [...all];
        const take = (matches: (fact: Fact) => boolean): Fact | null => {
            const index = got.findIndex(matches);
            return index < 0 ? null : (got.splice(index, 1)[0] ?? null);
        };
        const open = wanted.filter((fact) => !take((each) => isSame(fact, each)));
        const changed = open.map((fact): Difference => ({ kind, expected: fact, got: take(({ name }) => name === fact.name) }));
        return [...changed, ...got.map((fact): Difference => ({ kind, expected: null, got: fact }))];
    };
    const errors = compare("error", expected ? errorIn(expected) : [], errorIn(outcome));
    // After an error nothing else can be there.
    if (errors.length || !expected) return errors;
    return [...compare("value", expected.values, outcome.values), ...compare("call", expected.calls, outcome.calls)];
}
