import type { Edge } from "@xyflow/react";
import type { PlanParty, Scenario } from "../../core/plan";

import { LABEL_STEP, LANES } from "./linkLayout";

const PREFIX = "party-";

/** The id of the canvas edge that draws a participant link. */
const partyEdgeId = (partyId: string) => `${PREFIX}${partyId}`;

/** The participant link a canvas edge draws; null for the edge of anything else. */
export const partyIdOf = (edgeId: string): string | null => (edgeId.startsWith(PREFIX) ? edgeId.slice(PREFIX.length) : null);

/**
 * The participant links of a plan as canvas edges, drawn like a lookup: out of the activity's left port into the right port of the
 * card whose records take part, because that card is created first. The activity is never a card for an existing record, so it
 * always has the port; a participant that is one has the port on its right.
 */
export function partyEdges(scenario: Scenario, label: (party: PlanParty) => string): Edge[] {
    const links = scenario.parties ?? [];
    const pairOf = (p: PlanParty) => [p.from, p.to].sort().join("|");
    return links.flatMap((party, index) => {
        if (!scenario.nodes.some((n) => n.id === party.from) || !scenario.nodes.some((n) => n.id === party.to)) return [];
        const group = links.filter((o) => pairOf(o) === pairOf(party));
        return [
            {
                id: partyEdgeId(party.id),
                source: party.from,
                target: party.to,
                sourceHandle: "out",
                targetHandle: "in",
                type: "link",
                data: {
                    lane: (scenario.edges.length + (scenario.associations?.length ?? 0) + index) % LANES,
                    labelShift: (group.indexOf(party) - (group.length - 1) / 2) * LABEL_STEP,
                },
                interactionWidth: 24,
                label: label(party),
                className: "edge-party",
            },
        ];
    });
}
