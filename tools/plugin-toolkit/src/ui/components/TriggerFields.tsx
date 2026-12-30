/** Asks what a class is meant for that no step calls yet. */
import { useId, useState } from "react";
import type { DataverseClient } from "../../core/ports";
import { STAGES, type Stage } from "../../core/steps";
import { loadTables, type Table } from "../../core/tables";
import type { Draft } from "../../app/draft";
import { useMessages } from "../i18n";
import { useQuery, type Query } from "../query";
import { ProblemNote } from "./InputFields";
import { LoadState } from "./LoadState";
import { Choice, Picker, SearchBox } from "./Picker";

const MESSAGES = ["Create", "Update", "Delete"];
const OWN = "own";
/** What no longer fits what the class is meant for. */
const NOTHING = { inputs: [], record: null };

function Tables({ tables: { answer, askAgain }, onPick, onClose }: { tables: Query<Table[]>; onPick: (name: string) => void; onClose: () => void }) {
    const m = useMessages();
    const [text, setText] = useState("");
    const wanted = text.trim().toLowerCase();
    const found = answer.status === "ready" ? answer.value.filter(({ name, label }) => name.includes(wanted) || label.toLowerCase().includes(wanted)) : [];
    return (
        <SearchBox label={m.trigger.table} placeholder={m.step.searchColumn} text={text} onText={setText} onClose={onClose}>
            <LoadState of={answer} onRetry={askAgain} />
            {answer.status === "ready" && !found.length && <p className="hint">{m.records.nothing}</p>}
            <div className="found">
                {found.map(({ name, label }) => (
                    <Choice key={name} name={label} detail={name} onPick={() => onPick(name)} />
                ))}
            </div>
        </SearchBox>
    );
}

interface Props {
    client: DataverseClient;
    draft: Draft;
    /** The user has tried to start without one. */
    isTableMissing: boolean;
    onDraft: (draft: Draft) => void;
}

export function TriggerFields({ client, draft, isTableMissing, onDraft }: Props) {
    const m = useMessages();
    const id = useId();
    const { trigger } = draft;
    const tables = useQuery(() => loadTables(client), trigger && "all");
    const setMessage = (message: string) => {
        if (message === OWN) onDraft({ ...draft, trigger: null, ...NOTHING });
        // A new record has no id, and can set other columns than a later change.
        else if (trigger) onDraft({ ...draft, trigger: { ...trigger, message }, ...([message, trigger.message].includes("Create") && NOTHING) });
        // The inputs are columns from now on.
        else onDraft({ ...draft, trigger: { message, table: null, stage: "PreOperation" }, ...NOTHING, keep: false });
    };
    const table = trigger?.table ?? null;
    const label = tables.answer.status === "ready" && tables.answer.value.find(({ name }) => name === table)?.label;
    return (
        <div className="runs-on" role="group" aria-label={m.trigger.title}>
            <span>{m.trigger.runsOn}</span>
            <select className="field" aria-label={m.trigger.message} value={trigger?.message ?? OWN} onChange={({ target }) => setMessage(target.value)}>
                {MESSAGES.map((message) => (
                    <option key={message}>{message}</option>
                ))}
                <option value={OWN}>{m.trigger.own}</option>
            </select>
            {trigger && (
                <>
                    <span>{m.trigger.of}</span>
                    <Picker
                        label={m.trigger.table}
                        picked={table && (label ? `${label} (${table})` : table)}
                        invitation={m.form.pickTable}
                        describedBy={id}
                        isFloating
                    >
                        {(close) => (
                            <Tables
                                tables={tables}
                                onClose={close}
                                onPick={(name) => {
                                    // Another table has other records and columns.
                                    const images = trigger.images?.map((image) => ({ ...image, columns: null }));
                                    if (name !== table) onDraft({ ...draft, trigger: { ...trigger, table: name, ...(images && { images }) }, ...NOTHING });
                                    close();
                                }}
                            />
                        )}
                    </Picker>
                    <select
                        className="field"
                        aria-label={m.trigger.stage}
                        value={trigger.stage}
                        onChange={({ target }) => onDraft({ ...draft, trigger: { ...trigger, stage: target.value as Stage } })}
                    >
                        {(Object.keys(STAGES) as Stage[]).map((stage) => (
                            <option key={stage} value={stage}>
                                {m.step.when[stage]}
                            </option>
                        ))}
                    </select>
                    <ProblemNote id={id} of={isTableMissing ? "trigger" : undefined} />
                </>
            )}
        </div>
    );
}
