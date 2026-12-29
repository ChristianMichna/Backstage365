/** Adds a button or a menu. Asks for the kind of command where there is a choice. */
import { useState } from "react";
import type { NewButton } from "../../core/ribbon/commandEditing";
import { dragSource, type Dragged } from "../dragging";
import { useMessages } from "../i18n";
import { Icon } from "./Icon";

export interface Adding {
    /** Null while no button can be added. */
    onAdd: ((wanted: Pick<NewButton, "kind" | "isModern">) => void) | null;
    /** The kinds of commands the user can add. With more than one the button asks. */
    addable: ReadonlyArray<"modern" | "classic">;
    /** Lets the user also drag it to its place. */
    onDrag?: (dragged: Dragged | null) => void;
}

export function AddButton({ kind, addable, onAdd, onDrag }: { kind: NewButton["kind"] } & Adding) {
    const { list: m } = useMessages();
    const [isAsking, setIsAsking] = useState(false);
    const add = (command: Adding["addable"][number]) => {
        setIsAsking(false);
        onAdd?.({ kind, isModern: command === "modern" });
    };
    const [only, ...others] = addable;
    const name = kind === "menu" ? m.addMenu : m.add;
    // Whoever drags it goes without the question. It then is of the usual kind.
    const dragged = onAdd && onDrag ? { label: name, wanted: { kind, isModern: only === "modern" } } : null;
    return (
        <>
            <button
                type="button"
                className="row add"
                disabled={!onAdd}
                {...dragSource(dragged, onDrag)}
                aria-expanded={others.length ? isAsking : undefined}
                onClick={() => (others.length ? setIsAsking(!isAsking) : only && add(only))}
            >
                <Icon name="plus" />
                {name}
            </button>
            {isAsking && (
                <div className="kinds" role="group" aria-label={name}>
                    {addable.map((command) => (
                        <button key={command} type="button" className="kind" onClick={() => add(command)}>
                            <strong>{m.kindsToAdd[command].name}</strong>
                            <span className="hint">{m.kindsToAdd[command].hint}</span>
                        </button>
                    ))}
                </div>
            )}
        </>
    );
}
