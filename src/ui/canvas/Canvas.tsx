import { Background, BackgroundVariant, MarkerType, Panel, ReactFlow, ReactFlowProvider, useReactFlow, type Edge, type NodeChangeset } from "@xyflow/react";
import "@xyflow/react/dist/base.css";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent } from "react";
import { useStore } from "zustand";
import { freeArea, type Insets } from "../../app/floatingLayout";
import type { PlanStore } from "../../app/planStore";
import {
    estimateCardSize,
    hasLinks,
    linkOptions,
    multipliersOf,
    partyColumnsOf,
    type LinkOption,
    type PlanEdge,
    type PlanParty,
    type Position,
} from "../../core/plan";
import { cardLabels } from "../cardLabels";
import { overlayHost } from "../overlayHost";
import { EmptyPlan, type PlanStarters } from "../components/EmptyPlan";
import { TABLE_DRAG_TYPE } from "../components/Explorer";
import { Icon } from "../components/Icon";
import { MenuList, type MenuItem } from "../components/MenuList";
import { UndoNotice } from "../components/UndoNotice";
import { useMessages } from "../i18n/useMessages";
import { focusArea } from "../focusAreas";
import { motionDuration } from "../motion";
import { useCanvasMenuKey, useCardShortcuts, useDeleteShortcut, useTidyShortcut, useUndoShortcuts } from "./cardShortcuts";
import { ColumnList } from "./ColumnList";
import { associationEdges, associationIdOf } from "./associationEdges";
import { partyEdges, partyIdOf } from "./partyEdges";
import { LABEL_STEP, LANES } from "./linkLayout";
import { LinkEdge } from "./LinkEdge";
import { orderedSelection } from "./orderedSelection";
import { fitCards } from "./revealShift";
import { createStableNodes, sameCardState } from "./stableNodes";
import { TableCard, type TableCardNode } from "./TableCard";
import { useRevealInFreeArea } from "./useRevealInFreeArea";
import { useViewFollowsPlan } from "./useViewFollowsPlan";

const nodeTypes = { table: TableCard };

/** No panel covers the canvas (a test without the window around it). */
const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
/** How far the view can be zoomed out. */
const MIN_ZOOM = 0.3;
/** The canvas tools and the link legend sit on the bottom edge of the free area (a 30px strip and its 8px margin); a fitted plan stays above them. */
const BOTTOM_STRIP = 38;
/** The sentence about cards without a link stands on the upper edge meanwhile. */
const HINT_STRIP = 32;
const edgeTypes = { link: LinkEdge };

/** The lookup column a connection starts from; null for the card-level port, which stands for all of them (`linkOptions`). */
const lookupColumnOf = (c: { sourceHandle?: string | null }) => (c.sourceHandle && c.sourceHandle !== "out" ? c.sourceHandle : null);

interface CanvasProps {
    store: PlanStore;
    displayName: (table: string) => string;
    /** A card was clicked (without Ctrl, Cmd or Shift): a narrow window opens the inspector's drawer then. */
    onCardOpen?: () => void;
    /** The empty canvas was clicked: a drawer or flyout over the canvas closes. */
    onEmptyClick?: () => void;
    /** What the panels cover on each edge of the canvas; cards are fitted and kept in view in the free rectangle that is left. */
    insets?: Insets;
    /** True while a drawer is open over the canvas: opening it pans the selected card clear of it. */
    drawerOpen?: boolean;
    /** Hands the window the way to tidy up with the view fitted afterwards (the command palette runs it); null when the canvas goes. */
    onTidyReady?: (tidy: (() => void) | null) => void;
    /** The ways to start a plan that the empty canvas offers besides adding a table. */
    starters: PlanStarters;
    /** Shows the saved collections; undefined while there are none. */
    onOpenLibrary?: () => void;
    /** Shows the table list; undefined while it is in sight. */
    onOpenTables?: () => void;
    /** Opens the command palette (Ctrl+K); the button next to "Tidy up" makes it findable without the shortcut. */
    onOpenPalette?: () => void;
}

