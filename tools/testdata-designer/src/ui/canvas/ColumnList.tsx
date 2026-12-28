import { useInternalNode, useReactFlow, useViewport } from "@xyflow/react";
import { memo, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { createPortal } from "react-dom";
import { useStore } from "zustand";
import type { PlanStore } from "../../app/planStore";
import { searchByName, type TableDetail } from "../../core/metadata";
import { onlyExisting, type PlanNode } from "../../core/plan";
import { addColumn, cardModel, columnChoices, MAX_NEW_CARDS, removeColumn, type ColumnChoice } from "../cardModel";
import { Icon } from "../components/Icon";
import { NewCardButton } from "../components/NewCardButton";
import { RequiredMark } from "../components/RequiredMark";
import { typeLabel } from "../fieldFormat";
import { useMessages } from "../i18n/useMessages";
import { overlayHost } from "../overlayHost";
import { LIST_HEIGHT, LIST_MARGIN, LIST_WIDTH, listPlace } from "./columnListPlace";

const NONE: readonly string[] = [];

interface ColumnListProps {
    store: PlanStore;
    nodeId: string;
    /** Card labels by node id, for the lookup targets. */
    labels: Record<string, string>;
    displayName: (table: string) => string;
    /** The canvas, which the card's position is measured from. */
    stage: RefObject<HTMLElement | null>;
    /** What opened the list, on the card: it gets the focus back. */
    opener: HTMLElement;
    onClose: () => void;
}

/**
 * The list of a card's columns, beside the card: lookups and all other columns of the table together, ticked on and off. It
 * floats over the panels (drawn in the themed app, not in the canvas, which lies under them) and stays beside its card while
 * the view moves. Escape closes it and gives the focus back; Tab out of it, a press or the focus outside the list and its card,
 * and a resized window close it too. The rest of the tool stays usable meanwhile: it is no modal dialog.
 */
export function ColumnList({ store, nodeId, labels, displayName, stage, opener, onClose }: ColumnListProps) {
    const m = useMessages();
    const titleId = useId();
    const root = useRef<HTMLDivElement>(null);
    const node = useStore(store, (s) => s.scenario.nodes.find((n) => n.id === nodeId));
    const table = useStore(store, (s) => (node ? s.tables[node.table] : undefined));
    const failed = useStore(store, (s) => (node ? s.failedTables.includes(node.table) : false));
    const { x, y, zoom } = useViewport();
    const card = useInternalNode(nodeId);
    const cardX = card?.internals.positionAbsolute.x ?? 0;
    const cardY = card?.internals.positionAbsolute.y ?? 0;
    const cardWidth = card?.measured.width ?? 0;

    useLayoutEffect(() => {
        const box = stage.current?.getBoundingClientRect();
        const panel = root.current;
        if (!box || !panel) return;
        const left = box.left + x + cardX * zoom;
        const place = listPlace(
            { left, right: left + cardWidth * zoom, top: box.top + y + cardY * zoom },
            { width: window.innerWidth, height: window.innerHeight },
        );
        panel.style.left = `${place.left}px`;
        panel.style.top = `${place.top}px`;
    }, [stage, x, y, zoom, cardX, cardY, cardWidth]);

    // A card that is gone takes its list with it, so an undo does not bring the list back.
    const gone = node === undefined;
    useEffect(() => {
        if (gone) onClose();
    }, [gone, onClose]);

    const close = useCallback(() => {
        onClose();
        opener.focus();
    }, [opener, onClose]);

    useEffect(() => {
        const card = opener.closest(".react-flow__node");
        const away = (event: Event) => {
            if (event.target instanceof Node && !root.current?.contains(event.target) && !card?.contains(event.target)) onClose();
        };
        // Escape closes only the list, wherever the focus is: heard before the canvas (it would deselect the card) and an open drawer.
        const escape = (event: globalThis.KeyboardEvent) => {
            if (event.key !== "Escape") return;
            event.preventDefault();
            event.stopPropagation();
            close();
        };
        window.addEventListener("keydown", escape, true);
        document.addEventListener("pointerdown", away, true);
        document.addEventListener("focusin", away);
        window.addEventListener("resize", onClose);
        return () => {
            window.removeEventListener("keydown", escape, true);
            document.removeEventListener("pointerdown", away, true);
            document.removeEventListener("focusin", away);
            window.removeEventListener("resize", onClose);
        };
    }, [opener, onClose, close]);

    if (!node) return null;
    return createPortal(
        <div
            ref={root}
            className="column-list nokey"
            role="dialog"
            aria-labelledby={titleId}
            style={{ width: LIST_WIDTH, maxHeight: `min(${LIST_HEIGHT}px, calc(100vh - ${2 * LIST_MARGIN}px))` }}
            onKeyDown={(event) => {
                if (event.key !== "Tab") return;
                const stops = event.currentTarget.querySelectorAll("button, input");
                // Out of the list the focus goes on from the card, not from the end of the page, where the list is drawn.
                if (document.activeElement === stops[event.shiftKey ? 0 : stops.length - 1]) close();
            }}
        >
            <header className="column-list-head">
                <h2 id={titleId}>{m.columnList.title(labels[nodeId] ?? node.table)}</h2>
                <button type="button" className="icon-btn" aria-label={m.columnList.close} title={m.columnList.close} onClick={close}>
                    <Icon name="close" size={14} />
                </button>
            </header>
            {table ? (
                <Columns store={store} node={node} table={table} labels={labels} displayName={displayName} onClose={close} />
            ) : (
                <p className="column-list-note">{failed ? m.card.columnsFailed : m.columnList.loading}</p>
            )}
        </div>,
        overlayHost(opener),
    );
}

interface ColumnsProps {
    store: PlanStore;
    node: PlanNode;
    table: TableDetail;
    labels: Record<string, string>;
    displayName: (table: string) => string;
    onClose: () => void;
}

/**
 * The search box and the columns. The arrow keys move between them; Enter in the search box ticks the first match.
 * Kept as it is while the view moves, because a table can have a thousand columns.
 */
const Columns = memo(function Columns({ store, node, table, labels, displayName, onClose }: ColumnsProps) {
    const messages = useMessages();
    const m = messages.columnList;
    const scenario = useStore(store, (s) => s.scenario);
    const shown = useStore(store, (s) => s.shownLookups[node.id]) ?? NONE;
    const { getViewport, setViewport } = useReactFlow();
    const lockedId = useId();
    const root = useRef<HTMLDivElement>(null);
    const search = useRef<HTMLInputElement>(null);
    const [query, setQuery] = useState("");
    const tables = useStore(store, (s) => s.tables);
    const rules = useStore(store, (s) => s.rules);
    const choices = columnChoices(node, table, cardModel(scenario, node, tables, shown));
    // What was on the card when the list opened stands on top. It is not sorted again while the user ticks, so no row jumps away.
    const [first] = useState(() => new Set(choices.filter((c) => c.onCard).map((c) => c.name)));
    useEffect(() => search.current?.focus({ preventScroll: true }), []);

    const targetsOf = (c: ColumnChoice) => c.lookup?.targets.map((t) => displayName(t.table)) ?? (c.pointsToCards ? [messages.parties.who] : []);
    const found = searchByName(choices, query, (c) => [c.displayName, c.name, ...targetsOf(c)]);
    const isLocked = (c: ColumnChoice) => c.row?.required === true;
    const toggle = (c: ColumnChoice) => {
        if (!isLocked(c)) (c.onCard ? removeColumn : addColumn)(store, node.id, c);
    };
    /** Points the column to a card. The card may move next to its new partner then; the view moves along, so the card and this list stay under the pointer. */
    const link = (c: ColumnChoice, target: string) => {
        store.getState().connect(node.id, c.name, target);
        const now = store.getState().scenario.nodes.find((n) => n.id === node.id)?.position ?? node.position;
        const { x, y, zoom } = getViewport();
        void setViewport({ x: x - (now.x - node.position.x) * zoom, y: y - (now.y - node.position.y) * zoom, zoom });
        if (c.lookup) focusBox(c.name);
    };
    // Never the next match when the first is on the card already: Enter pressed twice or held must not add columns nobody asked for.
    const best = query.trim() === "" || found[0]?.onCard ? undefined : found[0];

    const boxes = () => [...(root.current?.querySelectorAll<HTMLInputElement>("input[type=checkbox]") ?? [])];
    const onKeyDown = (event: KeyboardEvent) => {
        const stops = [search.current, ...boxes()];
        const at = stops.indexOf(document.activeElement as HTMLInputElement);
        if (at < 0) return;
        if (event.key === "ArrowDown") stops[Math.min(at + 1, stops.length - 1)]?.focus();
        else if (event.key === "ArrowUp") stops[Math.max(at - 1, 0)]?.focus();
        else if (event.key === "Enter" && at === 0) {
            if (best) addColumn(store, node.id, best);
            // The next word typed replaces this one.
            search.current?.select();
        } else return;
        event.preventDefault();
    };
    /** Binding a lookup takes the buttons away that did it; the focus goes to the lookup's box. */
    const focusBox = (name: string) => root.current?.querySelector<HTMLInputElement>(`input[type=checkbox][value="${CSS.escape(name)}"]`)?.focus();

    const row = (c: ColumnChoice) => {
        const cards = c.row?.current ? [c.row.current.to] : (c.partyRow?.links.map((l) => l.to) ?? []);
        const type =
            cards.length > 0
                ? `→ ${cards.map((id) => labels[id] ?? "").join(", ")}`
                : c.info
                  ? typeLabel(c.info, displayName, messages)
                  : targetsOf(c).join(", ");
        // A lookup is asked for its target until it has one. A list of participants can hold several cards, so its cards stay, the linked ones pressed.
        const candidates = c.partyRow?.fitting ?? (cards.length > 0 ? [] : (c.row?.candidates ?? []));
        const isOpen = c.partyRow !== null || (c.row !== null && cards.length === 0);
        const targets = (c.lookup?.targets ?? []).map((t) => t.table);
        const newTables = targets.length <= MAX_NEW_CARDS ? targets : [];
        return (
            <li key={c.name} className="column-choice">
                <label title={isLocked(c) ? m.requiredTitle : undefined} className={c === best ? "best" : undefined}>
                    {/* Not `disabled`: it keeps the focus after a link was made, and the reason can be read. */}
                    <input
                        type="checkbox"
                        value={c.name}
                        checked={c.onCard}
                        aria-disabled={isLocked(c) || undefined}
                        aria-describedby={isLocked(c) ? lockedId : undefined}
                        onChange={() => toggle(c)}
                    />
                    <span className="column-choice-name">
                        <span>
                            {c.displayName}
                            {isLocked(c) && <RequiredMark label={messages.card.requiredTag} />}
                        </span>{" "}
                        <span className="column-choice-logical">{c.name}</span>
                    </span>{" "}
                    <span className={c.pointsToCards ? "column-choice-type lookup" : "column-choice-type"}>
                        {c.pointsToCards && <Icon name="link" size={13} />}
                        {type}
                    </span>
                </label>
                {isOpen && (
                    <div className="column-choice-link">
                        {candidates.length + newTables.length > 0 ? (
                            <span aria-hidden="true">{m.linkTo}</span>
                        ) : (
                            <span>{messages.card.needCard(targetsOf(c).join(", "))}</span>
                        )}
                        {candidates.map((target) => {
                            const party = c.partyRow?.links.find((l) => l.to === target.id);
                            return (
                                <button
                                    key={target.id}
                                    type="button"
                                    className="chip"
                                    aria-label={m.linkToCard(c.displayName, labels[target.id] ?? target.table)}
                                    aria-pressed={c.partyRow ? party !== undefined : undefined}
                                    // The second click of a double click would take the card off again, or hit what moved here.
                                    onClick={(e) => {
                                        if (e.detail > 1) return;
                                        if (party) store.getState().removeParty(party.id);
                                        else link(c, target.id);
                                    }}
                                >
                                    {labels[target.id] ?? target.table}
                                </button>
                            );
                        })}
                        {newTables.map((target) => (
                            <NewCardButton
                                key={target}
                                lookup={c.displayName}
                                table={displayName(target)}
                                onlyExisting={onlyExisting(target, rules)}
                                onClick={() => {
                                    void store.getState().connectNew(node.id, c.name, target);
                                    // The inspector asks next which record it is, and the list would lie over it.
                                    if (onlyExisting(target, rules)) onClose();
                                    else focusBox(c.name);
                                }}
                            />
                        ))}
                    </div>
                )}
            </li>
        );
    };
    const groups =
        query.trim() === ""
            ? [
                  { heading: m.onCard, choices: found.filter((c) => first.has(c.name)) },
                  { heading: m.moreColumns, choices: found.filter((c) => !first.has(c.name)) },
              ].filter((g) => g.choices.length > 0)
            : [{ heading: null, choices: found }];

    return (
        <div ref={root} className="column-list-body" onKeyDown={onKeyDown}>
            <label className="search">
                <input ref={search} type="text" aria-label={m.search} placeholder={m.search} value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
            <p id={lockedId} hidden>
                {m.requiredTitle}
            </p>
            <div className="column-list-scroll">
                {groups.map((g) => (
                    <section key={g.heading ?? ""} aria-label={g.heading ?? m.search}>
                        {g.heading !== null && <h3>{g.heading}</h3>}
                        <ul>{g.choices.map(row)}</ul>
                    </section>
                ))}
                {found.length === 0 && <p className="column-list-note">{m.noMatch(query.trim())}</p>}
            </div>
        </div>
    );
});
