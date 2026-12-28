import { useEffect, useId, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { messageOf } from "../../core/errors";
import type { ColumnInfo, TableDetail } from "../../core/metadata";
import { MAX_FOUND_VALUES, type FoundValues } from "../../core/run";
import { useMessages } from "../i18n/useMessages";
import { overlayHost } from "../overlayHost";
import { useFloatingList } from "../useFloatingList";

/** Reads the values the records of a table have in a text column, with `text` only the ones that contain it. */
export type FindValues = (table: TableDetail["table"], column: string, text: string) => Promise<FoundValues>;

interface ExistingValueProps {
    table: TableDetail["table"];
    column: ColumnInfo;
    value: string;
    onChange: (value: string | null) => void;
    findValues: FindValues;
}

/** How long the user has to stop typing before the environment is asked. */
const PAUSE_MS = 250;

type Found = ({ of: string } & FoundValues) | { of: string; error: string };

/**
 * The value that finds an existing record, chosen from the records of the environment: the list opens with the first ones, typing
 * searches. A typed value counts as well, because a plan may be meant for another environment.
 */
export function ExistingValue({ table, column, value, onChange, findValues }: ExistingValueProps) {
    const messages = useMessages();
    const m = messages.card;
    const id = useId();
    /** What is being typed; null shows the value of the plan. */
    const [draft, setDraft] = useState<string | null>(null);
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(-1);
    const [found, setFound] = useState<Found | null>(null);
    const [host, setHost] = useState<Element | null>(null);

    const close = () => {
        setOpen(false);
        setActive(-1);
    };
    const { control: input, list, placement } = useFloatingList<HTMLInputElement, HTMLDivElement>(open, close);
    /** What counts when the user is done: the typed text without the spaces around it, or the value as it was. */
    const typed = draft?.trim() ?? value;
    const search = draft === null ? "" : typed;
    const name = column.logicalName;

    useEffect(() => {
        if (!open) return;
        let current = true;
        const show = (next: Found) => {
            if (!current) return;
            setFound(next);
            // The marked entry was one of the list before.
            setActive(-1);
        };
        const ask = () =>
            findValues(table, name, search).then(
                (answer) => show({ of: search, ...answer }),
                (error: unknown) => show({ of: search, error: messageOf(error) }),
            );
        const timer = setTimeout(() => void ask(), search === "" ? 0 : PAUSE_MS);
        return () => {
            current = false;
            clearTimeout(timer);
        };
    }, [open, search, table, name, findValues]);

    useEffect(() => {
        if (open) list.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: "nearest" });
    }, [open, active, list]);

    const show = () => {
        if (open) return;
        setHost(overlayHost(input.current));
        setFound(null);
        setOpen(true);
    };
    const commit = (text: string) => {
        close();
        setDraft(null);
        if (text !== value) onChange(text === "" ? null : text);
    };

    const values = found && "values" in found ? found.values : [];
    const note =
        found === null || found.of !== search
            ? m.valuesLoading
            : "error" in found
              ? m.valuesFailed(found.error)
              : values.length === 0
                ? m.valuesNone(search)
                : found.more
                  ? m.valuesMore(MAX_FOUND_VALUES)
                  : null;

    const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            if (!open) show();
            else setActive(Math.max(0, Math.min(values.length - 1, active + (event.key === "ArrowDown" ? 1 : -1))));
        } else if (event.key === "Enter") commit(values[active] ?? typed);
        else if (event.key === "Escape" && (open || draft !== null)) {
            // Only the typed text and the list go, not the dialog or selection the key would otherwise reach.
            event.stopPropagation();
            setDraft(null);
            close();
        } else return;
        event.preventDefault();
    };

    return (
        <>
            <input
                ref={input}
                type="text"
                role="combobox"
                className="field-input"
                aria-label={messages.fieldValue.valueFor(column.displayName)}
                aria-autocomplete="list"
                aria-expanded={open}
                aria-controls={open ? `${id}-list` : undefined}
                aria-activedescendant={open && active >= 0 ? `${id}-${String(active)}` : undefined}
                placeholder={m.valuesPlaceholder}
                autoComplete="off"
                value={draft ?? value}
                onFocus={(event) => {
                    event.currentTarget.select();
                    show();
                }}
                onClick={show}
                onChange={(event) => {
                    setDraft(event.target.value);
                    setActive(-1);
                    show();
                }}
                onBlur={() => commit(typed)}
                onKeyDown={onKeyDown}
            />
            {open &&
                host &&
                createPortal(
                    <div
                        ref={list}
                        className="select-menu nodrag nowheel"
                        // As wide as the field, because what is found changes while the list is open, and the list is placed only once.
                        style={placement ? { ...placement, width: placement.minWidth } : { visibility: "hidden" }}
                        // Pressing a value must not move the focus off the input, or the blur would commit what is typed first.
                        onMouseDown={(event) => event.preventDefault()}
                    >
                        <ul id={`${id}-list`} role="listbox" aria-label={messages.fieldValue.valueFor(column.displayName)}>
                            {values.map((text, index) => (
                                <li
                                    key={text}
                                    id={`${id}-${String(index)}`}
                                    role="option"
                                    aria-selected={text === value}
                                    data-active={index === active}
                                    className="select-option"
                                    onMouseMove={() => index !== active && setActive(index)}
                                    onClick={() => commit(text)}
                                >
                                    {text}
                                </li>
                            ))}
                        </ul>
                        <p role="status" className="select-note">
                            {note}
                        </p>
                    </div>,
                    host,
                )}
        </>
    );
}
