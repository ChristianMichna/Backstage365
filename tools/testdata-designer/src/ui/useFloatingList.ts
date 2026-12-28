import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

/** Space kept free between the list and the window edge. */
const MARGIN = 8;

export interface Placement {
    left: number;
    minWidth: number;
    top?: number;
    bottom?: number;
    maxHeight: number;
}

/** The height a list gets at most, and the room below the control that is enough for one. */
export const LIST = { most: 320, enough: 220 };

/**
 * Where the open list of a dropdown or a search box is drawn: over the window, positioned from the control, so canvas zoom and
 * clipping areas do not distort or cut it. It follows a control that grows with its value, or that the canvas moves into view with its card; scrolling and
 * zooming close it. `placement` is null until it is placed. `whole` is for a panel that is not a list and should not scroll (a
 * calendar): it goes where all of it fits, over the control when neither side has the room.
 */
export function useFloatingList<Control extends HTMLElement, List extends HTMLElement>(open: boolean, close: () => void, whole = false) {
    const control = useRef<Control>(null);
    const list = useRef<List>(null);
    /** Where the control was when the list was placed; the list is only right while the control stays there. */
    const placedAt = useRef<{ top: number; left: number; height: number } | null>(null);
    const [placement, setPlacement] = useState<Placement | null>(null);
    const latestClose = useRef(close);
    useEffect(() => {
        latestClose.current = close;
    });

    // Below the control when there is room, else above it; as wide as the control at least, as tall as fits,
    // and never past the window's right edge (a card can sit anywhere on the canvas).
    const place = useCallback(() => {
        if (!control.current) return;
        const rect = control.current.getBoundingClientRect();
        placedAt.current = { top: rect.top, left: rect.left, height: rect.height };
        const drawn = list.current?.getBoundingClientRect();
        const width = Math.max(rect.width, drawn?.width ?? 0);
        const left = Math.max(MARGIN, Math.min(rect.left, window.innerWidth - MARGIN - width));
        const room = { below: window.innerHeight - rect.bottom - MARGIN, above: rect.top - MARGIN };
        const height = drawn?.height ?? 0;
        const below = room.below >= Math.min(whole ? height : LIST.enough, room.above) || room.below >= room.above;
        if (whole && height > Math.max(room.below, room.above)) {
            setPlacement({
                left,
                minWidth: rect.width,
                top: Math.max(MARGIN, window.innerHeight - MARGIN - height),
                maxHeight: window.innerHeight - 2 * MARGIN,
            });
            return;
        }
        const most = whole ? Infinity : LIST.most;
        setPlacement(
            below
                ? { left, minWidth: rect.width, top: rect.bottom + 2, maxHeight: Math.min(most, room.below) }
                : { left, minWidth: rect.width, bottom: window.innerHeight - rect.top + 2, maxHeight: Math.min(most, room.above) },
        );
    }, [whole]);
    useLayoutEffect(() => {
        if (open) place();
    }, [open, place]);
    useEffect(() => {
        if (!open) return;
        let frame = requestAnimationFrame(function follow() {
            const now = control.current?.getBoundingClientRect();
            const then = placedAt.current;
            if (now && (now.top !== then?.top || now.left !== then.left || now.height !== then.height)) place();
            frame = requestAnimationFrame(follow);
        });
        return () => cancelAnimationFrame(frame);
    }, [open, place]);

    // Scroll events alone do not close it: focusing inside the canvas makes the browser scroll a container without moving the control.
    useEffect(() => {
        if (!open) return;
        const inside = (event: Event) => event.target instanceof Node && (list.current?.contains(event.target) || control.current?.contains(event.target));
        const away = (event: Event) => {
            if (!inside(event)) latestClose.current();
        };
        const scrolled = (event: Event) => {
            const now = control.current?.getBoundingClientRect();
            if (!inside(event) && (now?.top !== placedAt.current?.top || now?.left !== placedAt.current?.left)) latestClose.current();
        };
        // A press on something that keeps the focus (a splitter, say) gives no blur, and may move the control.
        document.addEventListener("pointerdown", away, true);
        window.addEventListener("resize", away);
        document.addEventListener("wheel", away, { capture: true, passive: true });
        document.addEventListener("scroll", scrolled, true);
        return () => {
            document.removeEventListener("pointerdown", away, true);
            window.removeEventListener("resize", away);
            document.removeEventListener("wheel", away, true);
            document.removeEventListener("scroll", scrolled, true);
        };
    }, [open]);

    return { control, list, placement };
}
