/** What the user drags through the window: a button of the list or of the preview, or a new one that is not there yet. */
import type { DragEvent } from "react";
import type { RibbonState } from "../app/ribbonStore";
import { entriesIn, everyPlace, type AppBar } from "../core/ribbon/appBar";
import type { NewButton } from "../core/ribbon/commandEditing";
import { isMisfit } from "../core/ribbon/menuKinds";
import type { Movable } from "../core/ribbon/movingOriginals";
import type { OwnRibbon } from "../core/ribbon/ownRibbon";
import type { Place } from "../core/ribbon/placing";
import type { Messages } from "./i18n";

export type Dragged = { label: string } & ({ button: Movable } | { wanted: Pick<NewButton, "kind" | "isModern"> });

/** Whether it can go into a menu. A new menu is meant for the bar; one that is there can still go into another one. */
export const canBeEntry = (dragged: Dragged) => ("button" in dragged ? dragged.button.canBeEntry : dragged.wanted.kind === "button");

/** A menu a place is in. */
export interface MenuAround {
    label: string;
    list: string;
}

/** Whether something can go to a place. It stays where it is there already, and where no button can stand. */
export type Landing = "goes" | "stays" | { refused: string };

/** Whether a button would vanish in a menu, because the app does not have it or it is hidden. Those that are in there may change places. */
function isLostIn(list: string, button: Movable, bar: AppBar): boolean {
    const found = everyPlace(bar).find(({ control }) => control.menu?.some(({ id }) => id === list));
    if (!found) return true;
    const { control, menus } = found;
    return [...menus, control].some(({ isHidden }) => isHidden) && !entriesIn(control).some(({ id }) => id === button.id);
}

export function landingOf(
    dragged: Dragged,
    place: Place,
    menu: MenuAround | undefined,
    { withMoved, fitsInto }: Pick<RibbonState, "withMoved" | "fitsInto">,
    { ribbon, bar }: { ribbon: OwnRibbon | null; bar: AppBar | null },
    m: Messages,
): Landing {
    // A new one is of the kind of its menu.
    if (!("button" in dragged)) return "goes";
    const { button, label } = dragged;
    if ("beside" in place && place.beside === button.id) return "stays";
    if (menu && bar && isLostIn(menu.list, button, bar)) return { refused: m.drop.notSeen(label, menu.label) };
    if (withMoved(button, place) !== ribbon) return "goes";
    const fit = menu ? fitsInto(menu.list)(button) : "fits";
    return isMisfit(fit) ? { refused: m.chain.misfits[fit]([label], menu?.label) } : "stays";
}

/** What an area of the window needs to take something in. */
export interface Dropping {
    dragged: Dragged | null;
    /** Whether it is one of Microsoft without an own version. On the board that one opens, and does not move. */
    isOriginal: (dragged: Dragged) => boolean;
    landing: (dragged: Dragged, place: Place, menu?: MenuAround) => Landing;
    /** Null for no certain place. */
    onDrop: (dragged: Dragged, place: Place | null) => void;
}

/** Lets the user drag an element. Without anything to drag it stays where it is. */
export const dragSource = (what: Dragged | null, onDrag?: (dragged: Dragged | null) => void) => ({
    draggable: what !== null,
    onDragStart: (event: DragEvent) => {
        if (!what) return;
        event.dataTransfer.effectAllowed = "move";
        onDrag?.(what);
    },
    onDragEnd: () => onDrag?.(null),
});

/** Whether the mouse has left an area, and not only gone on to something else in there. */
export const hasLeft = ({ currentTarget, relatedTarget }: DragEvent) => !(relatedTarget instanceof Node && currentTarget.contains(relatedTarget));

/** How far into an element the mouse is, from 0 at its start to 1 at its end. */
export function depthIn({ currentTarget, clientX, clientY }: DragEvent, direction: "row" | "column"): number {
    const { left, top, width, height } = currentTarget.getBoundingClientRect();
    return direction === "row" ? (clientX - left) / width : (clientY - top) / height;
}

/**
 * The place between two elements of an area. They stand in lines, or one below the other.
 * @returns The element behind it, or the last one of the line when there is none. Null below all of them.
 */
export function gapIn({ currentTarget, clientX, clientY }: DragEvent, direction: "row" | "column"): { index: number; side: "before" | "after" } | null {
    const places = [...currentTarget.children].map((child) => child.getBoundingClientRect());
    const first = places.findIndex(({ bottom }) => clientY < bottom);
    const start = places[first];
    if (!start) return null;
    if (direction === "column") return { index: first, side: "before" };
    const next = places.findIndex(({ top, right }, index) => index >= first && (clientX < right || top >= start.bottom));
    // The next one may stand in the line below already.
    const isInLine = (places[next]?.top ?? Infinity) < start.bottom;
    return isInLine ? { index: next, side: "before" } : { index: (next < 0 ? places.length : next) - 1, side: "after" };
}
