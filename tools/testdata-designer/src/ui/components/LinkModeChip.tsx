import { linkMode, type PlanEdge, type Scenario } from "../../core/plan";
import { useMessages } from "../i18n/useMessages";

/** One word for what a lookup does with the records of the card it points to; existing records are only marked where they match. */
export function LinkModeChip({ scenario, edge }: { scenario: Scenario; edge: PlanEdge }) {
    const m = useMessages().card;
    const mode = linkMode(scenario, edge);
    if (mode !== "match" && scenario.nodes.find((n) => n.id === edge.to)?.existing) return null;
    const [kind, word, title] = {
        perParent: ["each", m.chipEach, m.chipEachTitle],
        assign: ["spread", m.chipSpread, m.chipSpreadTitle],
        match: ["match", m.chipMatch, m.chipMatchTitle],
    }[mode];
    return (
        <span className={`lookup-mode ${kind ?? ""}`} title={title}>
            {word}
        </span>
    );
}
