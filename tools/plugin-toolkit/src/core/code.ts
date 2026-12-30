/** The text of a C# file, read without a compiler: what matters of it, and where a run could stop. */

import type { ImageMoment } from "./steps";

export const indentOf = (line: string): number => line.search(/\S|$/);

/** A comment, or a text in one of the ways C# writes it. One that has no end ends with its line, or with the file where it may go over lines. */
const NO_CODE =
    /\/\/.*|\/\*[\s\S]*?(?:\*\/|$(?![\s\S]))|\$*"""[\s\S]*?"""|(?:@\$?|\$@)"(?:[^"]|"")*(?:"|$(?![\s\S]))|\$"(?:\{(?:[^{}"\n]|"[^"\n]*")*\}|[^"\\\n{]|\\.)*"|\$?"(?:[^"\\\n]|\\.)*(?:"|$)|'(?:[^'\\\n]|\\.)+'/gm;

/** The same lines with blanks in place of texts and comments, so that only the brackets and words of the code are left. */
export const codeOnly = (lines: string[]): string[] =>
    lines
        .join("\n")
        .replace(NO_CODE, (text) => text.replace(/[^\n]/g, " "))
        .split("\n");

/** The name of a class as its file writes it. One inside of another is named `Outer+Inner`. */
export const simpleName = (className: string): string => className.split(/[.+]/).at(-1) ?? className;

/** An image a class asks for by its name. */
export interface ReadImage {
    moment: ImageMoment;
    alias: string;
}

const IMAGE_READ = /(Pre|Post)EntityImages\s*(?:\??\s*\[|\??\.\s*(?:TryGetValue|Contains|ContainsKey|GetValueOrDefault)\s*\()\s*"([^"\\\n]+)"/y;

/** The images the code of a class asks for. One whose name stands in a constant is not found. */
export function imagesReadIn(lines: string[], className: string): ReadImage[] {
    const code = codeOnly(lines);
    const { first, last } = insideOf(code, [simpleName(className)]);
    const text = lines.slice(first - 1, last).join("\n");
    const found = new Map<string, ReadImage>();
    // Only where the word is code, and neither a comment nor inside a text.
    for (const { index } of code
        .slice(first - 1, last)
        .join("\n")
        .matchAll(/\b(?:Pre|Post)EntityImages\b/g)) {
        IMAGE_READ.lastIndex = index;
        const [, when, alias] = IMAGE_READ.exec(text) ?? [];
        if (alias) found.set(`${when} ${alias}`, { moment: `${when as "Pre" | "Post"}Image`, alias });
    }
    return [...found.values()];
}

/** Where a bracket closes that opens at or after a place, or null. The first line is 0. */
export function closingOf(code: string[], from: { line: number; column: number }, [opens, closes]: [string, string]): { line: number; column: number } | null {
    let open = 0;
    for (let { line, column } = from; line < code.length; line++, column = 0) {
        const text = code[line] ?? "";
        for (; column < text.length; column++) {
            if (text[column] === opens) open++;
            if (text[column] === closes && --open === 0) return { line, column };
        }
    }
    return null;
}

/** Where a statement ends, with every `else`, `catch` and `finally` that belongs to it, and the `while (…)` of a `do`. */
function endOf(text: string, from: number): number {
    const word = /\s*(\w*)/y;
    const does = /\bdo\b/y;
    let open = 0;
    let hasConditionAtEnd = false;
    for (let at = from; at < text.length; at++) {
        const sign = text.charAt(at);
        if ("([{".includes(sign)) open++;
        if (")]}".includes(sign)) open--;
        does.lastIndex = at;
        if (open === 0 && does.test(text)) hasConditionAtEnd = true;
        if (open > 0 || !";}".includes(sign)) continue;
        word.lastIndex = at + 1;
        const next = word.exec(text)?.[1] ?? "";
        if (hasConditionAtEnd && next === "while") hasConditionAtEnd = false;
        else if (!["else", "catch", "finally"].includes(next)) return at;
    }
    return text.length;
}

/** The first and the last line of something in the code. The first line of a file is 1. */
export interface Lines {
    first: number;
    last: number;
}

/** The last line of the statement that begins on a line. @param code The file as `codeOnly` leaves it. */
export function lastLineOf(code: string[], line: number): number {
    const text = code.slice(line - 1).join("\n");
    return line - 1 + text.slice(0, endOf(text, 0)).split("\n").length;
}

/** The loops of a file, inner ones behind the ones around them. What a `goto` goes back over is one as well. @param code The file as `codeOnly` leaves it. */
export function loopsIn(code: string[]): Lines[] {
    const text = code.join("\n");
    const lineOf = (at: number) => text.slice(0, at).split("\n").length;
    const loops = [...text.matchAll(/\b(?:for|foreach|while|do)\b/g)].map(({ index }) => ({ first: lineOf(index), last: lineOf(endOf(text, index)) }));
    // Such as `goto again;` or `goto case 1;`.
    const jumps = [...text.matchAll(/\bgoto\s+([^;]+);/g)].flatMap(({ 1: label, index }) => {
        const target = code.findLastIndex((line, at) => at < lineOf(index) && line.trim().startsWith(`${label}:`));
        return target < 0 ? [] : { first: target + 1, last: lineOf(index) };
    });
    return [...loops, ...jumps].sort((one, other) => one.first - other.first);
}

export interface Excerpt {
    /** The first and the last line inside the class. */
    first: number;
    last: number;
    /** How far all of them are indented. */
    indent: number;
}

/**
 * The part of a file inside a class. The whole file when there is none.
 * @param code The file as `codeOnly` leaves it.
 * @param names The class with the first of these names that stands there, otherwise the first class.
 */
export function insideOf(code: string[], names: string[] = []): Excerpt {
    const whole = { first: 1, last: code.length, indent: 0 };
    const headOf = (name: string) => code.findIndex((line) => new RegExp(`\\bclass\\s+${name}\\b`).test(line));
    const head = [...names.filter((name) => /^\w+$/.test(name)), "\\w+"].map(headOf).find((line) => line >= 0);
    if (head === undefined) return whole;
    const open = code.findIndex((line, index) => index >= head && line.includes("{"));
    if (open < 0) return whole;
    const end = closingOf(code, { line: open, column: 0 }, ["{", "}"]);
    const last = end ? end.line : code.length;
    const inside = code.slice(open + 1, last).filter((line) => line.trim());
    if (!inside.length) return whole;
    return { first: open + 2, last, indent: Math.min(...inside.map(indentOf)) };
}

/** What stands before a `{` with values in it, and no statements: `new Entity("task")`, `new[]`, `=` or `is`. */
const LEADS_TO_VALUES = /\bnew\b[\w.<>,?\s[\]]*(?:\([^()]*\))?\s*$|[^=!<>]=\s*$|\b(?:is|with|switch)\s*$/;
const LEADS_TO_LAMBDA = /=>\s*$/;
/** After these a statement begins without a `;` before it. */
const LEADS_TO_STATEMENT = /^\s*(?:(?:else\s+)?(?:if|for|foreach|while|using|lock|fixed)\b.*\)|else|do|case\b.*:|default\s*:)\s*$/;
const IS_NO_STATEMENT =
    /^(?:\[|[{}]|(?:public|private|protected|internal|static|override|async|abstract|virtual|sealed|partial|const|readonly|case|default|else$|try|finally)\b)/;

/** What is open at a place in the code: a bracket, and in it a part of a statement. */
interface Open {
    hasValues: boolean;
    /** How many `(` are open. */
    round: number;
    /** What stands there of the statement so far. */
    text: string;
}

/** The lines at which a statement seems to begin. Only a recording knows them for certain. @param code The file as `codeOnly` leaves it. */
export function statementsIn(code: string[], { first, last }: Excerpt): Set<number> {
    const statements = new Set<number>();
    const outer: Open[] = [];
    const nothing = { hasValues: false, round: 0, text: "" };
    let now: Open = nothing;
    const read = (sign: string) => {
        if (sign === "{") {
            const hasValues = LEADS_TO_VALUES.test(now.text) || (now.hasValues && !LEADS_TO_LAMBDA.test(now.text));
            outer.push(now);
            now = { ...nothing, hasValues };
        } else if (sign === "}") {
            const { hasValues } = now;
            now = outer.pop() ?? nothing;
            // The statement around values or a lambda goes on.
            now = { ...now, text: hasValues || now.round > 0 || LEADS_TO_LAMBDA.test(now.text) ? `${now.text}{}` : "" };
        } else if (sign === ";" && now.round === 0) now = { ...now, text: "" };
        else now = { ...now, round: now.round + (sign === "(" ? 1 : sign === ")" ? -1 : 0), text: now.text + sign };
    };
    for (let line = first; line <= last; line++) {
        const text = (code[line - 1] ?? "").trim();
        if (!text) continue;
        if (now.round === 0 && LEADS_TO_STATEMENT.test(now.text)) now = { ...now, text: "" };
        if (!now.hasValues && !now.text.trim() && !IS_NO_STATEMENT.test(text)) statements.add(line);
        for (const sign of `${text} `) read(sign);
    }
    return statements;
}
