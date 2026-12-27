/** Size of the column list in px, its distance to the card and to the window edge. */
export const LIST_WIDTH = 340;
export const LIST_HEIGHT = 460;
export const LIST_MARGIN = 8;
const GAP = 12;

/** How far right a card may end so that the list still fits beside it. */
const lastRight = (windowWidth: number) => windowWidth - LIST_MARGIN - LIST_WIDTH - GAP;

const inside = (value: number, size: number, room: number) => Math.max(LIST_MARGIN, Math.min(value, room - size - LIST_MARGIN));

/** Where the list stands (window coordinates): right of its card, else left of it, and always inside the window. */
export function listPlace(card: { left: number; right: number; top: number }, window: { width: number; height: number }): { left: number; top: number } {
    const beside = card.right <= lastRight(window.width) ? card.right + GAP : card.left - GAP - LIST_WIDTH;
    return { left: inside(beside, LIST_WIDTH, window.width), top: inside(card.top, LIST_HEIGHT, window.height) };
}

/** Shortens a move of the view by `dx` so that an open list right of its card stays there, instead of changing the side under the pointer. */
export function panWithList(dx: number, card: { right: number }, windowWidth: number): number {
    const free = lastRight(windowWidth) - card.right;
    return free < 0 ? dx : Math.min(dx, free);
}
