/** What a value box offers besides plain typing: the text forms (see core/plan/fieldSyntax) in words, so nobody has to know them. */
import type { ColumnInfo } from "../core/metadata";
import { editableKind, FAKER_CATEGORIES, FILE_FORMATS, fitsColumn, parseSetting, PATTERN_NUMBER, type FakerCategory } from "../core/plan";
import type { Messages } from "./i18n";

interface Suggestion {
    /** What is put into the box. */
    text: string;
    label: string;
}

export interface SuggestionGroup {
    heading: string;
    suggestions: Suggestion[];
}

/** The kind of made-up text a text column with this format is for: it is offered first. */
const FAKE_FOR_FORMAT: Record<string, FakerCategory> = { Email: "email", Phone: "phone", Url: "url" };

/** Two different numbers the column takes: 1 and 100 when it can hold them. */
function sampleNumbers(column: ColumnInfo): [number, number] {
    const min = "min" in column ? (column.min ?? -Infinity) : -Infinity;
    const max = "max" in column ? (column.max ?? Infinity) : Infinity;
    const low = min > 1 || max <= 1 ? min : 1;
    return [low, Math.min(Math.max(100, low + 1), max)];
}

/** The suggestions the column can hold, in groups. */
export function suggestionsFor(column: ColumnInfo, m: Messages["fieldValue"]["suggestions"]): SuggestionGroup[] {
    const groups: SuggestionGroup[] = [];
    if (editableKind(column) === "number") {
        const [low, high] = sampleNumbers(column);
        groups.push({
            heading: m.perRecord,
            suggestions: [
                { text: `seq(${String(low)}, 1)`, label: m.countUp },
                { text: `range(${String(low)}, ${String(high)})`, label: m.random },
                { text: `${String(low)} | ${String(high)}`, label: m.oneOf },
            ],
        });
    } else {
        const first = column.type === "text" ? FAKE_FOR_FORMAT[column.format ?? ""] : undefined;
        const kinds = first ? [first, ...FAKER_CATEGORIES.filter((c) => c !== first)] : FAKER_CATEGORIES;
        groups.push(
            {
                heading: m.perRecord,
                suggestions: [
                    { text: `${column.displayName} ${PATTERN_NUMBER}`, label: m.numbered },
                    { text: "A | B | C", label: m.oneOf },
                ],
            },
            { heading: m.madeUp, suggestions: kinds.map((kind) => ({ text: `faker(${kind})`, label: m.fake[kind] })) },
        );
        // A file as text, such as the attachment of a note, is always kept in a long text column.
        if (column.type === "memo")
            groups.push({ heading: m.sampleFiles, suggestions: FILE_FORMATS.map((f) => ({ text: `file(${f})`, label: f.toUpperCase() })) });
    }
    const fits = ({ text }: Suggestion) => {
        const setting = parseSetting(column, text);
        return setting !== null && fitsColumn(column, setting);
    };
    return groups.map((g) => ({ ...g, suggestions: g.suggestions.filter(fits) })).filter((g) => g.suggestions.length > 0);
}
