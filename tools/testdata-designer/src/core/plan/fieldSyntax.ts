/**
 * The text a user types into the value box of a column and the setting it stands for. One box, no extra
 * controls: plain text is a fixed value, and a few forms say more.
 *
 *   Müller {n}                   a pattern: {n} is the record number, {column} another value of the record,
 *                                {lookup.column} a value of the parent
 *   Open | Won*3 | Lost*2        one of several values, "*3" makes a value three times as likely
 *   seq(100, 5)                  100, 105, 110, … (number columns; the step defaults to 1)
 *   range(10, 99)                a random number from 10 to 99 (number columns)
 *   range(today-30d, today)      a random date between two dates (date columns)
 *   range(a, b, spread, weekdays) dates handed out evenly over the records, kept to working days (either word, or both)
 *   12,5                         12.5 (number columns); 1,500 and 1.500 can mean two numbers and are not read, except
 *                                inside seq() and range(), where the comma separates and the point is always the decimal point
 *   faker(city)                  a kind of fake text (text columns)
 *   file(png)                    a small sample file as base64 (image columns; text columns for attachments: png, txt, csv, pdf)
 *
 * A text that merely looks like a form for the wrong column (seq(1) in a text column) stays what was typed.
 * Typed text is the way in, not a lossless format: a value that came from a file and happens to look like a
 * form (a list item "A*2", a fixed text "faker(city)") is read as the form when it is typed again. The box only
 * commits when its text changed, so showing such a value and leaving the box does not rewrite it.
 */
import type { ChoiceOption, ColumnInfo } from "../metadata";
import { numbersOf } from "./cellText";
import { editableKind, isPattern, splitOptionValues } from "./fields";
import { isFakerCategory, isFileFormat, type FieldSetting, type FixedValue } from "./model";

const FUNCTION = /^(seq|range|faker|file)\((.*)\)$/s;
const WEIGHTED = /^(.*?)\s*\*\s*(\d+(?:\.\d+)?)$/s;

/** A decimal number with a point, optionally signed: no hex, no exponent, no decimal comma (in seq and range the comma separates the arguments). */
const isNumber = (text: string) => /^[+-]?(\d+\.?\d*|\.\d+)$/.test(text.trim());
/** A decimal comma, as people type it in many countries. */
const DECIMAL_COMMA = /^[+-]?\d+,\d+$/;

/** The number a text stands for; null when it is none, or not clearly one. */
function numberFrom(text: string): number | null {
    const typed = text.trim();
    // The separator of 1,500 or 1.500 could be one of thousands. It stays unread, because a value a thousand times off is worse than a question.
    if (numbersOf(typed)) return null;
    if (DECIMAL_COMMA.test(typed)) return Number(typed.replace(",", "."));
    return isNumber(typed) ? Number(typed) : null;
}

const argumentsOf = (text: string) => text.split(",").map((part) => part.trim());

/** The setting a typed text stands for; null for an empty box, which goes back to the default. */
export function parseSetting(column: ColumnInfo, text: string): FieldSetting | null {
    if (text === "") return null;
    const kind = editableKind(column);
    const call = FUNCTION.exec(text.trim());
    if (call) {
        const [, name, body = ""] = call;
        const args = argumentsOf(body);
        const [first = "", second = ""] = args;
        if (name === "seq" && kind === "number" && args.length <= 2 && isNumber(first) && (args.length === 1 || isNumber(second))) {
            return { kind: "sequence", start: Number(first), step: args.length === 1 ? 1 : Number(second) };
        }
        if (name === "range" && args.length >= 2 && first !== "" && second !== "") {
            const flags = args.slice(2);
            if (kind === "number" && args.length === 2 && isNumber(first) && isNumber(second))
                return { kind: "range", min: Number(first), max: Number(second) };
            // Dates take the words "spread" and "weekdays" after the two ends, in any order.
            if (kind === "date" && flags.every((f) => f === "spread" || f === "weekdays")) {
                return {
                    kind: "range",
                    min: first,
                    max: second,
                    ...(flags.includes("spread") ? { spread: true as const } : {}),
                    ...(flags.includes("weekdays") ? { weekdays: true as const } : {}),
                };
            }
        }
        const category = body.trim();
        if (name === "faker" && kind === "text" && isFakerCategory(category)) return { kind: "faker", category };
        if (name === "file" && (kind === "text" || kind === "image") && isFileFormat(category)) return { kind: "file", format: category };
    }
    const pattern = kind === "text" && isPattern(text);
    // A text with something to fill in is a pattern even when it has a pipe: the pipe is part of the text.
    if ((kind === "text" || kind === "number" || kind === "date") && text.includes("|") && !pattern) {
        const items = text
            .split("|")
            .map((part) => part.trim())
            .filter((part) => part !== "")
            .map((part) => {
                const weighted = WEIGHTED.exec(part);
                const [raw = part, weight = "1"] = weighted ? [weighted[1], weighted[2]] : [part];
                const value: FixedValue = kind === "number" ? (numberFrom(raw) ?? raw) : raw;
                return { value, weight: Number(weight) };
            });
        if (items.length >= 2) return { kind: "list", items };
    }
    if (kind === "text") return pattern ? { kind: "pattern", pattern: text } : { kind: "fixed", value: text };
    // Text that is no number stays as typed: the plan flags it, and the box and a saved file keep what was typed.
    return { kind: "fixed", value: kind === "number" ? (numberFrom(text) ?? text) : text };
}

/** The labels of the options a value lists, joined with "; "; a value that is no option is shown as it is. */
function optionLabels(options: readonly ChoiceOption[], value: FixedValue): string {
    return splitOptionValues(value)
        .map((p) => options.find((o) => String(o.value) === p)?.label ?? p)
        .join("; ");
}

/** A value as a user reads it: the label of a choice or yes/no option, the value itself for anything else. */
export function valueText(column: ColumnInfo, value: FixedValue): string {
    if (column.type === "boolean") return value === true ? column.trueOption.label : column.falseOption.label;
    if (column.type === "choice") return column.options.find((o) => o.value === value)?.label ?? String(value);
    if (column.type === "choices") return optionLabels(column.options, value);
    return String(value);
}

/** A value as the box writes it: a number such as 1.125 gets a fourth digit, so that it is not taken for two numbers when read back. */
const written = (value: FixedValue) => (typeof value === "number" ? (numbersOf(String(value))?.[1] ?? String(value)) : String(value));

/** The text that shows a setting in the value box; `parseSetting` reads it back for everything the box can type. */
export function formatSetting(setting: FieldSetting | undefined): string {
    if (setting === undefined || setting.kind === "generated") return "";
    switch (setting.kind) {
        case "fixed":
            return written(setting.value);
        case "pattern":
            return setting.pattern;
        case "list":
            return setting.items.map((i) => (i.weight === 1 ? written(i.value) : `${written(i.value)}*${String(i.weight)}`)).join(" | ");
        case "sequence":
            return `seq(${String(setting.start)}, ${String(setting.step)})`;
        case "range":
            return `range(${[String(setting.min), String(setting.max), ...(setting.spread ? ["spread"] : []), ...(setting.weekdays ? ["weekdays"] : [])].join(", ")})`;
        case "faker":
            return `faker(${setting.category})`;
        case "file":
            return `file(${setting.format})`;
    }
}
