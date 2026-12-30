/** Dropping on the board: between two chains, into a menu, or just anywhere to open a button of Microsoft. */
import { useState, type DragEvent } from "react";
import type { Place } from "../core/ribbon/placing";
import { aimsAtMenus, canBeEntry, depthIn, hasLeft, type Dragged, type Dropping, type MenuAround } from "./dragging";
import { useMessages, type Messages } from "./i18n";
import type { BoardRow } from "./workspace";

/** Where it would go now. */
interface Target {
    /** The row that shows it. */
    row: number;
    at: "before" | "after" | "into" | "refused";
    text: string;
    /** Null when the menu there does not take it. */
    place: Place | null;
}

/** The last row that belongs to one: the entries of a menu follow it. */
function endOf(rows: BoardRow[], index: number): number {
    const depth = rows[index]?.rails.length ?? 0;
    const next = rows.findIndex((row, each) => each > index && row.rails.length <= depth);
    return (next < 0 ? rows.length : next) - 1;
}

/** The last row for a button of the bar, or for a menu there, before a certain one. */
const lastRoot = (rows: BoardRow[], before = rows.length) => rows.reduce((last, { rails }, index) => (index < before && !rails.length ? index : last), -1);

/** Where over a row the mouse is. The end of the board is below all of them. */
type Zone = "edge" | "upper" | "lower" | "below";
const zoneAt = (depth: number): Zone => (depth < 0.25 ? "edge" : depth < 0.5 ? "upper" : "lower");

/** A menu on the board, and the row with the place for its next entry, or its last one while there is none. */
interface MenuRow extends MenuAround {
    row: number;
}

/**
 * The menu whose entries stand at a certain depth.
 * @param index One of these entries, or the menu itself.
 */
function menuOfEntries(rows: BoardRow[], index: number, depth: number): MenuRow | undefined {
    const at = rows
        .slice(0, index + 1)
        .map(({ rails }) => rails.length < depth)
        .lastIndexOf(true);
    const row = rows[at];
    if (row?.kind !== "chain" && row?.kind !== "menu") return undefined;
    const { id, label, menu } = row.kind === "chain" ? row.chain.chain.button : { ...row.menu, menu: row.menu.menu?.map(({ id }) => id) };
    const list = menu?.at(-1);
    return list === undefined ? undefined : { row: endOf(rows, at), id, label, list };
}

/** The menu the mouse is on: the place for its next entry, the entries of the app, or the menu itself without its upper edge. */
function menuUnder(rows: BoardRow[], index: number, zone: Zone): MenuRow | undefined {
    const { kind, rails } = rows[index] ?? { rails: [] };
    if (kind === "add" || kind === "appEntries") return menuOfEntries(rows, index, rails.length);
    return zone === "edge" || zone === "below" ? undefined : menuOfEntries(rows, index, rails.length + 1);
}

function intoMenu(menu: MenuRow, dragged: Dragged, landing: Dropping["landing"], m: Messages["drop"]): Target | null {
    const place = { into: menu.list };
    const lands = landing(dragged, place, menu);
    if (lands === "stays") return null;
    const { row } = menu;
    return lands === "goes" ? { row, at: "into", text: m.into(menu.label), place } : { row, at: "refused", text: lands.refused, place: null };
}

function besideRow(rows: BoardRow[], index: number, zone: Zone, dragged: Dragged, landing: Dropping["landing"], m: Messages["drop"]): Target | null {
    const depth = rows[index]?.rails.length ?? 0;
    // A new menu goes behind the whole menu, because it is meant for the bar.
    const canStandHere = canBeEntry(dragged) || !depth;
    const beside = canStandHere ? index : lastRoot(rows, index);
    const row = rows[beside];
    if (row?.kind !== "menu" && (row?.kind !== "chain" || row.chain.status === "missing")) return null;
    const { id, label } = row.kind === "menu" ? row.menu : row.chain.chain.button;
    const side = canStandHere && (zone === "edge" || zone === "upper") ? "before" : "after";
    const place = { beside: id, side } as const;
    const lands = landing(dragged, place, menuOfEntries(rows, index, depth));
    if (lands === "stays") return null;
    if (lands !== "goes") return { row: index, at: "refused", text: lands.refused, place: null };
    return { row: side === "before" ? beside : endOf(rows, beside), at: side, text: m[side](label), place };
}

