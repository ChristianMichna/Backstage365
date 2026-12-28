import { useEffect, useRef, useState, type FocusEvent, type InputHTMLAttributes, type TextareaHTMLAttributes } from "react";

interface DraftInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "onBlur" | "onKeyDown"> {
    /** Called when the input loses the focus, after a commit. */
    onLeave?: () => void;
    /**
     * Commits an unfinished draft when the input leaves the page without losing the focus first (React fires no blur
     * then), as a row of a long list does when it is scrolled out of the window. If what the input edits is gone by then,
     * the plan refuses the commit.
     */
    commitOnUnmount?: boolean;
    /** A box that grows with its text and takes line breaks, so Enter commits only in the other boxes. */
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
 * Enter keeps the focus: without one, the next Backspace would delete the selected card.
 * A number is selected when the focus arrives, so typing replaces it.
 * After a commit it always shows what the plan holds, so a refused or corrected value cannot linger.
 */
export function DraftInput({ value, onCommit, onLeave, commitOnUnmount = false, commitWhile, multiline = false, ...rest }: DraftInputProps) {
    const [draft, setDraft] = useState(value);
    /** True from Enter to the next change: the text is finished, so Ctrl+Z is for the plan (see `useUndoShortcuts`). */
    const [taken, setTaken] = useState(false);
    const [shown, setShown] = useState(value);
    if (shown !== value) {
        setShown(value);
        setDraft(value);
    }
    /** Line breaks at the end are left over from finishing with Enter. */
    const commit = (text: string) => onCommit(multiline ? text.replace(/\n+$/, "") : text);
    const latest = useRef({ draft, value, commit, commitOnUnmount, commitWhile });
    useEffect(() => {
        latest.current = { draft, value, commit, commitOnUnmount, commitWhile };
    });
    useEffect(() => {
        if (draft === value || !latest.current.commitWhile?.(draft)) return;
        const timer = setTimeout(() => latest.current.commit(draft), PAUSE_MS);
        return () => clearTimeout(timer);
    }, [draft, value]);
    useEffect(
        () => () => {
            const { draft: unfinished, value: current, commit: commitLatest, commitOnUnmount: wanted } = latest.current;
            if (wanted && unfinished !== current) commitLatest(unfinished);
        },
        [],
    );
    const finish = () => {
        if (draft !== value) commit(draft);
        // A changed value arrives as a new `value` and replaces this on the next render.
        setDraft(value);
    };
    const change = (text: string) => {
        setDraft(text);
        setTaken(false);
    };
    const box = {
        "data-taken": taken ? "" : undefined,
        value: draft,
        onBlur: (e: FocusEvent<HTMLElement>) => {
            // At rest a long text shows how it begins, not where the user stopped typing.
            e.currentTarget.scrollTop = 0;
            finish();
            setTaken(false);
            onLeave?.();
        },
    };
    if (multiline) {
        // Only attributes both kinds of box have are used with `multiline`.
        const shared = rest as TextareaHTMLAttributes<HTMLTextAreaElement>;
        return <textarea {...shared} {...box} rows={1} onChange={(e) => change(e.target.value)} />;
    }
    return (
        <input
            {...rest}
            {...box}
            onChange={(e) => change(e.target.value)}
            onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                finish();
                setTaken(true);
            }}
            onFocus={(e) => {
                rest.onFocus?.(e);
                if (rest.type === "number") e.currentTarget.select();
            }}
        />
    );
}
