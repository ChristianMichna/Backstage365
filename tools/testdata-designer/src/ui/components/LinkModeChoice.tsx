import { useId, type ReactNode } from "react";
import type { PlanStore } from "../../app/planStore";
import {
    MAX_RECORDS_PER_CARD,
    fixedTotal,
    linkMode,
    matchPath,
    multipliersOf,
    planStructure,
    sharedAncestors,
    type PlanEdge,
    type Scenario,
} from "../../core/plan";
import { useMessages } from "../i18n/useMessages";

/** How many records a picture shows in one box; more are written as "+ n". */
const SHOWN_RECORDS = 6;
/** How many parent boxes a picture shows. */
const SHOWN_PARENTS = 3;

interface LinkModeChoiceProps {
    plan: PlanStore;
    scenario: Scenario;
    edge: PlanEdge;
    /** The canvas names of the card that holds the lookup (the child) and of the card it points to (the parent). */
    child: string;
    parent: string;
    /** Card labels by node id. */
    labels: Record<string, string>;
}

/** The records that go to each of the first parent records: `count` each, or the whole count handed out in turn. */
function shares(count: number, parents: number, perParent: boolean): number[] {
    return Array.from({ length: Math.min(parents, SHOWN_PARENTS) }, (_, i) =>
        perParent ? count : Math.floor(count / parents) + (i < count % parents ? 1 : 0),
    );
}

function Picture({ shares: boxes, parent, parents, ghost }: { shares: readonly number[]; parent: string; parents: number; ghost: boolean }) {
    const m = useMessages().inspector.link;
    return (
        <span className="mode-picture" aria-hidden="true">
            {boxes.map((records, i) => (
                <span key={i} className="mode-parent">
                    <span className="mode-parent-name">{m.pictureParent(parent, i + 1)}</span>
                    {Array.from({ length: Math.min(records, SHOWN_RECORDS) }, (_, k) => (
                        <span key={k} className={ghost ? "mode-record ghost" : "mode-record"} />
                    ))}
                    {records > SHOWN_RECORDS && <span className="mode-rest">+{records - SHOWN_RECORDS}</span>}
                </span>
            ))}
            {parents > boxes.length && <span className="mode-rest">+{parents - boxes.length}</span>}
        </span>
    );
}

/**
 * The choice on a lookup link between "every parent record gets the card's count" (for each) and "the records of the card
 * use the parent records in turn", each with a picture and in plain words, and what the whole plan creates with it. When the
 * card's other links lead to the same parent, taking that one comes first, with the way it is found.
 * The counts and pictures only say what is true: with other "for each" lookups on the card the count is per combination,
 * so the words and pictures fall back to what holds regardless (the result line always shows the real total).
 */
export function LinkModeChoice({ plan, scenario, edge, child, parent, labels }: LinkModeChoiceProps) {
    const messages = useMessages();
    const m = messages.inspector.link;
    const name = useId();
    const node = scenario.nodes.find((n) => n.id === edge.from);
    if (!node) return null;
    const labelOf = (nodeId: string) => labels[nodeId] ?? scenario.nodes.find((n) => n.id === nodeId)?.table ?? "";
    const mode = linkMode(scenario, edge);
    const path = matchPath(scenario, edge);
    const structure = planStructure(scenario);
    // Existing records are taken as they are: they match, or the pool hands them out.
    const pool = scenario.nodes.find((n) => n.id === edge.to)?.existing?.pool;
    const parents = pool?.size ?? structure.totals.get(edge.to) ?? 1;
    const total = structure.totals.get(edge.from) ?? 0;
    const truncated = structure.truncated.has(edge.from);
    const chosen = multipliersOf(scenario, edge.from).map((e) => e.column);
    const combined = chosen.some((c) => c !== edge.column);
    // Parents that descend from the same card only make the combinations that agree there; the choice says so.
    const shared = chosen.length > 1 ? sharedAncestors(scenario, edge.from) : [];
    const inTotal = fixedTotal(scenario, node.count);
    const via = path?.[0] ? labelOf(path[0].to) : "";
    const choices: Array<{ mode: PlanEdge["mode"]; title: string; detail: ReactNode; boxes: number[] | null }> = [
        ...(path
            ? [
                  {
                      mode: "match" as const,
                      title: m.matchTitle(parent, via),
                      detail: (
                          <>
                              {m.matchDetail(child, parent, via)}
                              <span className="mode-path">
                                  {[child, ...path.slice(0, -1).map((e) => labelOf(e.to))].map((card) => `${card} → `).join("")}
                                  <strong>{parent}</strong>
                              </span>
                          </>
                      ),
                      boxes: null,
                  },
              ]
            : []),
        ...(pool
            ? []
            : [
                  {
                      mode: "perParent" as const,
                      title: m.eachTitle(parent, node.count, child),
                      detail: combined ? m.eachDetailCombined(parent, node.count, child) : m.eachDetail(parent, node.count, child, parents),
                      boxes: combined ? null : shares(node.count, parents, true),
                  },
              ]),
        pool?.order === "random"
            ? { mode: "assign", title: m.chanceTitle(parent), detail: messages.card.helpChance(parent, parents), boxes: null }
            : {
                  mode: "assign",
                  title: combined ? m.spreadTitleOpen(parent) : m.spreadTitle(inTotal, child, parent),
                  detail: m.spreadDetail(parent, parents),
                  boxes: combined ? null : shares(inTotal, parents, false),
              },
    ];
    return (
        <fieldset className="mode-choice">
            <legend>{pool ? m.questionPool(child, parent) : m.question(child, parent)}</legend>
            {choices.map((c) => (
                <label key={c.mode} className={c.mode === mode ? "mode-option on" : "mode-option"}>
                    <input
                        type="radio"
                        name={name}
                        checked={c.mode === mode}
                        aria-labelledby={`${name}-${c.mode}-title`}
                        aria-describedby={`${name}-${c.mode}-detail`}
                        onChange={() => {
                            if (c.mode !== mode) plan.getState().setLinkMode(edge.id, c.mode);
                        }}
                    />
                    <span className="mode-text">
                        <span id={`${name}-${c.mode}-title`} className="mode-title">
                            {c.title}
                        </span>
                        <small id={`${name}-${c.mode}-detail`}>{c.detail}</small>
                        {c.boxes && <Picture shares={c.boxes} parent={parent} parents={parents} ghost={c.mode === "assign"} />}
                    </span>
                </label>
            ))}
            <p className="mode-result" role="status">
                <span>{m.creates}</span> <span className="mode-total">{truncated ? m.moreThan(MAX_RECORDS_PER_CARD) : m.recordCount(total)}</span>
            </p>
            {shared.length > 0 && <p className="inspector-hint">{m.sharedAncestor(shared.map(labelOf))}</p>}
        </fieldset>
    );
}
