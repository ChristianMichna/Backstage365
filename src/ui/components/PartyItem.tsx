import type { PlanStore } from "../../app/planStore";
import type { PartyRow, PlanParty } from "../../core/plan";
import { useMessages } from "../i18n/useMessages";
import { Icon } from "./Icon";
import { Select } from "./Select";

interface PartyItemProps {
    plan: PlanStore;
    /** The activity card. */
    nodeId: string;
    row: PartyRow;
    /** The metadata of the table is there and does not name this list. */
    unknown: boolean;
    /** Card labels by node id. */
    labels: Record<string, string>;
    /** Called before a change that can take the focused control away, with the selector of what gets the focus afterwards. */
    onFocusNext: (selector: string) => void;
}

const MODES: readonly PlanParty["mode"][] = ["all", "turn"];

/** A list of participants (From, To, Cc …) among the columns of an activity card: a dropdown to put a card in it, and the cards it holds. */
export function PartyItem({ plan, nodeId, row, unknown, labels, onFocusNext }: PartyItemProps) {
    const messages = useMessages();
    const m = messages.card;
    const t = messages.parties;
    const state = plan.getState();
    const { column, list, links, candidates } = row;
    const name = list?.displayName ?? column;
    return (
        <li data-lookup={column} className="inspector-item">
            <span className={links.length > 0 && candidates.length === 0 ? "inspector-name wide" : "inspector-name"} title={name}>
                {name}
            </span>
            {candidates.length > 0 ? (
                <Select
                    className="field-input"
                    label={m.pickTarget(name)}
                    value=""
                    options={[
                        { value: "", label: links.length > 0 ? t.anotherCard : m.pickTargetPlaceholder },
                        ...candidates.map((card) => ({ value: card.id, label: labels[card.id] ?? card.table })),
                    ]}
                    onChange={(to) => {
                        onFocusNext(`[data-lookup="${column}"] [role="combobox"]`);
                        state.connect(nodeId, column, to);
                    }}
                />
            ) : (
                links.length === 0 && <span className="lookup-hint wrap">{m.needCard(t.who)}</span>
            )}
            {unknown && (
                <span className="lookup-unknown" title={m.unknownLookupTitle}>
                    {m.unknownLookup}
                </span>
            )}
            <button
                type="button"
                className="icon-btn party-column-remove"
                aria-label={m.removeColumn(name)}
                title={m.removeColumnTitle}
                onClick={() => {
                    onFocusNext("button.card-add-column");
                    state.hideLookup(nodeId, column);
                }}
            >
                <Icon name="close" size={12} />
            </button>
            {links.length > 0 && (
                <ul className="party-cards" aria-label={name}>
                    {links.map((link) => {
                        const other = labels[link.to] ?? link.to;
                        return (
                            <li key={link.id}>
                                <span className="inspector-value" title={`→ ${other}`}>
                                    → {other}
                                </span>
                                <Select
                                    className="field-input"
                                    label={t.modeLabel(name, other)}
                                    value={link.mode}
                                    options={MODES.map((mode) => ({ value: mode, label: t.modes[mode] }))}
                                    onChange={(mode) => state.setPartyMode(link.id, mode === "turn" ? "turn" : "all")}
                                />
                                <button
                                    type="button"
                                    className="icon-btn"
                                    aria-label={t.remove(name, other)}
                                    title={t.remove(name, other)}
                                    onClick={() => {
                                        // A list the environment does not know goes with its last card.
                                        onFocusNext(`[data-lookup="${column}"] button, button.card-add-column`);
                                        state.removeParty(link.id);
                                    }}
                                >
                                    <Icon name="close" size={12} />
                                </button>
                            </li>
                        );
                    })}
                </ul>
            )}
        </li>
    );
}
