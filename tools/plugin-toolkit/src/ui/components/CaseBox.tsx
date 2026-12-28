/** Saves the inputs in view as a test case, or tells of the one they belong to. */
import { useId, useState } from "react";
import type { CaseState } from "../../app/caseStore";
import type { TestCase } from "../../core/cases";
import { differencesOf, isIncomplete, type Outcome } from "../../core/outcome";
import { tellOutcome, type KnownCase } from "../cases";
import { useMessages } from "../i18n";
import { Icon } from "./Icon";
import { RemoveCase } from "./RemoveCase";
import { answerFrom, expectedOf, isComplete, WantedFields, withResult } from "./WantedFields";

interface Props {
    store: CaseState;
    /** What there is to save. Null while the inputs are not complete. */
    order: Pick<TestCase, "of" | "inputs" | "record"> | null;
    /** Of these inputs with the build in view, if they have run. */
    outcome: Outcome | null;
    /** The case with these inputs, or the one the user has opened and changed since. */
    known: KnownCase | null;
    isChanged: boolean;
    names: string[];
    /** Opens the recording behind the outcome, when there is one that is not in view. */
    onShowRun: (() => void) | null;
}

interface CaseFormProps extends Pick<Props, "outcome" | "names"> {
    /** The one to change. Null for a new one. */
    testCase: TestCase | null;
    /** False when that did not work. */
    onSave: (entered: Pick<TestCase, "name" | "expected">) => Promise<boolean>;
    onDone: () => void;
}

/** The name of a case, and what should come out of it. */
function CaseForm({ testCase, outcome, names, onSave, onDone }: CaseFormProps) {
    const { cases: m } = useMessages();
    const [name, setName] = useState(testCase?.name ?? "");
    const [entered, setAnswer] = useState(() => answerFrom(outcome, testCase?.expected));
    const answer = withResult(entered, outcome);
    if (answer !== entered) setAnswer(answer);
    const [isChecked, setChecked] = useState(false);
    const id = useId();
    const isTaken = name.trim() !== testCase?.name && names.includes(name.trim());
    return (
        <form
            className="stack"
            noValidate
            onSubmit={(event) => {
                event.preventDefault();
                setChecked(true);
                if (!name.trim() || isTaken || !isComplete(answer)) return;
                void onSave({ name: name.trim(), expected: expectedOf(answer) }).then((isSaved) => isSaved && onDone());
            }}
        >
            <label className="stack tight">
                <strong>{m.name}</strong>
                <input
                    className="field"
                    value={name}
                    autoFocus={!testCase}
                    aria-invalid={isTaken}
                    aria-describedby={isTaken ? id : undefined}
                    placeholder={m.example}
                    onChange={({ target }) => setName(target.value)}
                />
            </label>
            {isTaken && (
                <p id={id} className="problem">
                    {m.taken}
                </p>
            )}
            <WantedFields answer={answer} isChecked={isChecked} isFocused={testCase !== null} onAnswer={setAnswer} />
            <div className="line form-foot">
                <button type="submit" className="button primary" disabled={!name.trim() || isTaken}>
                    {m.saveNow}
                </button>
                <button type="button" className="button" onClick={onDone}>
                    {m.cancel}
                </button>
            </div>
        </form>
    );
}

interface SavedCaseProps extends Omit<Props, "known"> {
    testCase: TestCase;
    onNew: () => void;
}

function SavedCase({ store, order, outcome, testCase, isChanged, names, onShowRun, onNew }: SavedCaseProps) {
    const messages = useMessages();
    const { cases: m } = messages;
    const { id, name, expected } = testCase;
    const [isChanging, setChanging] = useState(false);
    /** Then the focus goes back to where the user came from. */
    const [wasChanging, setWasChanging] = useState(false);
    const endChange = () => {
        setChanging(false);
        setWasChanging(true);
    };
    if (isChanging && !isChanged)
        return <CaseForm testCase={testCase} outcome={outcome} names={names} onSave={(entered) => store.update(id, entered)} onDone={endChange} />;
    const isOther = outcome !== null && differencesOf(expected, outcome).length > 0;
    const canExpect = !isChanged && outcome !== null && (isOther || !expected);
    return (
        <div className="line wrap">
            <div className="stack tight space">
                <div className="line">
                    <strong>{isChanged ? m.isChanged(name) : m.isCase(name)}</strong>
                    {!isChanged && (
                        <button
                            type="button"
                            className="button bare"
                            aria-label={m.change}
                            title={m.change}
                            autoFocus={wasChanging}
                            onClick={() => setChanging(true)}
                        >
                            <Icon name="edit" />
                        </button>
                    )}
                </div>
                <span className="secondary case-result">
                    {m.expected} {tellOutcome(expected, messages)}
                </span>
                {expected && isIncomplete(expected) && <span className="secondary">{m.incomplete}</span>}
                {canExpect && onShowRun && (
                    <span className="secondary case-result">
                        {m.got} {tellOutcome(outcome, messages)}
                    </span>
                )}
            </div>
            {!isChanged && outcome && (
                <span className={isOther ? "pill bad" : "pill good"}>
                    <Icon name={isOther ? "close" : "check"} size={13} />
                    {isOther ? m.notExpected : m.asExpected}
                </span>
            )}
            {!isChanged && onShowRun && (
                <button type="button" className="button" onClick={onShowRun}>
                    {m.showRun}
                </button>
            )}
            {canExpect && (
                <button type="button" className="button" onClick={() => void store.update(id, { expected: outcome })}>
                    {m.expectNow}
                </button>
            )}
            {isChanged && order && (
                <>
                    <button type="button" className="button" onClick={onNew}>
                        <Icon name="save" />
                        {m.save}
                    </button>
                    <button type="button" className="button" onClick={() => void store.update(id, order)}>
                        {m.replace(name)}
                    </button>
                </>
            )}
            <RemoveCase name={name} onRemove={() => void store.remove(id)} />
        </div>
    );
}

export function CaseBox({ known, order, ...props }: Props) {
    const { cases: m } = useMessages();
    const [isNaming, setNaming] = useState(false);
    if (!known && !order) return null;
    return (
        <div className="case-box" role="group" aria-label={m.one}>
            {isNaming && order ? (
                <CaseForm
                    testCase={null}
                    outcome={props.outcome}
                    names={props.names}
                    onSave={(entered) => props.store.save({ ...order, ...entered })}
                    onDone={() => setNaming(false)}
                />
            ) : known ? (
                <SavedCase {...props} order={order} testCase={known.testCase} onNew={() => setNaming(true)} />
            ) : (
                <button type="button" className="button" onClick={() => setNaming(true)}>
                    <Icon name="plus" />
                    {m.save}
                </button>
            )}
        </div>
    );
}