function targetAt(
    rows: BoardRow[],
    index: number,
    zone: Zone,
    dragged: Dragged,
    { landing, isOriginal }: Omit<Dropping, "dragged">,
    m: Messages["drop"],
): Target | null {
    // What cannot be an entry is refused anywhere in a menu. One of Microsoft would not move beside an entry, so there it opens.
    const isRefusedInside = !canBeEntry(dragged) && !isOriginal(dragged);
    const inside = () => (isRefusedInside ? menuOfEntries(rows, index, rows[index]?.rails.length ?? 0) : undefined);
    const menu = aimsAtMenus(dragged) ? (menuUnder(rows, index, zone) ?? inside()) : undefined;
    if (menu) return intoMenu(menu, dragged, landing, m);
    // Beside another button, one of Microsoft only opens.
    return isOriginal(dragged) ? null : besideRow(rows, index, zone, dragged, landing, m);
}

/**
 * @param rows Every row of the board: where a button goes also depends on those the user has put out of sight.
 * @param shown Those the user sees, by their indexes.
 */
export function useBoardDrop(rows: BoardRow[], shown: number[], { dragged, ...dropping }: Dropping) {
    const { isOriginal, onDrop } = dropping;
    const { drop: m } = useMessages();
    const [seen, setSeen] = useState<{ dragged: Dragged; over: string; target: Target | null } | null>(null);
    const now = dragged && seen?.dragged === dragged ? seen : null;
    const target = now?.target ?? null;

    /** What happens without a certain place, if anything. */
    const elsewhere = () => {
        if (!dragged) return null;
        if (isOriginal(dragged)) return m.toOpen(dragged.label);
        return !rows.length && "wanted" in dragged ? m.toAdd(dragged.label) : null;
    };
    const anywhere = elsewhere();
    /** The place between two chains is said right there. A menu may be taller than what the user sees of the board. */
    const isSaidAtRow = target !== null && shown.includes(target.row) && (target.at === "before" || target.at === "after");

    /** What to do when the user goes over a part of the board, and when they let go. They may do so at once. */
    const area = (at: (event: DragEvent) => { index: number; zone: Zone } | null) => {
        const targetOf = (event: DragEvent) => {
            const { index, zone } = at(event) ?? { index: -1, zone: "edge" as const };
            const over = `${index} ${zone}`;
            return { over, target: !dragged ? null : now?.over === over ? now.target : targetAt(rows, index, zone, dragged, dropping, m) };
        };
        const takes = (found: Target | null) => (found ? found.place !== null : anywhere !== null);
        return {
            onDragOver: (event: DragEvent) => {
                event.stopPropagation();
                if (!dragged) return;
                const found = targetOf(event);
                if (takes(found.target)) event.preventDefault();
                if (now?.over !== found.over) setSeen({ dragged, ...found });
            },
            onDrop: (event: DragEvent) => {
                if (!dragged) return;
                event.stopPropagation();
                event.preventDefault();
                const found = targetOf(event).target;
                if (takes(found)) onDrop(dragged, found?.place ?? null);
            },
        };
    };
    return {
        isDragging: dragged !== null,
        takesAnywhere: anywhere !== null && !target,
        target,
        /** What to say at a row, and for the whole board. */
        atRow: isSaidAtRow ? target.text : null,
        atBoard: isSaidAtRow ? null : (target?.text ?? anywhere),
        row: (index: number) => area((event) => ({ index, zone: zoneAt(depthIn(event, "column")) })),
        board: {
            ...area(({ currentTarget, clientY }) => {
                const last = currentTarget.querySelector(":scope > .line:last-of-type")?.getBoundingClientRect();
                return last && clientY > last.bottom ? { index: lastRoot(rows, (shown.at(-1) ?? -1) + 1), zone: "below" } : null;
            }),
            onDragLeave: (event: DragEvent) => {
                if (hasLeft(event)) setSeen(null);
            },
        },
    };
}
