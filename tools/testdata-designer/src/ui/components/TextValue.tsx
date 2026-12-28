import { useMemo, useRef } from "react";
import type { ColumnInfo } from "../../core/metadata";
import { useMessages } from "../i18n/useMessages";
import { suggestionsFor } from "../valueSuggestions";
import { Icon } from "./Icon";
import { MenuButton } from "./MenuButton";
import { ValueBox } from "./ValueBox";

interface TextValueProps {
    column: ColumnInfo;
    className: string;
    label: string;
    /** Says what can be typed besides a plain value. */
    hint: string;
    placeholder: string;
    value: string;
    numeric: boolean;
    onCommit: (text: string) => void;
    commitOnUnmount?: boolean;
}

/** The value of a text or number column: a box to type into, and suggestions for values that differ from record to record. */
export function TextValue({ column, className, label, hint, placeholder, value, numeric, onCommit, commitOnUnmount }: TextValueProps) {
    const { suggestions: m, withShortcut, typeValue } = useMessages().fieldValue;
    const box = useRef<HTMLSpanElement>(null);
    const items = useMemo(
        () =>
            suggestionsFor(column, m).flatMap((group, index) => [
                { id: group.heading, label: group.heading, note: true, separated: index > 0 },
                ...group.suggestions.map(({ text, label: name }) => ({
                    id: text,
                    label: name,
                    detail: text,
                    // Most suggestions are a start: the focus goes to the box, where the numbers or words are changed.
                    onSelect: () => {
                        onCommit(text);
                        box.current?.querySelector<HTMLElement>("input, textarea")?.focus();
                    },
                })),
            ]),
        [column, m, onCommit],
    );
    return (
        <ValueBox
            ref={box}
            className={className}
            label={label}
            hint={hint}
            placeholder={placeholder}
            typing={typeValue}
            value={value}
            multiline={column.type === "memo"}
            numeric={numeric}
            onCommit={onCommit}
            commitOnUnmount={commitOnUnmount}
        >
            <MenuButton
                label={m.open(column.displayName)}
                title={withShortcut(m.open(column.displayName))}
                items={items}
                className="value-more"
                align="end"
                inField
            >
                <Icon name="bulb" size={14} />
            </MenuButton>
        </ValueBox>
    );
}
