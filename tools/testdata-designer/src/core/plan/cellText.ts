/**
 * What a user types into the cell of a record, or copies there from a spreadsheet, and the value it stands for. A cell holds a value and
 * never one of the forms of the value box (see fieldSyntax): those say how the values of all records differ. A text that can mean two values,
 * such as 1.500 or 03/04/2026, is not guessed at.
 */
import type { ChoiceOption, ColumnInfo } from "../metadata";
import { editableKind, statusChoices, wholeOnly } from "./fields";
import type { FieldSetting, FixedValue, TargetStatus } from "./model";
import { isRelativeDate } from "./relativeDate";

/** True for two texts that differ only in their case and the space around them. */
export const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** One separator and exactly three digits after it: thousands in one language, a fraction in the other. */
const TWO_NUMBERS = /^[+-]?[1-9]\d{0,2}[.,]\d{3}$/;

/** A text without the space, marks and currency people put into numbers. */
const bareNumber = (text: string) => text.replace(/[\s\u00a0\u202f'’]/g, "").replace(/^([+-]?)\p{Sc}|\p{Sc}$/gu, "$1");

/** How to write either number a text such as 1.500 can mean, so that it means only that one; null for any other text. */
export function numbersOf(text: string): [thousands: string, fraction: string] | null {
    const bare = bareNumber(text);
    if (!TWO_NUMBERS.test(bare)) return null;
    const fraction = String(Number(bare.replace(",", ".")));
    return [bare.replace(/[.,]/, ""), TWO_NUMBERS.test(fraction) ? `${fraction}0` : fraction];
}

/**
 * How to write either number, for a setting of the value box that holds a text such as 1.500 in a column with decimals; null for any
 * other. A column of whole numbers has no two readings to ask about.
 */
export function twoNumbersIn(column: ColumnInfo, setting: FieldSetting): [thousands: string, fraction: string] | null {
    if (editableKind(column) !== "number" || wholeOnly(column)) return null;
    const values = setting.kind === "fixed" ? [setting.value] : setting.kind === "list" ? setting.items.map((i) => i.value) : [];
    return values.map((value) => (typeof value === "string" ? numbersOf(value) : null)).find((numbers) => numbers !== null) ?? null;
}

/** A number as people and spreadsheets write it: 1500, 1500.00, 1500,00, 1,500.00, 1.500,00 €. In a column of whole numbers 1.500 can only be 1500. */
function readNumber(text: string, whole: boolean): number | null {
    const bare = bareNumber(text);
    if (TWO_NUMBERS.test(bare)) return whole ? Number(bare.replace(/[.,]/, "")) : null;
    const plain = /^[+-]?\d+([.,]\d+)?$/;
    const grouped = /^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$|^[+-]?\d{1,3}(\.\d{3})+(,\d+)?$/;
    if (plain.test(bare)) return Number(bare.replace(",", "."));
    if (!grouped.test(bare)) return null;
    // The last separator is the one of the fraction, unless it is there twice.
    const last = Math.max(bare.lastIndexOf(","), bare.lastIndexOf("."));
    const mark = bare.charAt(last);
    const isFraction = bare.indexOf(mark) === last;
    const digits = (part: string) => part.replace(/[.,]/g, "");
    return Number(isFraction ? `${digits(bare.slice(0, last))}.${bare.slice(last + 1)}` : digits(bare));
}

const two = (part: string) => part.padStart(2, "0");

/** A date with or without a time: 2026-12-31, 31.12.2026, 12/31/2026 (only where one of the two cannot be a month), each with 14:30 or 2:30 PM. */
function readDate(text: string, dateOnly: boolean): string | null {
    const typed = text.trim();
    if (isRelativeDate(typed)) return typed;
    const [, day = "", hours, minute, half] = /^(\S+?)(?:[T ]+(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?(?:\s?([ap])m)?)?$/i.exec(typed) ?? [];
    if (half !== undefined && (Number(hours) < 1 || Number(hours) > 12)) return null;
    // 12:30 AM is half an hour after midnight.
    const hour = half === undefined ? hours : String((Number(hours) % 12) + (half.toLowerCase() === "p" ? 12 : 0));
    const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(day);
    const dotted = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(day);
    const slashed = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(day);
    let parts: [string, string, string] | null = null;
    if (iso) parts = [iso[1] ?? "", iso[2] ?? "", iso[3] ?? ""];
    else if (dotted) parts = [dotted[3] ?? "", dotted[2] ?? "", dotted[1] ?? ""];
    else if (slashed) {
        const [, a = "", b = "", year = ""] = slashed;
        if (Number(a) > 12 || a === b) parts = [year, b, a];
        else if (Number(b) > 12) parts = [year, a, b];
    }
    if (!parts) return null;
    const date = parts.map(two).join("-");
    if (dateOnly) return hour === undefined || Number(hour) + Number(minute) === 0 ? date : null;
    // Noon is the same day in nearly every time zone, as when a day is typed into the box of a column.
    return `${date}T${hour === undefined ? "12:00" : `${two(hour)}:${minute ?? "00"}`}`;
}

/** The option a text names by its label or its number; undefined when it names none, or two that have the same label. */
function optionNamed(options: readonly ChoiceOption[], text: string): number | undefined {
    const named = options.filter((o) => same(o.label, text));
    return named.length > 1 ? undefined : (named[0] ?? options.find((o) => String(o.value) === text.trim()))?.value;
}

const YES = ["true", "yes", "ja", "wahr", "1", "x"];
const NO = ["false", "no", "nein", "falsch", "0"];

/** The value a text stands for in a column; null when it stands for none. Whether the column allows it (length, range) is not asked here. */
export function readCell(column: ColumnInfo, text: string): FixedValue | null {
    const typed = text.trim();
    switch (editableKind(column)) {
        case "text":
            return text;
        case "number":
            return readNumber(text, wholeOnly(column));
        case "date":
            return column.type === "datetime" ? readDate(text, column.dateOnly) : null;
        case "boolean":
            if (column.type !== "boolean") return null;
            if (same(typed, column.trueOption.label)) return true;
            if (same(typed, column.falseOption.label)) return false;
            return YES.includes(typed.toLowerCase()) ? true : NO.includes(typed.toLowerCase()) ? false : null;
        case "choice":
            return column.type === "choice" ? (optionNamed(column.options, typed) ?? null) : null;
        case "choices": {
            if (column.type !== "choices") return null;
            const values = typed.split(/[;,]/).map((part) => optionNamed(column.options, part));
            return values.includes(undefined) ? null : [...new Set(values)].join(",");
        }
        case "image":
        case null:
            return null;
    }
}

/** The status a text names: "Fulfilled: Complete", or the reason or the status alone where only one fits. */
export function readStatusCell(columns: readonly ColumnInfo[], text: string): TargetStatus | null {
    const choices = statusChoices(columns);
    const state = columns.find((c) => c.type === "state");
    const defaultOf = (value: number) => (state?.type === "state" ? state.options.find((o) => o.value === value)?.defaultReason : undefined);
    const exact = choices.filter((c) => same(`${c.stateLabel}: ${c.reasonLabel}`, text));
    const byReason = choices.filter((c) => same(c.reasonLabel, text));
    const byState = choices.filter((c) => same(c.stateLabel, text) && c.reason === defaultOf(c.state));
    const found = [exact, byReason, byState].find((group) => group.length === 1)?.[0];
    return found ? { state: found.state, reason: found.reason } : null;
}
