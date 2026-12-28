import { isRequired, type ColumnInfo } from "../../core/metadata";
import { editableKind, formatSetting, parseSetting, splitOptionValues, type FieldSetting } from "../../core/plan";
import { settingText } from "../fieldFormat";
import type { Messages } from "../i18n";
import { useMessages } from "../i18n/useMessages";
import { ChoicesValue } from "./ChoicesValue";
import { DateValue } from "./DateValue";
import { DraftInput } from "./DraftInput";
import { Select } from "./Select";
import { TextValue } from "./TextValue";

interface FieldValueProps {
    column: ColumnInfo;
    setting: FieldSetting | undefined;
    onChange: (setting: FieldSetting | null) => void;
    /** Classes of the input; the places where it is used (columns tab, card) set its size. */
    className?: string;
    /** The text is the value as typed, with none of the forms of a generator (a list, seq, range, faker, a pattern): for a value that is searched for. */
    plain?: boolean;
    /** Keeps a value that was typed but not yet confirmed when the row is scrolled out of a windowed list. */
    commitOnUnmount?: boolean;
}

/** The entry of a drop-down that stands for a list of values set elsewhere. */
const SEVERAL = "several";

/** The entry of an image column that stands for the sample picture: what a user would have to type for it. */
const PICTURE = "file(png)";

/** The choices of a yes/no or choice column; empty for every other column. */
function optionsOf(column: ColumnInfo): Array<{ value: string; label: string }> {
    switch (column.type) {
        case "boolean":
            return [
                { value: "true", label: column.trueOption.label },
                { value: "false", label: column.falseOption.label },
            ];
        case "choice":
            return column.options.map((o) => ({ value: String(o.value), label: o.label }));
        default:
            return [];
    }
}

/** Why a column takes no value here. */
function noValueText(column: ColumnInfo, m: Messages["fieldValue"]): string {
    // A lookup Dataverse fills itself (createdby, the sender of an email) cannot be set, so it is not "via lookup".
    if (column.type === "lookup" && !column.isValidForCreate) return m.filledByDataverse;
    if (column.type === "lookup" || column.type === "customer" || column.type === "owner") return m.viaLookup;
    if (column.rawType === "PartyListType") return m.viaParties;
    if (column.type === "state" || column.type === "status") return m.onCard;
    return "–";
}

/**
 * The value of one column for every record of a card, with the input that fits its type. Empty means automatic for required
 * columns and empty otherwise. The boxes for text, numbers and dates also take the forms for values that differ from record to
 * record, such as "Müller {n}" or range(…) (see core/plan/fieldSyntax).
 */
export function FieldValue({ column, setting, onChange, className = "field-input", commitOnUnmount, plain = false }: FieldValueProps) {
    const messages = useMessages();
    const m = messages.fieldValue;
    const kind = editableKind(column);
    const label = m.valueFor(column.displayName);
    const placeholder = isRequired(column) || setting?.kind === "generated" ? m.automatic : m.empty;
    const current = formatSetting(setting, column);
    const fixed = (value: string | number | boolean) => onChange({ kind: "fixed", value });
    const typed = (text: string) => {
        if (!plain) onChange(parseSetting(column, text));
        else if (text === "") onChange(null);
        else fixed(kind === "number" && text.trim() !== "" && Number.isFinite(Number(text)) ? Number(text) : text);
    };

    switch (kind) {
        case null:
            return <span className="field-none">{noValueText(column, m)}</span>;
        case "text":
        case "number":
            if (plain)
                return (
                    <DraftInput
                        commitOnUnmount={commitOnUnmount}
                        type={kind === "number" ? "number" : "text"}
                        className={className}
                        aria-label={label}
                        placeholder={placeholder}
                        value={current}
                        onCommit={typed}
                    />
                );
            return (
                <TextValue
                    commitOnUnmount={commitOnUnmount}
                    column={column}
                    numeric={kind === "number"}
                    className={className}
                    label={label}
                    hint={kind === "number" ? m.numberHint : column.type === "memo" ? `${m.multilineHint} ${m.textHint}` : m.textHint}
                    placeholder={placeholder}
                    value={current}
                    onCommit={typed}
                />
            );
        case "date":
            return (
                <DateValue
                    commitOnUnmount={commitOnUnmount}
                    dateOnly={column.type === "datetime" && column.dateOnly}
                    className={className}
                    column={column.displayName}
                    label={label}
                    hint={m.dateHint}
                    placeholder={placeholder}
                    value={current}
                    onCommit={typed}
                />
            );
        case "choices": {
            const chosen = setting?.kind === "fixed" ? splitOptionValues(setting.value).map(Number) : [];
            return (
                <ChoicesValue
                    className={className}
                    label={label}
                    options={column.type === "choices" ? column.options : []}
                    chosen={chosen}
                    text={current === "" ? placeholder : settingText(column, setting, messages)}
                    empty={current === ""}
                    onChange={(values) => (values.length === 0 ? onChange(null) : fixed(values.join(",")))}
                />
            );
        }
        case "image":
            return (
                <Select
                    className={className}
                    label={label}
                    value={current}
                    options={[
                        { value: "", label: placeholder },
                        { value: PICTURE, label: m.samplePicture },
                    ]}
                    onChange={typed}
                />
            );
        case "boolean":
        case "choice": {
            const options = optionsOf(column);
            // A list of options (from a file or an AI) has no place in a drop-down: it is shown as one more entry.
            const several = setting?.kind === "list";
            return (
                <Select
                    className={className}
                    label={label}
                    value={several ? SEVERAL : current}
                    options={[
                        { value: "", label: placeholder },
                        ...(several ? [{ value: SEVERAL, label: m.several(settingText(column, setting, messages)) }] : []),
                        ...options,
                    ]}
                    onChange={(next) => {
                        if (next === SEVERAL) return;
                        if (next === "") onChange(null);
                        else fixed(kind === "boolean" ? next === "true" : Number(next));
                    }}
                />
            );
        }
    }
}
