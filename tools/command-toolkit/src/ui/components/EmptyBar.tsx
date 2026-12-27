/** Stands where the chains will be, as long as there are none. */
import { useId } from "react";
import { useMessages } from "../i18n";
import { AddButton, type Adding } from "./AddButton";

/** @param canCustomize Whether the user can also change the buttons of Microsoft in this bar. */
export function EmptyBar({ canCustomize, ...adding }: { canCustomize: boolean } & Adding) {
    const { chain: m } = useMessages();
    const title = useId();
    return (
        <section className="empty-bar" aria-labelledby={title}>
            <h2 id={title}>{m.empty}</h2>
            <AddButton kind="button" {...adding} />
            {canCustomize && <p className="hint">{m.emptyHint}</p>}
        </section>
    );
}
