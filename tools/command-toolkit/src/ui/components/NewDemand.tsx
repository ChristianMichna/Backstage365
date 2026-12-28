/** Lets the user choose what a new condition asks for, and begins with something usual where there is such a thing. */
import { useRef, useState } from "react";
import type { DemandKind, SingleDemand } from "../../core/ribbon/conditionEditing";
import type { BarLocation } from "../../core/ribbon/location";
import { focusAround, focusOutside } from "../focusAround";
import { useMessages } from "../i18n";
import { FormStateField } from "./FormStateField";
import type { Scripts } from "./FunctionField";
import { Icon } from "./Icon";
import { ScriptField } from "./ScriptField";
import { ValueField, type Columns } from "./ValueField";

/** What the user can choose from in the environment. */
export interface Sources {
    /** The name of the table. */
    table: string;
    location: BarLocation;
    columns: Columns;
    scripts: Scripts;
}

/** What a new condition can ask for at each place. */
export const KINDS: Record<BarLocation, DemandKind[]> = {
    form: ["value", "formState", "recordPrivilege", "privilege", "javascript"],
    view: ["selection", "privilege", "javascript"],
    subgrid: ["selection", "privilege", "javascript"],
    // A privilege is one for a table, and there is none here.
    top: ["formState", "javascript"],
};

/** These have nothing usual to begin with, so the user chooses first. */
export type Asking = "value" | "formState" | "javascript";
const isAsking = (kind: DemandKind): kind is Asking => kind === "value" || kind === "formState" || kind === "javascript";

function firstDemand(kind: Exclude<DemandKind, Asking>, table: string): SingleDemand {
    switch (kind) {
        case "selection":
            return { kind, minimum: 1, maximum: 1, inverted: false };
        case "privilege":
            return { kind, privilege: "Write", table, inverted: false };
        case "recordPrivilege":
            return { kind: "privilege", privilege: "Write", table: null, ofRecord: true, inverted: false };
    }
}

interface Props {
    kinds: DemandKind[];
    sources: Sources;
    /** Tells what the fields are about while the user fills them in. */
    onAsk?: (asking: Asking) => void;
    onNew: (demand: SingleDemand) => void;
}

export function NewDemand({ kinds, sources: { table, location, columns, scripts }, onAsk, onNew }: Props) {
    const { conditionPicker: m } = useMessages();
    const [asking, setAsking] = useState<Asking | null>(null);
    const fields = useRef<HTMLDivElement>(null);
    if (asking) {
        const add = (demand: SingleDemand) => {
            // What has been clicked goes away once the condition is there.
            focusOutside(fields.current);
            onNew(demand);
        };
        return (
            <div ref={fields} className="fields">
                {asking === "value" && <ValueField demand={null} columns={columns} onChange={add} />}
                {asking === "formState" && <FormStateField demand={null} onChange={add} />}
                {asking === "javascript" && <ScriptField demand={null} location={location} scripts={scripts} onChange={add} />}
            </div>
        );
    }
    return kinds.map((kind) => (
        <button
            key={kind}
            type="button"
            className="condition offer"
            onClick={(event) => {
                focusAround(event);
                if (!isAsking(kind)) return onNew(firstDemand(kind, table));
                setAsking(kind);
                onAsk?.(kind);
            }}
        >
            <Icon name="plus" />
            <span className="row-text wrap">
                <span>{m.kinds[kind].title}</span>
                <span className="secondary">{m.kinds[kind].hint}</span>
            </span>
        </button>
    ));
}
