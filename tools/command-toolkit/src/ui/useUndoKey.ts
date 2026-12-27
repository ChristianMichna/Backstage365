import { useEffect, useEffectEvent, type RefObject } from "react";

/** Runs for Ctrl+Z (Cmd+Z on a Mac) while a part of the window is there. A text field undoes its own letters. */
export function useUndoKey(part: RefObject<HTMLElement | null>, run: () => void) {
    const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
        const { key, target, ctrlKey, metaKey, shiftKey, altKey, repeat, defaultPrevented } = event;
        if (key.toLowerCase() !== "z" || !(ctrlKey || metaKey) || shiftKey || altKey || defaultPrevented) return;
        if (!part.current || part.current.closest("[hidden]") || (target instanceof Element && target.closest("input, textarea, select"))) return;
        event.preventDefault();
        // There is no way forward again, so a key held down too long must not take back everything.
        if (!repeat) run();
    });
    useEffect(() => {
        document.addEventListener("keydown", onKeyDown);
        return () => document.removeEventListener("keydown", onKeyDown);
    }, []);
}
