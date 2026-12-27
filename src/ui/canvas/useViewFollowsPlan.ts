import { useReactFlow } from "@xyflow/react";
import { useCallback, useEffect, useRef, type RefObject } from "react";
import { freeArea, type Insets } from "../../app/floatingLayout";
import type { CardSizes, PlanNode, Scenario } from "../../core/plan";
import { motionDuration } from "../motion";
import { panWithList } from "./columnListPlace";
import { freshCards, viewForNew } from "./revealShift";

/**
 * Keeps the cards in view while the plan is built. The whole plan is shown when it is loaded, imported (a new `revision`) or gets
 * its first card. After that, as long as the user has not moved the view (`movedByUserRef`), a new card or link that leaves
 * something out of sight shows the whole plan again, if it can still be read then. Otherwise only what is new is panned into view with
 * the zoom kept, so a view the user chose never jumps, nor does it under a card dropped at the pointer. All of it uses the free
 * rectangle between the panels (`insets`, read when something is added, not watched). `listed` is the card whose column list is open:
 * the view then moves only as far as the list can stay where it is beside that card. Must be used inside the React Flow provider.
 */
export function useViewFollowsPlan(
    stage: RefObject<HTMLElement | null>,
    scenario: Scenario,
    cardSizes: CardSizes,
    revision: number,
    fitPlan: () => void,
    insets: Insets,
    listed: string | null,
    movedByUserRef: RefObject<boolean>,
) {
    const { setViewport, getViewport, getInternalNode } = useReactFlow();
    const latest = useRef({ insets, listed, nodes: scenario.nodes });
    useEffect(() => {
        latest.current = { insets, listed, nodes: scenario.nodes };
    }, [insets, listed, scenario.nodes]);

    /** Brings the cards into view, with the whole plan around them where that is allowed and possible. */
    const show = useCallback(
        (fresh: readonly PlanNode[]) => {
            const { insets: covered, listed: open, nodes } = latest.current;
            const { current: canvas } = stage;
            if (fresh.length === 0 || !canvas) return;
            const box = canvas.getBoundingClientRect();
            const { x, y, zoom } = getViewport();
            const cardOf = (node: PlanNode) => ({ ...node.position, ...getInternalNode(node.id)?.measured });
            const next = viewForNew(nodes.map(cardOf), fresh.map(cardOf), { x, y, zoom }, freeArea(box, covered), {
                keepZoom: open !== null || movedByUserRef.current || fresh.some((n) => n.placedByHand),
            });
            if (next === "whole plan") {
                fitPlan();
                return;
            }
            const beside = getInternalNode(open ?? "");
            const right = beside && box.left + x + (beside.internals.positionAbsolute.x + (beside.measured.width ?? 0)) * zoom;
            const dx = right === undefined ? next.dx : panWithList(next.dx, { right }, window.innerWidth);
            const dy = next.dy;
            if (dx !== 0 || dy !== 0) void setViewport({ x: x + dx, y: y + dy, zoom }, { duration: motionDuration(200) });
        },
        [stage, fitPlan, setViewport, getViewport, getInternalNode, movedByUserRef],
    );

    const known = useRef<{ scenario: Scenario; revision: number } | null>(null);
    /** The cards the last change brought. A new card grows once its table is read, so they are looked at again when they are measured. */
    const settling = useRef<readonly PlanNode[]>([]);
    useEffect(() => {
        const before = known.current;
        known.current = { scenario, revision };
        settling.current = [];
        const { nodes } = scenario;
        if (nodes.length === 0) return;
        if (!before || before.revision !== revision || before.scenario.nodes.length === 0) {
            movedByUserRef.current = false;
            fitPlan();
            return;
        }
        const { added, moved } = freshCards(before.scenario, scenario);
        // A link made in the column list moves the view itself, so that the list stays where it is.
        settling.current = latest.current.listed === null ? [...added, ...moved] : added;
        show(settling.current);
    }, [scenario, revision, fitPlan, show, movedByUserRef]);
    useEffect(() => {
        if (!movedByUserRef.current) show(settling.current);
    }, [cardSizes, show, movedByUserRef]);
}
