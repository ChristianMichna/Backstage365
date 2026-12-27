import { useReactFlow } from "@xyflow/react";
import { useEffect, useRef, type RefObject } from "react";
import { freeArea, type Insets } from "../../app/floatingLayout";
import type { PlanNode, Scenario } from "../../core/plan";
import { motionDuration } from "../motion";
import { panWithList } from "./columnListPlace";
import { fitsAt, revealShift } from "./revealShift";

/** The smallest zoom the view picks by itself: three linked cards in a row then fit in a 1280px window; below it the names are too small. */
const READABLE_ZOOM = 0.5;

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
    revision: number,
    fitPlan: () => void,
    insets: Insets,
    listed: string | null,
    movedByUserRef: RefObject<boolean>,
) {
    const { setViewport, getViewport, getInternalNode } = useReactFlow();
    const latest = useRef({ insets, listed });
    useEffect(() => {
        latest.current = { insets, listed };
    }, [insets, listed]);
    const { nodes, edges } = scenario;
    const known = useRef<{ nodes: ReadonlyMap<string, PlanNode>; links: number; revision: number } | null>(null);
    useEffect(() => {
        const before = known.current;
        known.current = { nodes: new Map(nodes.map((n) => [n.id, n])), links: edges.length, revision };
        if (nodes.length === 0) return;
        if (!before || before.revision !== revision || before.nodes.size === 0) {
            movedByUserRef.current = false;
            fitPlan();
            return;
        }
        const { insets: covered, listed: open } = latest.current;
        const added = nodes.filter((n) => !before.nodes.has(n.id));
        // A card that got linked may have moved beside its partner.
        const moved =
            edges.length > before.links && open === null ? nodes.filter((n) => before.nodes.has(n.id) && before.nodes.get(n.id)?.position !== n.position) : [];
        const fresh = [...added, ...moved];
        const box = stage.current?.getBoundingClientRect();
        if (fresh.length === 0 || !box) return;
        const area = freeArea(box, covered);
        const { x, y, zoom } = getViewport();
        const cardOf = (node: PlanNode) => ({ ...node.position, ...getInternalNode(node.id)?.measured });
        const cards = nodes.map(cardOf);
        const outside = revealShift(cards, { x, y, zoom }, area);
        const free = open === null && !movedByUserRef.current && !added.some((n) => n.placedByHand);
        if (free && (outside.dx !== 0 || outside.dy !== 0) && fitsAt(cards, READABLE_ZOOM, area)) {
            fitPlan();
            return;
        }
        // The smallest shift that brings all of the new cards into view with some margin.
        const shift = revealShift(fresh.map(cardOf), { x, y, zoom }, area);
        const beside = getInternalNode(open ?? "");
        const right = beside && box.left + x + (beside.internals.positionAbsolute.x + (beside.measured.width ?? 0)) * zoom;
        const dx = right === undefined ? shift.dx : panWithList(shift.dx, { right }, window.innerWidth);
        const dy = shift.dy;
        if (dx !== 0 || dy !== 0) void setViewport({ x: x + dx, y: y + dy, zoom }, { duration: motionDuration(200) });
    }, [stage, nodes, edges, revision, fitPlan, setViewport, getViewport, getInternalNode, movedByUserRef]);
}
