import { useEffect, useState, type KeyboardEvent } from "react";
import type { ChoiceOption } from "../../core/metadata";
import { useFloatingList } from "../useFloatingList";
import { FloatingPanel } from "./FloatingPanel";
import { Icon } from "./Icon";

interface ChoicesValueProps {
    className: string;
    label: string;
    options: readonly ChoiceOption[];
    /** The values that are ticked. */
    chosen: readonly number[];
    /** What the closed list shows. */
    text: string;
    /** True while nothing is chosen and `text` says what happens then. */
    empty: boolean;
    onChange: (chosen: number[]) => void;
}

/** The value of a column that takes several options: a dropdown whose options are ticked. It stays open until the user is done. */
export function ChoicesValue({ className, label, options, chosen, text, empty, onChange }: ChoicesValueProps) {
    const [open, setOpen] = useState(false);
    const close = () => setOpen(false);
    const { control: button, list, placement } = useFloatingList<HTMLButtonElement, HTMLDivElement>(open, close);
    const placed = placement !== null;
    useEffect(() => {
        if (open && placed) list.current?.querySelector("input")?.focus({ preventScroll: true });
    }, [open, placed, list]);

    const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
        const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
        if (step === 0) return;
        event.preventDefault();
        const boxes = [...event.currentTarget.querySelectorAll("input")];
        boxes[boxes.indexOf(document.activeElement as HTMLInputElement) + step]?.focus();
    };
    return (
        <>
            <button
                ref={button}
                type="button"
                className={`select-trigger nokey ${className}`}
                aria-label={`${label}: ${text}`}
                title={text}
                aria-haspopup="dialog"
                aria-expanded={open}
                onClick={() => setOpen(!open)}
            >
                <span className={empty ? "select-value unset" : "select-value"}>{text}</span>
                <span className="select-chevron">
                    <Icon name="chevron" size={12} />
                </span>
            </button>
            {open && (
                <FloatingPanel list={list} placement={placement} opener={button} label={label} className="select-menu" onClose={close}>
                    <div role="group" aria-label={label} onKeyDown={onKeyDown}>
                        {options.map((option) => (
                            <label key={option.value} className="select-option tick">
                                <input
                                    type="checkbox"
                                    checked={chosen.includes(option.value)}
                                    onChange={(e) =>
                                        // In the order of the options, whatever the order of the clicks.
                                        onChange(options.map((o) => o.value).filter((v) => (v === option.value ? e.target.checked : chosen.includes(v))))
                                    }
                                />
                                {option.label}
                            </label>
                        ))}
                    </div>
                </FloatingPanel>
            )}
        </>
    );
}
