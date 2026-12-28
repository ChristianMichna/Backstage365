import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useStore } from "zustand";
import type { RunStore } from "../../app/runStore";
import type { EnvironmentInfo } from "../../core/ports";
import { useMessages } from "../i18n/useMessages";
import { Icon } from "./Icon";

interface ContinueRunProps {
    run: RunStore;
    /** Named in the confirmation. The window has only one, so it is the one the run started in. */
    environment: EnvironmentInfo | null;
    /** Card labels by node id. */
    labels: Record<string, string>;
}

/**
 * "Continue run" for a run that was aborted, interrupted or had failed records, with a confirmation like the run's own:
 * it names the environment, and Cancel has the focus. Nothing is shown when the run is complete.
 */
export function ContinueRun({ run, environment, labels }: ContinueRunProps) {
    const m = useMessages().run;
    const resumable = useStore(run, (s) => s.status === "finished" && s.resumable);
    const missing = useStore(run, (s) => s.total - s.created);
    const dialog = useRef<HTMLDialogElement>(null);
    const cancel = useRef<HTMLButtonElement>(null);
    // The content exists only while the dialog is open, so the closed dialog adds no hidden text to the page.
    const [open, setOpen] = useState(false);
    const runAs = useStore(run, (s) => s.runAs);
    if (!resumable) return null;

    const openDialog = () => {
        flushSync(() => setOpen(true));
        dialog.current?.showModal();
        cancel.current?.focus();
    };
    const onClose = () => {
        setOpen(false);
        const confirmed = dialog.current?.returnValue === "continue";
        if (dialog.current) dialog.current.returnValue = "";
        if (confirmed) void run.getState().resume();
    };
    const [before, after] = m.continueBody(missing);
    // The plan cannot change while the dialog is open.
    const { corrected, problems } = open ? run.getState().continuation() : { corrected: [], problems: 0 };
    return (
        <>
            <button type="button" className="btn" onClick={openDialog}>
                {m.continueRun}
            </button>
            <dialog ref={dialog} className="confirm" aria-labelledby="run-continue-title" onClose={onClose}>
                {open && (
                    <>
                        <h1 id="run-continue-title">{m.continueTitle}</h1>
                        <p>
                            {before}
                            <strong>{environment?.name ?? m.blocked.notConnected}</strong>
                            {runAs && ` ${m.asUser(runAs)}`}
                            {after}
                        </p>
                        {corrected.length > 0 && <p>{m.continueCorrected(corrected.map((id) => labels[id] ?? id).join(", "))}</p>}
                        {problems > 0 && (
                            <p className="confirm-warning blocks" role="alert">
                                <Icon name="alert" size={14} />
                                <span>{m.continueProblems(problems)}</span>
                            </p>
                        )}
                        <p className="confirm-hint">{m.continueHint}</p>
                        <div className="confirm-actions">
                            <button ref={cancel} type="button" className="btn" onClick={() => dialog.current?.close("")}>
                                {m.cancel}
                            </button>
                            <button
                                type="button"
                                className="btn primary"
                                disabled={environment === null || problems > 0}
                                onClick={() => dialog.current?.close("continue")}
                            >
                                {m.continueConfirm}
                            </button>
                        </div>
                    </>
                )}
            </dialog>
        </>
    );
}
