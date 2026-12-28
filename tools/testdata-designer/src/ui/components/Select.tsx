import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { overlayHost } from "../overlayHost";
import { useFloatingList } from "../useFloatingList";
import { Icon } from "./Icon";

interface SelectOption {
    value: string;
    label: string;
}

interface SelectProps {
    /** The accessible name of the dropdown, also the name of its list. */
    label: string;
    value: string;
    options: SelectOption[];
    onChange: (value: string) => void;
    /** The letter a press of the button searches for, for a list that is opened by typing. */
    firstLetter?: string;
    /** Called when the list closes, whether or not something was chosen. */
    onClose?: () => void;
    /** Classes of the closed dropdown; the callers size and frame it. */
    className?: string;
}

/** Longest pause between two key presses that still count as one search word. */
const TYPE_AHEAD_MS = 700;
/** Entries PageUp and PageDown move by. */
const PAGE = 10;

/**
 * The tool's own dropdown (a "select-only combobox"): the browser's native menu ignores the theme and opens
 * in system colours, so the list is drawn here. The button keeps the focus while the list is open and points
 * at the active option; the list is drawn in the themed app (not the bare page; in the dialog under an open modal one, see
 * `useFloatingList` for its place).
 */
export function Select({ label, value, options, onChange, firstLetter = "", onClose, className = "" }: SelectProps) {
    const id = useId();
    const search = useRef({ text: "", at: 0 });
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(0);
    /** Where the list is drawn (see `overlayHost`), found when it opens. */
    const [host, setHost] = useState<Element | null>(null);
    const close = () => {
        search.current = { text: "", at: 0 };
        setOpen(false);
        if (open) onClose?.();
    };
    const { control: button, list, placement } = useFloatingList<HTMLButtonElement, HTMLUListElement>(open, close);
    const selectedIndex = Math.max(
        0,
        options.findIndex((o) => o.value === value),
    );
    /** The highlighted entry, kept inside the list should the options change while it is open. */
    const current = Math.min(active, options.length - 1);
    const optionId = (index: number) => `${id}-option-${index}`;

    const show = (index: number) => {
        setActive(index);
        setHost(overlayHost(button.current));
        setOpen(true);
    };
    const choose = (index: number) => {
        const option = options[index];
        if (option && option.value !== value) onChange(option.value);
        close();
    };

    useEffect(() => {
        if (open) list.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: "nearest" });
    }, [open, current, list]);

    const typeAhead = (key: string) => {
        const fresh = Date.now() - search.current.at > TYPE_AHEAD_MS;
        const text = (fresh ? "" : search.current.text) + key.toLowerCase();
        search.current = { text, at: Date.now() };
        // The same letter again steps through the entries that start with it; a longer word narrows the current one.
        const repeated = text.replaceAll(text.slice(0, 1), "") === "";
        const word = repeated ? text.slice(0, 1) : text;
        const from = (open ? current : selectedIndex) + (repeated ? 1 : 0);
        const hit = options.map((_, i) => (from + i) % options.length).find((i) => options[i]?.label.toLowerCase().startsWith(word));
        if (hit !== undefined) show(hit);
    };

    const onPress = () => {
        if (open) {
            close();
            return;
        }
        show(selectedIndex);
        if (firstLetter !== "") typeAhead(firstLetter);
    };
    const onKeyDown = (event: KeyboardEvent) => {
        if (event.ctrlKey || event.metaKey || (event.altKey && !event.key.startsWith("Arrow"))) return;
        const last = options.length - 1;
        if (event.key.length !== 1) search.current = { text: "", at: 0 };
        switch (event.key) {
            case "ArrowDown":
                show(open ? Math.min(last, current + 1) : selectedIndex);
                break;
            case "ArrowUp":
                show(open ? Math.max(0, current - 1) : selectedIndex);
                break;
            case "PageDown":
                show(open ? Math.min(last, current + PAGE) : selectedIndex);
                break;
            case "PageUp":
                show(open ? Math.max(0, current - PAGE) : selectedIndex);
                break;
            case "Home":
                show(0);
                break;
            case "End":
                show(last);
                break;
            case " ":
                // Inside a word being typed the space belongs to the search.
                if (open && search.current.text !== "" && Date.now() - search.current.at <= TYPE_AHEAD_MS) typeAhead(" ");
                else if (open) choose(current);
                else show(selectedIndex);
                break;
            case "Enter":
                if (open) choose(current);
                else show(selectedIndex);
                break;
            case "Escape":
                if (!open) return;
                // Only the menu closes, not the dialog or selection the key would otherwise reach.
                event.stopPropagation();
                close();
                break;
            case "Tab":
                close();
                return;
            default:
                if (event.key.length !== 1) return;
                typeAhead(event.key);
        }
        event.preventDefault();
    };

    return (
        <>
            <button
                ref={button}
                type="button"
                role="combobox"
                // "nokey": React Flow ignores keys typed into inputs and selects; without it Backspace here would delete the card.
                className={`select-trigger nokey ${className}`}
                aria-label={label}
                aria-haspopup="listbox"
                aria-expanded={open}
                aria-controls={open ? `${id}-list` : undefined}
                aria-activedescendant={open ? optionId(current) : undefined}
                onClick={onPress}
                onKeyDown={onKeyDown}
                onBlur={close}
            >
                <span className={value === "" ? "select-value unset" : "select-value"}>{options[selectedIndex]?.label ?? ""}</span>
                <span className="select-chevron">
                    <Icon name="chevron" size={12} />
                </span>
            </button>
            {open &&
                host &&
                createPortal(
                    <ul
                        ref={list}
                        id={`${id}-list`}
                        role="listbox"
                        aria-label={label}
                        className="select-menu nodrag nowheel"
                        style={placement ?? { visibility: "hidden" }}
                        // Pressing an option must not move the focus off the button, or the blur would close the list first.
                        onMouseDown={(event) => event.preventDefault()}
                    >
                        {options.map((option, index) => (
                            <li
                                key={option.value}
                                id={optionId(index)}
                                role="option"
                                aria-selected={index === selectedIndex}
                                data-active={index === current}
                                className="select-option"
                                onMouseMove={() => index !== current && setActive(index)}
                                onClick={() => choose(index)}
                            >
                                {option.label}
                            </li>
                        ))}
                    </ul>,
                    host,
                )}
        </>
    );
}
