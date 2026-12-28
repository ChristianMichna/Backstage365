import { linkMode, type PlanEdge, type Scenario } from "../../core/plan";
import { useMessages } from "../i18n/useMessages";

/** One word for what a lookup does with the records of the card it points to; nothing for the one record of a card for an existing record. */
export function LinkModeChip({ scenario, edge }: { scenario: Scenario; edge: PlanEdge }) {
    const m = useMessages().card;
    if (scenario.nodes.find((n) => n.id === edge.to)?.existing) return null;
    const [kind, word, title] = {
        perParent: ["each", m.chipEach, m.chipEachTitle],
        assign: ["spread", m.chipSpread, m.chipSpreadTitle],
        match: ["match", m.chipMatch, m.chipMatchTitle],
    }[linkMode(scenario, edge)];
    return (
        <span className={`lookup-mode ${kind ?? ""}`} title={title}>
            {word}
        </span>
    );
}
