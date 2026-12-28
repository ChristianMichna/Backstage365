import { useEffect, useRef, useState, type InputHTMLAttributes, type KeyboardEvent, type TextareaHTMLAttributes } from "react";

interface DraftInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "onBlur" | "onKeyDown"> {
    /** Called when the input loses the focus, after a commit. */
    onLeave?: () => void;
    /**
     * Commits an unfinished draft when the input leaves the page without losing the focus first (React fires no blur
     * then), as a row of a long list does when it is scrolled out of the window. If what the input edits is gone by then,
     * the plan refuses the commit.
     */
    commitOnUnmount?: boolean;
    /** A box that grows with its text and takes line breaks with Shift+Enter; Enter alone still commits, as in every other field. */
    multiline?: boolean;
    /** What the plan holds now. */
    value: string;
    /**
     * Drafts this accepts are committed after a short pause already, while the input keeps the focus, so the rest of the window
     * shows them. The pause keeps "12" from passing through 1. Any other draft waits for blur or Enter.
     */
    commitWhile?: (text: string) => boolean;
    /** Called with the finished draft when it differs from `value`. */
    onCommit: (text: string) => void;
}

/** How long the user has to stop typing before a draft counts as finished. */
const PAUSE_MS = 400;

/**
 * An input that edits a draft and commits on blur or Enter (or after a pause, see `commitWhile`), so typing "12" never passes through 1.
 * A number is selected when the focus arrives, so typing replaces it.
 * After a commit it always shows what the plan holds, so a refused or corrected value cannot linger.
 */
export function DraftInput({ value, onCommit, onLeave, commitOnUnmount = false, commitWhile, multiline = false, ...rest }: DraftInputProps) {
    const [draft, setDraft] = useState(value);
    const [shown, setShown] = useState(value);
    if (shown !== value) {
        setShown(value);
        setDraft(value);
    }
    const latest = useRef({ draft, value, onCommit, commitOnUnmount, commitWhile });
    useEffect(() => {
        latest.current = { draft, value, onCommit, commitOnUnmount, commitWhile };
    });
    useEffect(() => {
        if (draft === value || !latest.current.commitWhile?.(draft)) return;
        const timer = setTimeout(() => latest.current.onCommit(draft), PAUSE_MS);
        return () => clearTimeout(timer);
    }, [draft, value]);
    useEffect(
        () => () => {
            const { draft: unfinished, value: current, onCommit: commit, commitOnUnmount: wanted } = latest.current;
            if (wanted && unfinished !== current) commit(unfinished);
        },
        [],
    );
    const box = {
        value: draft,
        onBlur: () => {
            if (draft !== value) onCommit(draft);
            // A changed value arrives as a new `value` and replaces this on the next render.
            setDraft(value);
            onLeave?.();
        },
        onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
            if (e.key !== "Enter" || (multiline && e.shiftKey)) return;
            if (multiline) e.preventDefault();
            e.currentTarget.blur();
        },
    };
    if (multiline) {
        // Only attributes both kinds of box have are used with `multiline`.
        const shared = rest as TextareaHTMLAttributes<HTMLTextAreaElement>;
        return (
            <textarea
                {...shared}
                {...box}
                rows={1}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={(e) => {
                    // At rest it shows how the text begins, not where the user stopped typing.
                    e.currentTarget.scrollTop = 0;
                    box.onBlur();
                }}
            />
        );
    }
    return (
        <input
            {...rest}
            {...box}
            onChange={(e) => setDraft(e.target.value)}
            onFocus={(e) => {
                rest.onFocus?.(e);
                if (rest.type === "number") e.currentTarget.select();
            }}
        />
    );
}
