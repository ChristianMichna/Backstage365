import { useMemo } from "react";
import { useStore } from "zustand";
import type { PlanStore } from "../../app/planStore";
import { hasLinks, linkOptions, type LinkOption } from "../../core/plan";
import { focusArea } from "../focusAreas";
import { useMessages } from "../i18n/useMessages";
import { Icon } from "./Icon";

/** Most pairs of cards shown; a big plan is linked on the canvas. */
const LIMIT = 6;

/**
 * For a card that is linked to nothing: the links it can have with the other cards of the plan, one click each. Cards without
 * a link create records that have nothing to do with each other, which is rarely what the user wants and easy to overlook.
 */
export function LinkSuggestions({ plan, nodeId, labels }: { plan: PlanStore; nodeId: string; labels: Record<string, string> }) {
    const m = useMessages().linkHints;
    const scenario = useStore(plan, (s) => s.scenario);
    const tables = useStore(plan, (s) => s.tables);
    /** The options by pair of cards: an email can point to one contact through half a dozen columns, which must not push the next card out. */
    const pairs = useMemo(() => {
        const byPair = new Map<string, { from: string; to: string; options: LinkOption[] }>();
        if (hasLinks(scenario, nodeId)) return [];
        for (const option of scenario.nodes.flatMap((other) => linkOptions(scenario, nodeId, other.id, tables))) {
            const { from, to } = option;
            const pair = byPair.get(`${from} ${to}`) ?? { from, to, options: [] };
            pair.options.push(option);
            byPair.set(`${from} ${to}`, pair);
        }
        return [...byPair.values()].slice(0, LIMIT);
    }, [scenario, tables, nodeId]);
    if (pairs.length === 0) return null;
    return (
        <section className="link-suggestions">
            <h3 className="inspector-section">{m.section}</h3>
            <p className="inspector-note">{m.notLinked}</p>
            <ul>
                {pairs.map(({ from, to, options }) => {
                    const cards = `${labels[from] ?? ""} → ${labels[to] ?? ""}`;
                    return (
                        <li key={`${from} ${to}`}>
                            <span className="link-cards">
                                <Icon name="link" size={14} />
                                {cards}
                            </span>
                            {options.map((o) => (
                                <button
                                    key={o.column}
                                    type="button"
                                    className="btn"
                                    aria-label={m.link(cards, o.displayName)}
                                    onClick={() => {
                                        plan.getState().connect(o.from, o.column, o.to);
                                        // The suggestions are gone with the first link; the focus stays in the inspector.
                                        requestAnimationFrame(() => focusArea("inspector"));
                                    }}
                                >
                                    {o.displayName}
                                </button>
                            ))}
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}
