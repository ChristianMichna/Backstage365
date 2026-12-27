import { useStore } from "zustand";
import type { PlanStore } from "../../app/planStore";
import { partiesOf, partyChoices, partyColumnsOf, type PlanParty } from "../../core/plan";
import { useMessages } from "../i18n/useMessages";
import { Icon } from "./Icon";
import { Select } from "./Select";

interface PartiesProps {
    plan: PlanStore;
    /** The selected card. */
    nodeId: string;
    /** Card labels by node id. */
    labels: Record<string, string>;
}

const MODES: readonly PlanParty["mode"][] = ["all", "turn"];

/**
 * Sender and recipients of an activity card: the cards whose records take part, each in a list of the activity (From, To, Cc …),
 * and a list of the cards that could still be added. Nothing is shown for a card that is no activity.
 */
export function Parties({ plan, nodeId, labels }: PartiesProps) {
    const m = useMessages().parties;
    const scenario = useStore(plan, (s) => s.scenario);
    const tables = useStore(plan, (s) => s.tables);
    const node = scenario.nodes.find((n) => n.id === nodeId);
    const columns = partyColumnsOf(node && tables[node.table]);
    const links = partiesOf(scenario, nodeId);
    const choices = partyChoices(scenario, nodeId, tables);
    if (columns.length === 0 || node?.existing) return null;
    const state = plan.getState();
    const listName = (column: string) => columns.find((c) => c.column === column)?.displayName ?? column;
    return (
        <>
            <h3 className="inspector-section">{m.section}</h3>
            {links.length === 0 && choices.length === 0 && <p className="inspector-note">{m.none}</p>}
            {links.length > 0 && (
                <ul className="inspector-list" aria-label={m.section}>
                    {links.map((link) => {
                        const other = labels[link.to] ?? link.to;
                        const list = listName(link.column);
                        return (
                            <li key={link.id} className="inspector-item">
                                <span className="inspector-name" title={link.column}>
                                    {m.choice(list, other)}
                                </span>
                                <Select
                                    className="field-input"
                                    label={m.modeLabel(list, other)}
                                    value={link.mode}
                                    options={MODES.map((mode) => ({ value: mode, label: m.modes[mode] }))}
                                    onChange={(mode) => state.setPartyMode(link.id, mode === "turn" ? "turn" : "all")}
                                />
                                <button
                                    type="button"
                                    className="icon-btn"
                                    aria-label={m.remove(list, other)}
                                    title={m.remove(list, other)}
                                    onClick={() => state.removeParty(link.id)}
                                >
                                    <Icon name="close" size={12} />
                                </button>
                            </li>
                        );
                    })}
                </ul>
            )}
            {choices.length > 0 && (
                <Select
                    className="card-add"
                    label={m.add}
                    value=""
                    options={[
                        { value: "", label: m.addPlaceholder },
                        ...choices.map(({ column, other }) => ({
                            value: `${column.column}|${other.id}`,
                            label: m.choice(column.displayName, labels[other.id] ?? other.table),
                        })),
                    ]}
                    onChange={(choice) => {
                        const [column = "", to = ""] = choice.split("|");
                        if (column && to) state.addParty(nodeId, to, column);
                    }}
                />
            )}
        </>
    );
}
