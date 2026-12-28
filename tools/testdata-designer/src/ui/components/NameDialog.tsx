import { useImperativeHandle, useRef, useState, type RefObject } from "react";
import type { PlanStore } from "../../app/planStore";
import { useMessages } from "../i18n/useMessages";
import { Icon } from "./Icon";

/** Saves the plan with `save`, after asking for a name if it has none yet. False when the user cancelled or saving failed. */
export type SaveNamed = (save: () => Promise<boolean>) => Promise<boolean>;

/** The question for the name of a plan that is saved for the first time. Every way to save goes through `saveNamedRef`, so that no plan is kept without a name. */
export function NameDialog({ plan, saveNamedRef }: { plan: PlanStore; saveNamedRef: RefObject<SaveNamed | null> }) {
    const m = useMessages();
    const dialog = useRef<HTMLDialogElement>(null);
    const input = useRef<HTMLInputElement>(null);
    const answered = useRef<((named: boolean) => void) | null>(null);
    /** Said after "Save" without a name, until something is typed. */
    const [missing, setMissing] = useState(false);

    const ask = () =>
        new Promise<boolean>((resolve) => {
            answered.current = resolve;
            if (input.current) input.current.value = "";
            setMissing(false);
            dialog.current?.showModal();
        });
    useImperativeHandle(saveNamedRef, () => async (save) => (plan.getState().hasName() || (await ask())) && save());

    const submit = () => {
        const name = input.current?.value.trim() ?? "";
        if (name === "") {
            setMissing(true);
            input.current?.focus();
            return;
        }
        plan.getState().rename(name);
        dialog.current?.close("named");
    };

    return (
        <dialog
            ref={dialog}
            className="confirm"
            aria-labelledby="save-name-title"
            onKeyDown={(e) => {
                // Who opened the question with Ctrl+S answers it with Ctrl+S; the window must not hear it as a second wish to save.
                if (!(e.ctrlKey || e.metaKey) || e.altKey || e.repeat || e.key.toLowerCase() !== "s") return;
                e.preventDefault();
                submit();
            }}
            onClose={(e) => {
                const named = e.currentTarget.returnValue === "named";
                e.currentTarget.returnValue = "";
                answered.current?.(named);
            }}
        >
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    submit();
                }}
            >
                <h1 id="save-name-title">{m.planBar.nameTitle}</h1>
                <p>{m.planBar.nameBody}</p>
                <input
                    ref={input}
                    className="field-input confirm-name"
                    aria-labelledby="save-name-title"
                    aria-invalid={missing}
                    aria-describedby={missing ? "save-name-missing" : undefined}
                    autoComplete="off"
                    onChange={() => setMissing(false)}
                />
                {missing && (
                    <p id="save-name-missing" role="alert" className="confirm-name-missing">
                        <Icon name="alert" size={14} />
                        {m.planBar.nameMissing}
                    </p>
                )}
                <div className="confirm-actions">
                    <button type="button" className="btn" onClick={() => dialog.current?.close()}>
                        {m.library.cancel}
                    </button>
                    <button type="submit" className="btn primary">
                        {m.planBar.save}
                    </button>
                </div>
            </form>
        </dialog>
    );
}
