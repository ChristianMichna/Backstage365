import { useId, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { DraftInput } from "./DraftInput";

interface ValueBoxProps {
    ref?: RefObject<HTMLSpanElement | null>;
    className: string;
    label: string;
    /** Says what can be typed besides a plain value. */
    hint: string;
    /** What happens while the box is empty. */
    placeholder: string;
    /** Takes its place while the user is in the box: what to type. */
    typing: string;
    value: string;
    multiline?: boolean;
    /** Brings up the keys for numbers on a touch screen. */
    numeric?: boolean;
    onCommit: (text: string) => void;
    commitOnUnmount?: boolean;
    /** The button at the end of the box, with the class `value-more`, and what it opens. */
    children: ReactNode;
}

/**
 * A box to type a value into, with a button that helps with it. The button is no tab stop, so Tab goes from value to value;
 * Alt and the down arrow open it from the box, as in a combo box.
 */
export function ValueBox({ ref, className, label, hint, placeholder, typing, value, multiline, numeric, onCommit, commitOnUnmount, children }: ValueBoxProps) {
    const hintId = useId();
    const [entered, setEntered] = useState(false);
    const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
        const { currentTarget: box, target } = event;
        // React also reports the keys of the open calendar here, which is drawn elsewhere.
        if (!event.altKey || event.key !== "ArrowDown" || !(target instanceof HTMLElement) || !box.contains(target)) return;
        event.preventDefault();
        // Takes what was typed first, so a calendar opens on it.
        target.blur();
        box.querySelector<HTMLElement>(".value-more")?.click();
    };
    return (
        <span ref={ref} className={`${className} value-box`} onKeyDown={onKeyDown}>
            <DraftInput
                commitOnUnmount={commitOnUnmount}
                multiline={multiline}
                // A long text scrolls instead of zooming the canvas.
                className={multiline ? "nowheel" : undefined}
                type="text"
                inputMode={numeric ? "decimal" : undefined}
                aria-label={label}
                aria-describedby={hintId}
                title={hint}
                placeholder={entered ? typing : placeholder}
                onFocus={() => setEntered(true)}
                onLeave={() => setEntered(false)}
                value={value}
                onCommit={onCommit}
            />
            <span id={hintId} className="visually-hidden">
                {hint}
            </span>
            {children}
        </span>
    );
}
