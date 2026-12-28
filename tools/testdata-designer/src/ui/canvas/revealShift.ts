import type { PlanNode, Scenario } from "../../core/plan";

/** Space kept between a card that was panned into view and the edge of the canvas, in pixels. */
export const REVEAL_MARGIN = 24;

/**
 * The size assumed for a card React Flow has not measured yet. A card that was just added has no `measured` size
 * until the first layout pass reported it, and the plan changes before that; a typical card size still brings it into view.
 */
export const UNMEASURED_CARD = { width: 300, height: 120 };

/** A card in flow coordinates; the size is missing while React Flow has not measured the card. */
export interface RevealCard {
    x: number;
    y: number;
    width?: number;
    height?: number;
}

/** The smallest shift along one axis that brings [low, high] inside [margin, size - margin]; the low edge wins when the span is too big. */
function shiftAxis(low: number, high: number, size: number): number {
    if (low < REVEAL_MARGIN) return REVEAL_MARGIN - low;
    if (high > size - REVEAL_MARGIN) return Math.max(size - REVEAL_MARGIN - high, REVEAL_MARGIN - low);
    return 0;
}

/** The rectangle around the cards, in flow coordinates. */
function boundsOf(cards: readonly RevealCard[]) {
    return {
        left: Math.min(...cards.map((c) => c.x)),
        top: Math.min(...cards.map((c) => c.y)),
        right: Math.max(...cards.map((c) => c.x + (c.width ?? UNMEASURED_CARD.width))),
        bottom: Math.max(...cards.map((c) => c.y + (c.height ?? UNMEASURED_CARD.height))),
    };
}

/**
 * The view that shows all of the cards in the middle of the free rectangle, at most in their real size and at least at
 * `minZoom`. (React Flow's own fit centres in the whole canvas and only then moves out from under the panels.)
 */
export function fitCards(cards: readonly RevealCard[], area: { width: number; height: number; left: number; top: number }, minZoom: number) {
    const { left, top, right, bottom } = boundsOf(cards);
    const zoom = Math.max(minZoom, Math.min(1, (area.width - 2 * REVEAL_MARGIN) / (right - left), (area.height - 2 * REVEAL_MARGIN) / (bottom - top)));
    return {
        x: area.left + area.width / 2 - ((left + right) / 2) * zoom,
        y: area.top + area.height / 2 - ((top + bottom) / 2) * zoom,
        zoom,
    };
}

/** True when all of the cards, with the margin around them, have room in a rectangle of this size at this zoom. */
export function fitsAt(cards: readonly RevealCard[], zoom: number, area: { width: number; height: number }): boolean {
    const { left, top, right, bottom } = boundsOf(cards);
    return (right - left) * zoom + 2 * REVEAL_MARGIN <= area.width && (bottom - top) * zoom + 2 * REVEAL_MARGIN <= area.height;
}

/**
 * How far the view has to move (in screen pixels) so that all of `cards` are visible with some margin, given the
 * viewport (pan and zoom) and the free rectangle of the canvas: its size and, when panels cover the edges, where it
 * starts (`left` and `top`, 0 by default). Zero on an axis when the cards are in view already.
 */
export function revealShift(
    cards: readonly RevealCard[],
    viewport: { x: number; y: number; zoom: number },
    area: { width: number; height: number; left?: number; top?: number },
): { dx: number; dy: number } {
    if (cards.length === 0) return { dx: 0, dy: 0 };
    const { x, y, zoom } = viewport;
    const bounds = boundsOf(cards);
    const across = (value: number) => value * zoom + x - (area.left ?? 0);
    const down = (value: number) => value * zoom + y - (area.top ?? 0);
    return {
        dx: shiftAxis(across(bounds.left), across(bounds.right), area.width),
        dy: shiftAxis(down(bounds.top), down(bounds.bottom), area.height),
    };
}

/** True when nothing has to move for all of the cards to be visible. Cards that need more room than there is are never in view. */
export function allInView(
    cards: readonly RevealCard[],
    viewport: { x: number; y: number; zoom: number },
    area: { width: number; height: number; left?: number; top?: number },
): boolean {
    const { dx, dy } = revealShift(cards, viewport, area);
    return dx === 0 && dy === 0 && fitsAt(cards, viewport.zoom, area);
}

/** The smallest zoom the view picks by itself: three linked cards in a row then fit in a 1280px window; below it the names are too small. */
const READABLE_ZOOM = 0.5;

/**
 * Where the view goes when cards were added or moved by a link (`fresh`). The whole plan is shown when something of it is out of sight
 * and it can still be read then. With `keepZoom` (the user chose the view, dropped the card there, or works in its column list) and in
 * a plan too big for that, the view only moves the smallest way that shows what is new.
 */
export function viewForNew(
    cards: readonly RevealCard[],
    fresh: readonly RevealCard[],
    viewport: { x: number; y: number; zoom: number },
    area: { width: number; height: number; left?: number; top?: number },
    { keepZoom }: { keepZoom: boolean },
): "whole plan" | { dx: number; dy: number } {
    if (!keepZoom && !allInView(cards, viewport, area) && fitsAt(cards, READABLE_ZOOM, area)) return "whole plan";
    return revealShift(fresh, viewport, area);
}

/** Every link that decides where a card stands, in words that stay the same as long as it links the same two cards. */
const linksOf = ({ edges, parties = [] }: Scenario) => [...edges, ...parties].map((l) => `${l.from} ${l.column} ${l.to}`);

/** The cards that were just put on the plan, and those a new link moved beside their partner. A card that is dragged is neither. */
export function freshCards(before: Scenario, after: Scenario): { added: PlanNode[]; moved: PlanNode[] } {
    const positions = new Map(before.nodes.map((n) => [n.id, n.position]));
    const known = new Set(linksOf(before));
    const linked = linksOf(after).some((l) => !known.has(l));
    return {
        added: after.nodes.filter((n) => !positions.has(n.id)),
        moved: linked ? after.nodes.filter((n) => positions.has(n.id) && positions.get(n.id) !== n.position) : [],
    };
}
