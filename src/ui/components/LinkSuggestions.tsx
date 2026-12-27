import { useMemo } from "react";
import { useStore } from "zustand";
import type { PlanStore } from "../../app/planStore";
import { hasLinks, linksTo } from "../../core/plan";
import { focusArea } from "../focusAreas";
import { useMessages } from "../i18n/useMessages";
import { Icon } from "./Icon";

/** Most suggestions shown; a big plan is linked on the canvas. */
const LIMIT = 6;

/**
 * For a card that is linked to nothing: the links it can have with the other cards of the plan, one click each. Cards without
 * a link create records that have nothing to do with each other, which is rarely what the user wants and easy to overlook.
 */
export function LinkSuggestions({ plan, nodeId, labels }: { plan: PlanStore; nodeId: string; labels: Record<string, string> }) {
    const m = useMessages().linkHints;
    const scenario = useStore(plan, (s) => s.scenario);
    const tables = useStore(plan, (s) => s.tables);
    const options = useMemo(
        () =>
            hasLinks(scenario, nodeId)
                ? []
                : scenario.nodes.flatMap(({ id }) => [...linksTo(scenario, nodeId, id, tables), ...linksTo(scenario, id, nodeId, tables)]).slice(0, LIMIT),
        [scenario, tables, nodeId],
    );
    if (options.length === 0) return null;
    return (
        <section className="link-suggestions">
            <h3 className="inspector-section">{m.section}</h3>
            <p className="inspector-note">{m.notLinked}</p>
            <ul>
                {options.map((o) => {
                    const cards = `${labels[o.from] ?? ""} → ${labels[o.to] ?? ""}`;
                    return (
                        <li key={`${o.from} ${o.column} ${o.to}`}>
                            <button
                                type="button"
                                className="btn"
                                aria-label={m.link(cards, o.displayName)}
                                onClick={() => {
                                    plan.getState().connect(o.from, o.column, o.to);
                                    // The suggestions are gone with the first link; the focus stays in the inspector.
                                    requestAnimationFrame(() => focusArea("inspector"));
                                }}
                            >
                                <Icon name="link" size={14} />
                                <span>{cards}</span>
                                <span className="link-column">{o.displayName}</span>
                            </button>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}
