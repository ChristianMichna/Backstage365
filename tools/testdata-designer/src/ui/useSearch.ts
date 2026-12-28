import { useEffect, useState } from "react";
import { messageOf } from "../core/errors";

/** How long the user has to stop typing before the environment is asked. */
const PAUSE_MS = 250;

/**
 * What the environment finds for a typed text. `text` null asks nothing. While `searching`, `found` is still the answer to an earlier text.
 * `find` has to keep its identity (useCallback): another one is another question.
 */
export function useSearch<T extends object>(text: string | null, find: (text: string) => Promise<T>) {
    const [last, setLast] = useState<{ text: string; find: typeof find; found: T | { error: string } } | null>(null);
    useEffect(() => {
        if (text === null) return;
        let current = true;
        const show = (found: T | { error: string }) => {
            if (current) setLast({ text, find, found });
        };
        const timer = setTimeout(() => void find(text).then(show, (reason: unknown) => show({ error: messageOf(reason) })), text === "" ? 0 : PAUSE_MS);
        return () => {
            current = false;
            clearTimeout(timer);
        };
    }, [text, find]);
    return { found: last?.find === find ? last.found : null, searching: last?.find !== find || last.text !== text };
}