function Flow({
    store,
    displayName,
    onCardOpen,
    onEmptyClick,
    insets = NO_INSETS,
    drawerOpen = false,
    onTidyReady,
    starters,
    onOpenLibrary,
    onOpenTables,
    onOpenPalette,
}: CanvasProps) {
    const messages = useMessages();
    const m = messages.canvas;
    const undoText = messages.undo;
    const card = messages.card;
    const associationModes = messages.associations.modes;
    const partyModes = messages.parties.modes;
    const canUndo = useStore(store, (s) => s.past.length > 0);
    const canRedo = useStore(store, (s) => s.future.length > 0);
    const scenario = useStore(store, (s) => s.scenario);
    const selection = useStore(store, (s) => s.selection);
    const tables = useStore(store, (s) => s.tables);
    const revision = useStore(store, (s) => s.revision);
    const { screenToFlowPosition, setViewport } = useReactFlow();
    const stage = useRef<HTMLDivElement>(null);
    // Where the mouse is over the canvas (screen coordinates), so Ctrl+V pastes there even after the view was zoomed or panned.
    const mouse = useRef<{ x: number; y: number } | null>(null);
    const mousePosition = useCallback((): Position | null => (mouse.current ? screenToFlowPosition(mouse.current) : null), [screenToFlowPosition]);
    useCardShortcuts(store, mousePosition);
    // Tidy up changes the plan; the view then shows the whole plan again (fitting waits for the cards to be drawn where they are now).
    const [fitRequests, setFitRequests] = useState(0);
    const tidy = useCallback(
        (only?: readonly string[]) => {
            store.getState().tidyUp(only);
            setFitRequests((n) => n + 1);
        },
        [store],
    );
    const selectedId = useStore(store, (s) => s.selected);
    // Cards without a link create records that have nothing to do with each other. Said while no card is linked at all, and in a plan
    // with links only for the selected card, so cards that stand alone on purpose do not nag.
    const unlinked = useMemo(() => {
        const started = scenario.nodes.some((n) => hasLinks(scenario, n.id));
        const asked = started ? scenario.nodes.filter((n) => n.id === selectedId && !hasLinks(scenario, n.id)) : scenario.nodes;
        return asked.some((a) => scenario.nodes.some((b) => linkOptions(scenario, a.id, b.id, tables).length > 0));
    }, [scenario, tables, selectedId]);
    // The canvas tools and the legend stand on the lower edge of the free rectangle, the hint about links on the upper one; cards are
    // fitted and kept in view between them.
    const cardInsets = useMemo(() => ({ ...insets, top: insets.top + (unlinked ? HINT_STRIP : 0), bottom: insets.bottom + BOTTOM_STRIP }), [insets, unlinked]);
    const latestInsets = useRef(cardInsets);
    useEffect(() => {
        latestInsets.current = cardInsets;
    }, [cardInsets]);
    /** True once the user panned or zoomed: from then on the view is theirs, until they ask for the whole plan again. */
    const movedByUserRef = useRef(false);
    // Shows the whole plan in the free rectangle between the panels. A stable function that reads the latest insets, so effects
    // that fit do not run again when a panel is resized. Cards that were not drawn yet count with their estimated size.
    const fitPlan = useCallback(() => {
        const box = stage.current?.getBoundingClientRect();
        const { scenario: plan, cardSizes } = store.getState();
        const area = box && freeArea(box, latestInsets.current);
        if (!area || area.width <= 0 || area.height <= 0 || plan.nodes.length === 0) return;
        const cards = plan.nodes.map((n) => ({ ...n.position, ...estimateCardSize(plan, n), ...cardSizes[n.id] }));
        void setViewport(fitCards(cards, area, MIN_ZOOM), { duration: motionDuration(200) });
    }, [store, setViewport]);
    useEffect(() => {
        if (fitRequests === 0) return;
        movedByUserRef.current = false;
        fitPlan();
    }, [fitRequests, fitPlan]);
    const fitAll = useCallback(() => setFitRequests((n) => n + 1), []);
    const canTidy = scenario.nodes.length >= 2;
    const tidyAll = useCallback(() => {
        if (store.getState().scenario.nodes.length >= 2) tidy();
    }, [store, tidy]);
    useTidyShortcut(tidyAll);
    useEffect(() => {
        onTidyReady?.(tidyAll);
        return () => onTidyReady?.(null);
    }, [onTidyReady, tidyAll]);
    // The canvas menu: where it opens and what had the focus, so that closing it with the keyboard gives the focus back.
    const [menu, setMenu] = useState<{ anchor: { kind: "point"; x: number; y: number }; host: Element; returnTo: HTMLElement | null } | null>(null);
    // The list of one card's columns, beside the card.
    const [columnsOf, setColumnsOf] = useState<{ nodeId: string; opener: HTMLElement } | null>(null);
    const closeColumns = useCallback(() => setColumnsOf(null), []);
    const toggleColumns = useCallback(
        (nodeId: string, opener: HTMLElement) => {
            store.getState().select(nodeId);
            setColumnsOf((open) => (open?.nodeId === nodeId ? null : { nodeId, opener }));
        },
        [store],
    );
    const openMenu = useCallback(
        (at: { x: number; y: number }, returnTo: HTMLElement | null) => {
            // On one card the context menu is the list of its columns; several cards and a card without columns of its own get the canvas menu.
            const card = returnTo?.closest<HTMLElement>(".react-flow__node");
            const { selection, scenario } = store.getState();
            const node = scenario.nodes.find((n) => n.id === card?.dataset.id);
            if (card && node && !node.existing && !(selection.length > 1 && selection.includes(node.id))) {
                store.getState().select(node.id);
                setColumnsOf({ nodeId: node.id, opener: card });
                return;
            }
            // The menu is drawn inside the themed app (the page has no theme), like the menu button's.
            if (store.getState().scenario.nodes.length > 0) setMenu({ anchor: { kind: "point", ...at }, host: overlayHost(returnTo), returnTo });
        },
        [store],
    );
    useCanvasMenuKey(openMenu);
    useUndoShortcuts(store);
    useDeleteShortcut(store);
    const link = useStore(store, (s) => s.link);
    /** The message of the plan bar stands where the hint does. */
    const refused = useStore(store, (s) => s.problem !== null);
    useRevealInFreeArea(stage, selectedId, cardInsets, drawerOpen);
    // After the reveal on purpose: a card that was just added is selected too, and showing the whole plan wins over panning to it.
    useViewFollowsPlan(stage, scenario, revision, fitPlan, cardInsets, columnsOf?.nodeId ?? null, movedByUserRef);
    const labels = useMemo(() => cardLabels(scenario, displayName), [scenario, displayName]);

    // The plan is the source of truth. React Flow only adds what it measures and the position of a card while
    // it is being dragged; both are kept per card and laid over the plan's nodes.
    const [live, setLive] = useState<Record<string, Partial<TableCardNode>>>({});
    const stableNodes = useMemo(() => createStableNodes<TableCardNode>(), []);
    const nodes = useMemo<TableCardNode[]>(
        () =>
            stableNodes(
                scenario.nodes.map((n) => ({
                    id: n.id,
                    // Must list everything `make` reads; a value missing here would leave the card showing stale data.
                    inputs: [n, selection.includes(n.id), labels, store, live[n.id], columnsOf?.nodeId === n.id, toggleColumns],
                    make: () => ({
                        id: n.id,
                        type: "table" as const,
                        position: n.position,
                        selected: selection.includes(n.id),
                        data: {
                            store,
                            label: labels[n.id] ?? n.table,
                            logicalName: n.table,
                            labels,
                            columnsOpen: columnsOf?.nodeId === n.id,
                            onColumns: toggleColumns,
                        },
                        ...live[n.id],
                    }),
                })),
            ),
        [stableNodes, scenario, selection, labels, store, live, columnsOf, toggleColumns],
    );
    const onNodesChange = (changes: NodeChangeset<TableCardNode>) => {
        const next = changes.applyTo(nodes);
        // Clicks, Ctrl+click, a dragged box and the keyboard all arrive as selection changes of the cards.
        const picked = next.filter((n) => n.selected).map((n) => n.id);
        // What was measured, for the layout (real card heights instead of estimates).
        const sizes = Object.fromEntries(
            next.flatMap((n) => (n.measured?.width && n.measured.height ? [[n.id, { width: n.measured.width, height: n.measured.height }] as const] : [])),
        );
        const known = store.getState().cardSizes;
        const sameSizes =
            Object.keys(sizes).length === Object.keys(known).length &&
            Object.entries(sizes).every(([id, s]) => known[id]?.width === s.width && known[id].height === s.height);
        if (!sameSizes) store.getState().setCardSizes(sizes);
        const current = store.getState().selection;
        if (picked.length !== current.length || picked.some((id) => !current.includes(id))) store.getState().setSelection(orderedSelection(current, picked));
        // Entries that say the same as before keep their object, so only the cards that changed are redrawn.
        setLive((old) => {
            const entries = next.map((n) => {
                const entry: Partial<TableCardNode> = n.dragging ? { measured: n.measured, dragging: true, position: n.position } : { measured: n.measured };
                const before = old[n.id];
                return [n.id, before && sameCardState(before, entry) ? before : entry] as const;
            });
            const unchanged = entries.length === Object.keys(old).length && entries.every(([id, entry]) => old[id] === entry);
            return unchanged ? old : Object.fromEntries(entries);
        });
    };

    const edges = useMemo<Edge[]>(() => {
        const tableOf = (nodeId: string) => scenario.nodes.find((n) => n.id === nodeId)?.table ?? "";
        const existing = new Set(scenario.nodes.filter((n) => n.existing).map((n) => n.id));
        const each = new Set(scenario.nodes.flatMap((n) => multipliersOf(scenario, n.id).map((e) => e.id)));
        const listName = (p: PlanParty) => partyColumnsOf(tables[tableOf(p.from)]).find((c) => c.column === p.column)?.displayName ?? p.column;
        const lookupName = (e: PlanEdge) => tables[tableOf(e.from)]?.lookups.find((l) => l.column === e.column)?.displayName ?? e.column;
        const edgeLabel = (e: PlanEdge) => {
            const lookup = lookupName(e);
            // A lookup to an existing record is neither: there is only one record to point to.
            if (existing.has(e.to)) return lookup;
            if (!each.has(e.id)) return card.edgeSpread;
            return card.edgeEach(multipliersOf(scenario, e.from).length === 1 ? (scenario.nodes.find((n) => n.id === e.from)?.count ?? 1) : null);
        };
        // The links into one card: their labels sit one above the other instead of on top of each other.
        const labelShift = (e: PlanEdge) => {
            const group = scenario.edges.filter((o) => o.to === e.to);
            return (group.indexOf(e) - (group.length - 1) / 2) * LABEL_STEP;
        };
        const lookups: Edge[] = scenario.edges.map((e, index) => ({
            id: e.id,
            source: e.from,
            target: e.to,
            sourceHandle: e.column,
            targetHandle: "in",
            type: "link",
            data: { lane: index % LANES, labelShift: labelShift(e) },
            // The arrow ends at the card the lookup points to; its colour comes from CSS (--xy-edge-stroke, see app.css).
            markerEnd: { type: MarkerType.ArrowClosed, width: 36, height: 36, markerUnits: "userSpaceOnUse" },
            selected: link?.kind === "lookup" && link.edgeId === e.id,
            ariaLabel: card.edgeAria(labels[e.from] ?? tableOf(e.from), labels[e.to] ?? tableOf(e.to), lookupName(e)),
            // A wider invisible hit area, so a thin link is easy to hover and focus with the mouse.
            interactionWidth: 24,
            label: edgeLabel(e),
            // Solid and dark: "for each". Dashed and muted: "spread across" (the dash is in app.css). The words in the label and the legend say the same, so it is not told by line alone.
            className: each.has(e.id) ? "edge-per-parent" : "edge-assign",
        }));
        const associations = associationEdges(scenario, (a) => `${a.relationship}, ${associationModes[a.mode]}`).map((edge) => {
            const id = associationIdOf(edge.id);
            const a = scenario.associations?.find((o) => o.id === id);
            return {
                ...edge,
                selected: link?.kind === "association" && link.id === id,
                ariaLabel: a ? card.associationAria(labels[a.from] ?? tableOf(a.from), labels[a.to] ?? tableOf(a.to), a.relationship) : undefined,
            };
        });
        const parties = partyEdges(scenario, (p) => `${listName(p)}, ${partyModes[p.mode]}`).map((edge) => {
            const id = partyIdOf(edge.id);
            const p = scenario.parties?.find((o) => o.id === id);
            return {
                ...edge,
                selected: link?.kind === "party" && link.id === id,
                ariaLabel: p ? card.partyAria(labels[p.from] ?? tableOf(p.from), labels[p.to] ?? tableOf(p.to), listName(p)) : undefined,
            };
        });
        return [...lookups, ...associations, ...parties];
    }, [scenario, tables, card, associationModes, partyModes, labels, link]);

    // A click on a link, or Enter or Space on a focused one, picks it. Only these gestures do: React Flow also reports every
    // link between cards that a dragged box selected, and those are not what the user picked.
    const pickLink = (edgeId: string) => {
        const association = associationIdOf(edgeId);
        const party = partyIdOf(edgeId);
        store
            .getState()
            .selectLink(
                party !== null ? { kind: "party", id: party } : association !== null ? { kind: "association", id: association } : { kind: "lookup", edgeId },
            );
    };

    const hasLookups = scenario.edges.length > 0;
    const hasAssociations = (scenario.associations?.length ?? 0) > 0;
    const hasParties = (scenario.parties?.length ?? 0) > 0;
    const state = store.getState();
    const menuId = useId();
    const closeMenu = useCallback((restoreFocus: boolean) => {
        setMenu((open) => {
            if (open && restoreFocus) open.returnTo?.focus();
            return null;
        });
    }, []);
    // A line drawn from card to card names no lookup. With one that fits it is taken; with several the user picks at the pointer
    // (or, for a finger that has left the glass, in the middle of the canvas).
    const [linkMenu, setLinkMenu] = useState<{ options: LinkOption[]; anchor: { kind: "point"; x: number; y: number }; host: Element } | null>(null);
    const closeLinkMenu = useCallback((restoreFocus: boolean) => {
        setLinkMenu(null);
        if (restoreFocus) focusArea("canvas");
    }, []);
    const linkCards = (first: string, second: string) => {
        const options = state.linkOptions(first, second);
        const box = stage.current?.getBoundingClientRect();
        if (options.length < 2 || !box) {
            state.connectAny(first, second);
            return;
        }
        const at = mouse.current ?? { x: box.left + box.width / 2, y: box.top + box.height / 2 };
        setLinkMenu({ options, anchor: { kind: "point", ...at }, host: overlayHost(stage.current) });
    };
    // The card the line starts at. React Flow's `source` is the card that would hold the lookup: the other one for a line from the right port.
    const lineFrom = useRef<string | null>(null);
    /** `within` names the element that gets the focus back: the canvas or the card. */
    const openContextMenu = (e: MouseEvent | ReactMouseEvent, within: string) => {
        e.preventDefault();
        openMenu({ x: e.clientX, y: e.clientY }, e.target instanceof Element ? e.target.closest<HTMLElement>(within) : null);
    };
    const menuItems: MenuItem[] = [
        ...(canTidy ? [{ id: "tidy", label: m.tidyUp, detail: m.shortcutTidyUp, onSelect: () => tidy() }] : []),
        ...(canTidy && selection.length > 1 ? [{ id: "tidy-selection", label: m.tidyUpSelection(selection.length), onSelect: () => tidy(selection) }] : []),
        { id: "fit", label: m.fitView, separated: canTidy, onSelect: fitAll },
        { id: "select-all", label: m.selectAll, detail: m.shortcutSelectAll, onSelect: () => state.setSelection(scenario.nodes.map((n) => n.id)) },
    ];
    const moveDragged = (dragged: ReadonlyArray<{ id: string; position: Position }>) =>
        state.moveNodes(Object.fromEntries(dragged.map((n) => [n.id, n.position])));
    return (
        <ReactFlow<TableCardNode, Edge>
            ref={stage}
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onNodesChange={onNodesChange}
            onEdgeClick={(_, edge) => pickLink(edge.id)}
            onNodeDragStop={(_, __, dragged) => moveDragged(dragged)}
            onSelectionDragStop={(_, dragged) => moveDragged(dragged)}
            onMouseMove={(e) => {
                mouse.current = { x: e.clientX, y: e.clientY };
            }}
            onMouseLeave={() => {
                mouse.current = null;
            }}
            // A right click on the empty canvas opens the canvas menu, on a card the list of its columns (the keyboard does the same, see useCanvasMenuKey).
            onPaneContextMenu={(e) => openContextMenu(e, "[data-area=canvas]")}
            onNodeContextMenu={(e, node) => {
                if (!selection.includes(node.id)) state.select(node.id);
                openContextMenu(e, ".react-flow__node");
            }}
            onPaneClick={() => {
                state.select(null);
                onEmptyClick?.();
            }}
            onNodeClick={(e) => {
                if (!e.ctrlKey && !e.metaKey && !e.shiftKey) onCardOpen?.();
            }}
            // Enter on a focused link picks it. Enter on a focused card selects it (React Flow does that first) and moves on to the inspector, where it is edited.
            onKeyDown={(e) => {
                const edge = e.target instanceof Element ? e.target.closest<SVGElement>(".react-flow__edge") : null;
                if (edge && (e.key === "Enter" || e.key === " ") && edge.dataset.id) {
                    e.preventDefault();
                    pickLink(edge.dataset.id);
                    return;
                }
                if (e.key !== "Enter" || !(e.target instanceof HTMLElement) || !e.target.classList.contains("react-flow__node")) return;
                // The inspector shows the card after this event has been handled.
                setTimeout(() => focusArea("inspector"), 0);
            }}
            // While a connection is dragged, ports that cannot take it (wrong table, cycle) refuse the drop.
            isValidConnection={(c) => {
                const column = lookupColumnOf(c);
                return column === null ? state.linkOptions(c.source, c.target).length > 0 : state.canConnect(c.source, column, c.target);
            }}
            onConnectStart={(_, { nodeId }) => {
                lineFrom.current = nodeId;
            }}
            onClickConnectStart={(_, { nodeId }) => {
                lineFrom.current = nodeId;
            }}
            onConnect={(c) => {
                const column = lookupColumnOf(c);
                if (column !== null) state.connect(c.source, column, c.target);
                else if (lineFrom.current === c.target) linkCards(c.target, c.source);
                else linkCards(c.source, c.target);
            }}
            // A line let go over a card without a port that takes it: a card for an existing record has no left port but can be linked;
            // two cards that cannot be linked say why, instead of the line just vanishing.
            onConnectEnd={(event, line) => {
                const point = event instanceof MouseEvent ? event : event.changedTouches[0];
                if (line.isValid || !line.fromHandle || !point) return;
                const over = document.elementFromPoint(point.clientX, point.clientY)?.closest<HTMLElement>(".react-flow__node")?.dataset.id;
                const { nodeId, id: handle, type } = line.fromHandle;
                if (!over || over === nodeId) return;
                const column = type === "source" ? lookupColumnOf({ sourceHandle: handle }) : null;
                if (column !== null) state.connect(nodeId, column, over);
                else linkCards(nodeId, over);
            }}
            // Programmatic moves come without an event.
            onMoveStart={(event) => {
                if (event) movedByUserRef.current = true;
            }}
            // Delete and Backspace are handled by useDeleteShortcut, which also stays out of dialogs.
            deleteKeyCode={null}
            onDragOver={(e) => {
                if (e.dataTransfer.types.includes(TABLE_DRAG_TYPE)) {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "copy";
                }
            }}
            onDrop={(e) => {
                const table = e.dataTransfer.getData(TABLE_DRAG_TYPE);
                if (!table) return;
                e.preventDefault();
                void state.addTable(table, screenToFlowPosition({ x: e.clientX, y: e.clientY }));
            }}
            // null: the arrowheads take their colour from CSS (see .stage in app.css), not the built-in grey.
            defaultMarkerColor={null}
            proOptions={{ hideAttribution: true }}
            // How near to a port the pointer may let go of a link and still bind it; the ports are small.
            connectionRadius={32}
            minZoom={MIN_ZOOM}
            maxZoom={1.5}
        >
            <Background variant={BackgroundVariant.Dots} gap={22} size={1.2} />
            {scenario.nodes.length === 0 && <EmptyPlan starters={starters} onOpenLibrary={onOpenLibrary} onOpenTables={onOpenTables} />}
            <Panel position="bottom-left" className="stage-tools nokey" style={{ margin: `0 0 ${insets.bottom + 8}px ${insets.left + 8}px` }}>
                <button
                    type="button"
                    className="icon-btn"
                    aria-label={undoText.undo}
                    title={undoText.undoTitle}
                    disabled={!canUndo}
                    onClick={() => state.undo()}
                >
                    <Icon name="undo" size={16} />
                </button>
                <button
                    type="button"
                    className="icon-btn"
                    aria-label={undoText.redo}
                    title={undoText.redoTitle}
                    disabled={!canRedo}
                    onClick={() => state.redo()}
                >
                    <Icon name="redo" size={16} />
                </button>
                <button
                    type="button"
                    className="icon-btn"
                    aria-label={m.fitView}
                    title={m.fitViewTitle}
                    disabled={scenario.nodes.length === 0}
                    onClick={fitAll}
                >
                    <Icon name="fit" size={16} />
                </button>
                <button type="button" className="tool-btn" title={m.tidyUpTitle} disabled={!canTidy} onClick={() => tidy()}>
                    <Icon name="tidy" size={16} />
                    <span>{m.tidyUp}</span>
                </button>
                {onOpenPalette && (
                    <button type="button" className="tool-btn" title={m.commandsTitle} onClick={onOpenPalette}>
                        <Icon name="search" size={16} />
                        <span>{m.commands}</span>
                    </button>
                )}
            </Panel>
            {(hasLookups || hasAssociations || hasParties) && (
                <LinkLegend lookups={hasLookups} associations={hasAssociations} parties={hasParties} insets={insets} />
            )}
            {unlinked && !refused && <p className="link-hint">{messages.linkHints.canvas}</p>}
            <UndoNotice store={store} />
            {columnsOf && (
                <ColumnList
                    key={columnsOf.nodeId}
                    store={store}
                    nodeId={columnsOf.nodeId}
                    labels={labels}
                    displayName={displayName}
                    stage={stage}
                    opener={columnsOf.opener}
                    onClose={closeColumns}
                />
            )}
            {linkMenu && (
                <MenuList
                    id={menuId}
                    label={messages.linkHints.which}
                    items={[
                        { id: "which", label: messages.linkHints.which, note: true },
                        ...linkMenu.options.map((o) => ({
                            id: o.column,
                            label: o.required ? `${o.displayName} *` : o.displayName,
                            detail: `${labels[o.from] ?? ""} → ${labels[o.to] ?? ""}`,
                            onSelect: () => state.connect(o.from, o.column, o.to),
                        })),
                    ]}
                    anchor={linkMenu.anchor}
                    host={linkMenu.host}
                    onClose={closeLinkMenu}
                />
            )}
            {menu && <MenuList id={menuId} label={m.menuLabel} items={menuItems} anchor={menu.anchor} host={menu.host} onClose={closeMenu} />}
        </ReactFlow>
    );
}

