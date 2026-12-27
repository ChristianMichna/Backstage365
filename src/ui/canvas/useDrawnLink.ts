import type { OnConnect, OnConnectEnd, OnConnectStart } from "@xyflow/react";
import { useCallback, useMemo, useRef, useState, type RefObject } from "react";
import type { PlanStore } from "../../app/planStore";
import type { LinkOption } from "../../core/plan";
import { focusArea } from "../focusAreas";
import { overlayHost } from "../overlayHost";

/** The question which column is meant, open where the line ended. */
export interface LinkQuestion {
    options: LinkOption[];
    anchor: { kind: "point"; x: number; y: number };
    host: Element;
}

/** The column (a lookup or a list of participants) a port stands for; null for the ports of the card itself, which stand for all of them (`linkOptions`). */
const columnOf = (handle: string | null | undefined) => (handle && handle !== "out" && handle !== "in" ? handle : null);

/**
 * The card in sight at a point of the window (none where a panel covers the canvas) and the row of it the point is on. A card that
 * takes a line lays a port over its rows, so the row is looked for in the layers below, but only in that card.
 */
function cardAt({ clientX, clientY }: { clientX: number; clientY: number }) {
    const card = document.elementFromPoint(clientX, clientY)?.closest<HTMLElement>(".react-flow__node");
    if (!card) return { card: undefined, column: undefined };
    const row = document
        .elementsFromPoint(clientX, clientY)
        .map((e) => e.closest<HTMLElement>("[data-lookup]"))
        .find((r) => r !== null && card.contains(r));
    return { card: card.dataset.id, column: row?.dataset.lookup };
}

/**
 * What a line drawn on the canvas does. A line that starts at a row means that column, and so does one that ends on a row that
 * can take it. One from card to card names none: the lookup that fits is taken; the user is asked (`question`) when several fit, when a
 * list of participants does, and when the line ended on the row of another column. It makes no difference which port of a card
 * the line starts at, although React Flow calls the other card the `source` then. A line that cannot link says why.
 * Clicking two ports one after the other does the same as drawing.
 */
export function useDrawnLink(store: PlanStore, stage: RefObject<HTMLElement | null>) {
    const [question, setQuestion] = useState<LinkQuestion | null>(null);
    const closeQuestion = useCallback((restoreFocus: boolean) => {
        setQuestion(null);
        if (restoreFocus) focusArea("canvas");
    }, []);
    const start = useRef<{ card: string; column: string | null } | null>(null);
    /** What React Flow connected, set just before the end of the line is reported: the other card, and the link when a port names the column. */
    const connected = useRef<{ card: string; link: { from: string; column: string; to: string } | null } | null>(null);

    const handlers = useMemo(() => {
        const state = store.getState();
        const onStart: OnConnectStart = (_, { nodeId, handleId }) => {
            start.current = nodeId === null ? null : { card: nodeId, column: columnOf(handleId) };
            connected.current = null;
        };
        const onConnect: OnConnect = ({ source, sourceHandle, target }) => {
            const column = columnOf(sourceHandle);
            connected.current = {
                card: start.current?.card === source ? target : source,
                link: column === null ? null : { from: source, column, to: target },
            };
        };
        const linkCards = (first: string, second: string, at: { clientX: number; clientY: number }, otherRow: boolean) => {
            const options = state.linkOptions(first, second);
            // Only the user knows whether somebody is the sender or a recipient, so a list of participants is never taken unasked.
            const ask = options.length > (otherRow ? 0 : 1) || options.some((o) => o.list);
            if (!ask) state.connectAny(first, second);
            else setQuestion({ options, anchor: { kind: "point", x: at.clientX, y: at.clientY }, host: overlayHost(stage.current) });
        };
        const onEnd: OnConnectEnd = (event) => {
            const from = start.current;
            const made = connected.current;
            start.current = null;
            connected.current = null;
            const point = "changedTouches" in event ? event.changedTouches[0] : event;
            // React Flow also takes a port near the pointer, which may be hidden behind what the line ended on: a panel, or the canvas tools.
            const top = point && document.elementFromPoint(point.clientX, point.clientY);
            if (!from || !point || (top && (!stage.current?.contains(top) || top.closest(".react-flow__panel")))) return;
            if (made?.link) {
                state.connect(made.link.from, made.link.column, made.link.to);
                return;
            }
            const over = cardAt(point);
            const card = made?.card ?? over.card;
            if (!card || card === from.card) return;
            if (from.column !== null) state.connect(from.card, from.column, card);
            else {
                const row = over.card === card ? over.column : undefined;
                if (row && state.canConnect(card, row, from.card)) state.connect(card, row, from.card);
                else linkCards(from.card, card, point, row !== undefined);
            }
        };
        return {
            // While a line is drawn, cards that cannot take it (wrong table, cycle) step back.
            isValidConnection: (c: { source: string; sourceHandle?: string | null; target: string }) => {
                const column = columnOf(c.sourceHandle);
                return column === null ? state.linkOptions(c.source, c.target).length > 0 : state.canConnect(c.source, column, c.target);
            },
            onConnectStart: onStart,
            onClickConnectStart: onStart,
            onConnect,
            onConnectEnd: onEnd,
            onClickConnectEnd: onEnd,
        };
    }, [store, stage]);
    return { handlers, question, closeQuestion };
}
