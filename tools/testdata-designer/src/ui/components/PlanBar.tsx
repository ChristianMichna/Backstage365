import { useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { useStore } from "zustand";
import { isScale, MANY_RECORDS_WARNING_THRESHOLD, MAX_SCALE, planWarnings, totalRecords, type Scenario } from "../../core/plan";
import { Icon } from "./Icon";
import type { DeriveStore } from "../../app/deriveStore";
import type { LibraryStore } from "../../app/libraryStore";
import type { TableDetails } from "../../app/tableDetails";
import type { TableSummary } from "../../core/metadata";
import type { PlanStore } from "../../app/planStore";
import { CODE_LANGUAGES, type CodeLanguage } from "../../core/export";
import { diagramFile, type DiagramKind } from "../diagramExport";
import { useMessages } from "../i18n/useMessages";
import { planBarTier } from "../../app/responsive";
import { useElementSize } from "../useElementSize";
import { useUnsavedChanges } from "../useUnsavedChanges";
import { DeriveDialog } from "./DeriveDialog";
import { DraftInput } from "./DraftInput";
import type { PlanStarters } from "./EmptyPlan";
import { MenuButton } from "./MenuButton";
import type { MenuItem } from "./MenuList";
import type { Clipboard } from "../../core/ports";

/** How long the note stays that the code was copied. */
const COPIED_NOTE_MS = 4000;

/**
 * The row under the header: collection name, plan size, save, import, derive and export. It adapts to the room it has (its
 * own width, not the window's): with less room the numbers become icons and import, derive and export move into the File
 * menu; with very little the Save button is an icon too. The name, the numbers and Save never get cut off or hidden.
 */
export function PlanBar({
    store,
    library,
    derive,
    details,
    catalog,
    displayName,
    clipboard,
    startersRef,
    saveRef,
}: {
    store: PlanStore;
    library: LibraryStore;
    derive: DeriveStore;
    details: TableDetails;
    catalog: readonly TableSummary[];
    displayName: (table: string) => string;
    clipboard: Clipboard;
    /** Filled with the ways to start a plan that live here, so the empty canvas can offer them too. */
    startersRef: RefObject<PlanStarters | null>;
    /** Filled with what saves the plan, for the keyboard and the command palette: it may have to ask for a name first. */
    saveRef: RefObject<(() => void) | null>;
}) {
    const m = useMessages();
    const name = useStore(store, (s) => s.name);
    const scenario = useStore(store, (s) => s.scenario);
    const cards = scenario.nodes.length;
    const links = scenario.edges.length;
    const records = useMemo(() => totalRecords(scenario), [scenario]);
    const tooMany = useMemo(() => planWarnings(scenario).length > 0, [scenario]);
    const problem = useStore(store, (s) => s.problem);
    const libraryProblem = useStore(library, (s) => s.problem);
    const unsaved = useUnsavedChanges(library, store);
    const actions = store.getState();
    const dialog = useRef<HTMLDialogElement>(null);
    const cancel = useRef<HTMLButtonElement>(null);
    const bar = useRef<HTMLDivElement>(null);
    const tier = planBarTier(useElementSize(bar)?.width ?? null);
    const sizeText = m.planBar.size(cards, links, records);
    const showDerive = useRef<(() => void) | null>(null);
    // The note that the code is on the clipboard goes away by itself, and with the next change of the plan.
    const [copiedFor, setCopiedFor] = useState<Scenario | null>(null);
    useEffect(() => {
        if (!copiedFor) return;
        const timer = setTimeout(() => setCopiedFor(null), COPIED_NOTE_MS);
        return () => clearTimeout(timer);
    }, [copiedFor]);
    const saveDiagram = (kind: DiagramKind) => {
        const { name: planName, scenario: current, tables } = store.getState();
        const file = diagramFile(kind, { name: planName, scenario: current, tables }, displayName, m.planBar.diagram);
        void actions.exportText(file.fileName, file.text);
    };
    const copyCode = async (language: CodeLanguage) => {
        // The note belongs to the plan that was copied, even when the plan changes while the clipboard works.
        const copied = store.getState().scenario;
        if (await actions.exportCode(language, clipboard)) setCopiedFor(copied);
    };
    const codeItems = CODE_LANGUAGES.map((language) => ({
        id: `code-${language}`,
        label: m.planBar.code[language],
        onSelect: () => void copyCode(language),
    }));
    const diagramItems = (["svg", "mermaid", "text"] as const).map((kind) => ({
        id: `diagram-${kind}`,
        label: m.planBar.diagram[kind],
        onSelect: () => saveDiagram(kind),
    }));
    /** The first entry of a group gets a line above it. */
    const withLineAbove = (items: MenuItem[]) => items.map((item, index) => (index === 0 ? { ...item, separated: true } : item));
    /** The export menu: the collection file first, the diagram after a line. */
    const exportItems: MenuItem[] = [
        { id: "export", label: m.planBar.exportCollection, onSelect: () => void actions.exportCollection() },
        ...withLineAbove(diagramItems),
    ];

    const nameDialog = useRef<HTMLDialogElement>(null);
    const newName = useRef<HTMLInputElement>(null);
    /** Said after "Save" in the dialog without a name, until something is typed. */
    const [nameMissing, setNameMissing] = useState(false);
    const save = () => {
        const { name: current, source } = store.getState();
        if (source !== null || current !== m.defaults.collection) {
            void library.getState().saveCurrent();
            return;
        }
        if (newName.current) newName.current.value = "";
        setNameMissing(false);
        nameDialog.current?.showModal();
    };
    useImperativeHandle(saveRef, () => save);

    // An import replaces the plan on the canvas, so it asks first when that plan has unsaved changes.
    const startImport = () => {
        if (!unsaved) {
            void actions.importCollection();
            return;
        }
        dialog.current?.showModal();
        cancel.current?.focus();
    };
    useImperativeHandle(startersRef, () => ({ derive: () => showDerive.current?.(), importFile: startImport }));

    return (
        <div ref={bar} className="planbar" role="region" aria-label={m.planBar.label} data-tier={tier}>
            <DraftInput className="planbar-name" aria-label={m.planBar.nameLabel} title={name} value={name} onCommit={(text) => actions.rename(text)} />
            <label className="planbar-scale" title={m.planBar.scaleLabel}>
                <span aria-hidden="true">
                    <span className="planbar-scale-word">{m.planBar.scaleWord} </span>×
                </span>
                <DraftInput
                    type="number"
                    min={1}
                    max={MAX_SCALE}
                    aria-label={m.planBar.scaleLabel}
                    value={String(scenario.scale ?? 1)}
                    commitWhile={(text) => isScale(Number(text))}
                    onCommit={(text) => actions.setScale(Number(text))}
                />
            </label>
            <button
                type="button"
                className="planbar-edge"
                aria-pressed={scenario.edgeCases === true}
                title={m.planBar.edgeCasesTitle}
                onClick={() => actions.setEdgeCases(scenario.edgeCases !== true)}
            >
                {m.planBar.edgeCases}
            </button>
            {/* More records than the warning limit: the numbers get a warning icon, a tooltip and a hidden "Warning" for screen readers, so colour is not the only sign. */}
            <span
                className={tooMany ? "planbar-size warn" : "planbar-size"}
                title={tooMany ? m.planBar.manyRecordsTitle(records, MANY_RECORDS_WARNING_THRESHOLD) : undefined}
            >
                {tooMany && (
                    <>
                        <Icon name="alert" size={14} />
                        <span className="visually-hidden">{m.planBar.warning}: </span>
                    </>
                )}
                {tier === "full" ? (
                    sizeText
                ) : (
                    <>
                        {/* The sentence stays for screen readers; sighted users get icons, each with its words as tooltip. */}
                        <span className="visually-hidden">{sizeText}</span>
                        <span className="planbar-counts" aria-hidden="true">
                            {tier === "compact" && <Count icon="cards" value={cards} title={m.planBar.cardCount(cards)} />}
                            {tier === "compact" && <Count icon="link" value={links} title={m.planBar.linkCount(links)} />}
                            <span className="planbar-count">{m.planBar.recordCount(records)}</span>
                        </span>
                    </>
                )}
            </span>
            {/* A dot keeps the numbers beside it readable at any width; the words stay for screen readers and the tooltip. */}
            {unsaved && (
                <span className="planbar-unsaved" title={m.planBar.unsaved}>
                    <span className="planbar-unsaved-dot" aria-hidden="true" />
                    <span className="visually-hidden">{m.planBar.unsaved}</span>
                </span>
            )}
            <div className="planbar-messages">
                {libraryProblem && (
                    <Problem onDismiss={() => library.getState().dismissProblem()}>{m.library.problems[libraryProblem.code](libraryProblem.detail)}</Problem>
                )}
                {copiedFor === scenario && !problem && (
                    <p className="planbar-message" role="status">
                        {m.planBar.code.copied}
                    </p>
                )}
                {problem && (
                    <Problem onDismiss={() => actions.dismissProblem()}>
                        {m.planProblems[problem.code]}
                        {problem.detail && <code className="planbar-detail">{problem.detail}</code>}
                    </Problem>
                )}
            </div>
            <div className="planbar-actions">
                <button
                    type="button"
                    className="btn"
                    aria-label={tier === "minimal" ? m.planBar.save : undefined}
                    title={tier === "minimal" ? m.planBar.save : undefined}
                    onClick={save}
                >
                    {tier !== "full" && <Icon name="save" size={14} />}
                    {tier !== "minimal" && m.planBar.save}
                </button>
                {tier === "full" ? (
                    <>
                        <button type="button" className="btn" onClick={startImport}>
                            {m.planBar.import}
                        </button>
                        <button type="button" className="btn" onClick={() => showDerive.current?.()}>
                            {m.derive.open}
                        </button>
                        <MenuButton label={m.planBar.export} className="btn planbar-file" align="end" items={exportItems}>
                            {m.planBar.export}
                            <span className="menu-chevron">
                                <Icon name="chevron" size={12} />
                            </span>
                        </MenuButton>
                        <MenuButton label={m.planBar.code.menu} title={m.planBar.code.tooltip} className="btn planbar-file" align="end" items={codeItems}>
                            <Icon name="copy" size={14} />
                            {m.planBar.code.menu}
                            <span className="menu-chevron">
                                <Icon name="chevron" size={12} />
                            </span>
                        </MenuButton>
                    </>
                ) : (
                    <MenuButton
                        label={m.planBar.file}
                        className="btn planbar-file"
                        align="end"
                        items={[
                            { id: "import", label: m.planBar.import, onSelect: startImport },
                            { id: "derive", label: m.derive.open, onSelect: () => showDerive.current?.() },
                            ...exportItems,
                            ...withLineAbove(codeItems),
                            { id: "size", label: sizeText, note: true, separated: true },
                        ]}
                    >
                        {tier === "compact" ? (
                            <>
                                <Icon name="file" size={14} />
                                {m.planBar.file}
                                <span className="menu-chevron">
                                    <Icon name="chevron" size={12} />
                                </span>
                            </>
                        ) : (
                            <Icon name="more" size={16} />
                        )}
                    </MenuButton>
                )}
            </div>
            <DeriveDialog derive={derive} details={details} catalog={catalog} unsaved={unsaved} showRef={showDerive} />
            <dialog ref={nameDialog} className="confirm" aria-labelledby="save-name-title">
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        const typed = newName.current?.value.trim() ?? "";
                        if (typed === "") {
                            setNameMissing(true);
                            newName.current?.focus();
                            return;
                        }
                        nameDialog.current?.close();
                        actions.rename(typed);
                        void library.getState().saveCurrent();
                    }}
                >
                    <h1 id="save-name-title">{m.planBar.nameTitle}</h1>
                    <p>{m.planBar.nameBody}</p>
                    <input
                        ref={newName}
                        className="field-input confirm-name"
                        aria-labelledby="save-name-title"
                        aria-invalid={nameMissing}
                        aria-describedby={nameMissing ? "save-name-missing" : undefined}
                        autoComplete="off"
                        onChange={() => setNameMissing(false)}
                    />
                    {nameMissing && (
                        <p id="save-name-missing" role="alert" className="confirm-name-missing">
                            <Icon name="alert" size={14} />
                            {m.planBar.nameMissing}
                        </p>
                    )}
                    <div className="confirm-actions">
                        <button type="button" className="btn" onClick={() => nameDialog.current?.close()}>
                            {m.library.cancel}
                        </button>
                        <button type="submit" className="btn primary">
                            {m.planBar.save}
                        </button>
                    </div>
                </form>
            </dialog>
            <dialog
                ref={dialog}
                className="confirm"
                aria-labelledby="import-confirm-title"
                onClose={() => {
                    const choice = dialog.current?.returnValue;
                    if (dialog.current) dialog.current.returnValue = "";
                    if (choice === "import") void actions.importCollection();
                    // Saving can fail (the library is full); the plan is then still the user's, so nothing is imported over it.
                    else if (choice === "save")
                        void library
                            .getState()
                            .saveCurrent()
                            .then(async (saved) => {
                                if (saved) await actions.importCollection();
                            });
                }}
            >
                <h1 id="import-confirm-title">{m.planBar.importTitle}</h1>
                <p>{m.planBar.importBody}</p>
                <div className="confirm-actions">
                    <button ref={cancel} type="button" className="btn" onClick={() => dialog.current?.close("")}>
                        {m.library.cancel}
                    </button>
                    <button type="button" className="btn" onClick={() => dialog.current?.close("import")}>
                        {m.planBar.importDiscard}
                    </button>
                    <button type="button" className="btn primary" onClick={() => dialog.current?.close("save")}>
                        {m.planBar.saveAndImport}
                    </button>
                </div>
            </dialog>
        </div>
    );
}

/** One plan number as an icon and the value; the icon's words are the tooltip. */
function Count({ icon, value, title }: { icon: "cards" | "link"; value: number; title: string }) {
    return (
        <span className="planbar-count" title={title}>
            <Icon name={icon} size={14} />
            {value}
        </span>
    );
}

/** Something was refused or failed: said until it is out of date or the user closes it. */
function Problem({ onDismiss, children }: { onDismiss: () => void; children: ReactNode }) {
    const label = useMessages().planBar.dismiss;
    return (
        <div className="planbar-message dismissable">
            <p role="alert">{children}</p>
            <button type="button" className="icon-btn" aria-label={label} title={label} onClick={onDismiss}>
                <Icon name="close" size={12} />
            </button>
        </div>
    );
}