/**
 * What the two kinds of link mean: a sample line and a word each (never colour alone), the full sentence as tooltip and for
 * screen readers. One row, so it takes little of the canvas.
 */
function LinkLegend({ lookups, associations, parties, insets }: { lookups: boolean; associations: boolean; parties: boolean; insets: Insets }) {
    const m = useMessages().card;
    const item = (kind: "each" | "spread" | "association" | "party", word: string, text: string) => (
        <div title={text}>
            <dt>
                <svg width="32" height="8" aria-hidden="true">
                    <line x1="0" y1="4" x2="32" y2="4" className={`legend-${kind}`} />
                </svg>
                {word}
            </dt>
            <dd className="visually-hidden">{text}</dd>
        </div>
    );
    return (
        <Panel position="bottom-right" className="link-legend nokey" style={{ margin: `0 ${insets.right + 8}px ${insets.bottom + 8}px 0` }}>
            <p className="visually-hidden">{m.legendLabel}</p>
            <dl>
                {lookups && item("each", m.legendEach, m.legendEachText)}
                {lookups && item("spread", m.legendSpread, m.legendSpreadText)}
                {associations && item("association", m.legendAssociation, m.legendAssociationText)}
                {parties && item("party", m.legendParty, m.legendPartyText)}
            </dl>
        </Panel>
    );
}

/** The plan canvas: cards for tables, edges for lookups. */
export function Canvas(props: CanvasProps) {
    const m = useMessages().canvas;
    const { insets = NO_INSETS } = props;
    const covered = {
        "--inset-top": `${insets.top}px`,
        "--inset-right": `${insets.right}px`,
        "--inset-bottom": `${insets.bottom}px`,
        "--inset-left": `${insets.left}px`,
    } as CSSProperties;
    return (
        <main className="stage" style={covered} aria-label={m.label} data-area="canvas" tabIndex={-1}>
            <ReactFlowProvider>
                <Flow {...props} />
            </ReactFlowProvider>
        </main>
    );
}
