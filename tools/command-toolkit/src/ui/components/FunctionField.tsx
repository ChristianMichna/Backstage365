/** Lets the user choose a function: the file, the function in it, and what the function gets. */
import { useEffect, useState } from "react";
import type { RibbonState } from "../../app/ribbonStore";
import type { FunctionCall } from "../../core/ribbon/commandEditing";
import type { BarLocation } from "../../core/ribbon/location";
import { filledIn, type FilledIn, type Parameter } from "../../core/ribbon/parameters";
import { focusAround } from "../focusAround";
import { useMessages } from "../i18n";
import { useFollowing } from "../useFollowing";
import { LoadState } from "./LoadState";
import { NewText } from "./NewText";
import { ParametersField } from "./ParametersField";
import { PickList } from "./PickList";
import { TextField } from "./TextField";

/** What a new function gets. At the very top there is nothing it always needs. */
const USUAL: Record<BarLocation, FilledIn | null> = {
    form: "PrimaryControl",
    view: "SelectedControlSelectedItemIds",
    subgrid: "SelectedControlSelectedItemIds",
    top: null,
};

export interface Scripts extends Pick<RibbonState, "scripts" | "functions" | "loadScripts" | "loadFunctions"> {
    /** Tells whether a file is likely to be the one: those come first. */
    isLikely: (script: string) => boolean;
}

interface Called {
    library: string;
    functionName: string;
    parameters: Parameter[];
    /** See `Action`. */
    unread?: string;
}

interface Props {
    location: BarLocation;
    /** What is called now. */
    current: Called | null;
    scripts: Scripts;
    onPick: (call: FunctionCall) => void;
}

export function FunctionField({ location, current, scripts: { scripts, functions, loadScripts, loadFunctions, isLikely }, onPick }: Props) {
    const { functionPicker: m } = useMessages();
    const [file, setFile] = useFollowing(current?.library ?? null, [current?.library, current?.functionName]);
    useEffect(() => void (file === null ? loadScripts() : loadFunctions(file)), [file, loadScripts, loadFunctions]);

    const functionsOf = (script: string) => functions[script] ?? { status: "idle" };
    const functionIn = (script: string, name: string) => {
        const all = functionsOf(script);
        return all.status === "ready" ? all.value.find((each) => each.name === name) : undefined;
    };
    /** The values that stayed when the user put one function in the place of another one. */
    const [left, setLeft] = useState<{ from: string; to: string; parameters: Parameter[] } | null>(null);
    const areLeft = left?.to === current?.functionName && JSON.stringify(left?.parameters) === JSON.stringify(current?.parameters);
    const chosenFor = left && areLeft ? left.from : null;

    const isIn = (name: string) => current !== null && current.library === file && current.functionName === name;
    const pick = (typed: string) => {
        const functionName = typed.trim();
        if (file === null || !functionName) return;
        const next = functionIn(file, functionName);
        if (!current) {
            const usual = USUAL[location];
            const getsNothing = !usual || (next && !next.takes.length && !next.takesMore);
            return onPick({ library: file, functionName, parameters: getsNothing ? [] : [filledIn(usual)] });
        }
        const { library, parameters } = current;
        const from = chosenFor ?? current.functionName;
        // Without names nobody knows whether they are the same.
        const isKnown = next && (next.takes.length > 0 || !next.takesMore);
        const fits = isKnown && String(next.takes) === String(functionIn(library, from)?.takes);
        // Picking the same one again can repair its address, but says nothing new about the values.
        if (!isIn(functionName)) setLeft(parameters.length && !fits ? { from, to: functionName, parameters } : null);
        onPick({ library: file, functionName });
    };
    const names = scripts.status === "ready" ? scripts.value : [];
    const inOrder = [...names.filter(isLikely), ...names.filter((name) => !isLikely(name))];
    const inFile = file === null ? null : functionsOf(file);
    const found = inFile?.status === "ready" ? inFile.value : [];
    return (
        <>
            {file === null || !inFile ? (
                <PickList
                    title={m.file}
                    search={m.findFile}
                    entries={inOrder.map((name) => ({
                        key: name,
                        name,
                        technicalName: name,
                        selected: false,
                        pick: (event) => {
                            focusAround(event);
                            setFile(name);
                        },
                    }))}
                >
                    <LoadState of={scripts} onRetry={() => void loadScripts()} />
                </PickList>
            ) : (
                <>
                    <div className="picked-file">
                        <span className="label">{m.file}</span>
                        <span className="technical">{file}</span>
                        <button
                            type="button"
                            className="button"
                            onClick={(event) => {
                                focusAround(event);
                                setFile(null);
                            }}
                        >
                            {m.otherFile}
                        </button>
                    </div>
                    <div className="editor" role="group" aria-label={m.functionName}>
                        <span className="label">{m.functionName}</span>
                        <LoadState of={inFile} onRetry={() => void loadFunctions(file)} />
                        {inFile.status === "ready" && !found.length && <p className="hint">{m.noneFound}</p>}
                        <div className="pick-list">
                            {found.map(({ name }) => (
                                <button key={name} type="button" className="row technical" aria-pressed={isIn(name)} onClick={() => pick(name)}>
                                    {name}
                                </button>
                            ))}
                        </div>
                        {current ? (
                            <TextField name={m.typeName} value={current.library === file ? current.functionName : ""} onChange={pick} />
                        ) : (
                            <NewText name={m.typeName} required onAdd={pick} />
                        )}
                    </div>
                </>
            )}
            {current && (
                <ParametersField
                    location={location}
                    parameters={current.parameters}
                    unread={current.unread}
                    calls={functionIn(current.library, current.functionName)}
                    chosenFor={chosenFor}
                    onChange={(parameters) => onPick({ library: current.library, functionName: current.functionName, parameters })}
                />
            )}
        </>
    );
}
