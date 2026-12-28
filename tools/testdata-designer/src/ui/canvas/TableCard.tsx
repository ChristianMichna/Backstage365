import {
    Handle,
    Position,
    useConnection,
    useUpdateNodeInternals,
    useViewportStore,
    type ConnectionState,
    type InternalNode,
    type Node,
    type NodeProps,
} from "@xyflow/react";
import { useEffect, useRef, type MouseEvent } from "react";
import { useStore } from "zustand";
import type { PlanStore } from "../../app/planStore";
import { cardCount, multipliersOf } from "../../core/plan";
import { cardModel } from "../cardModel";
import { Icon } from "../components/Icon";
import { LinkModeChip } from "../components/LinkModeChip";
import { FieldValue } from "../components/FieldValue";
import { RequiredMark } from "../components/RequiredMark";
import { Select } from "../components/Select";
import { isChosen, settingText } from "../fieldFormat";
import { useMessages } from "../i18n/useMessages";

interface TableCardData extends Record<string, unknown> {
    store: PlanStore;
    label: string;
    logicalName: string;
    /** Card labels by node id, for the lookup targets. */
    labels: Record<string, string>;
    /** True while the list of this card's columns is open. */
    columnsOpen: boolean;
    /** Opens the list of the card's columns, or closes it; `opener` gets the focus back. */
    onColumns: (nodeId: string, opener: HTMLElement) => void;
    /** Shows the records of the card, where single ones can differ from it. */
    onRecords: (nodeId: string) => void;
}

const NONE: readonly string[] = [];
/** Below this zoom the text on a card is too small to read, so its name and count are drawn larger. */
const FAR_ZOOM = 0.75;

/** What is being dragged from a port while a connection is in progress; a string so the card only renders when it changes. */
const draggedFrom = (c: ConnectionState<InternalNode>) => (c.inProgress ? `${c.fromHandle.type}|${c.fromNode.id}|${c.fromHandle.id ?? ""}` : "");

export type TableCardNode = Node<TableCardData, "table">;

/** What takes the focus in a field of the card: the box to type into, or the dropdown itself. */
const inputOf = (field: HTMLElement) => field.querySelector<HTMLElement>("input, textarea") ?? field;

/**
 * One table on the canvas: name, how many records, the status they end in, every lookup and every column the user chose with its
 * value. The only selected card is where the user works: its values are fields (the same as in the inspector). All others are an
 * overview with the values as text; a click on one selects the card and goes on in its field. Which columns the card has can be
 * changed here too (the list beside the card, and a remove button on every row). The ports of the lookup rows are here, because a
 * link is made by dragging from a row to a card.
 */
export function TableCard({ id, data, selected }: NodeProps<TableCardNode>) {
    const messages = useMessages();
    const m = messages.card;
    const { store, label, logicalName, labels, columnsOpen, onColumns, onRecords } = data;
    const scenario = useStore(store, (s) => s.scenario);
    const tables = useStore(store, (s) => s.tables);
    const table = tables[logicalName];
    const shown = useStore(store, (s) => s.shownLookups[id]) ?? NONE;
    const alone = useStore(store, (s) => s.selection.length === 1 && s.selection[0] === id);
    const dragged = useConnection(draggedFrom);
    const far = useViewportStore((s) => s.transform[2] < FAR_ZOOM);
    const node = scenario.nodes.find((n) => n.id === id);
    const model = node ? cardModel(scenario, node, tables, shown) : null;
    // The canvas measures the ports of a card only when its size changes. Rows can also change places or make way for others at
    // the same height (the metadata arrives, another plan is opened), and the lines would start at the old ones.
    const updateNodeInternals = useUpdateNodeInternals();
    const ports = [...(model?.rows ?? []), ...(model?.partyRows ?? [])].map((r) => r.column).join(" ");
    useEffect(() => updateNodeInternals(id), [updateNodeInternals, id, ports]);
    const root = useRef<HTMLDivElement>(null);
    /** The column whose value was clicked while the card showed it as text: its field takes the focus once it is there. */
    const clicked = useRef<string | null>(null);
    useEffect(() => {
        const column = clicked.current;
        clicked.current = null;
        if (!alone || column === null) return;
        const field = root.current?.querySelector<HTMLElement>(`[data-column="${CSS.escape(column)}"] .card-input`);
        const box = field && inputOf(field);
        // The canvas moves the card into view itself.
        box?.focus({ preventScroll: true });
        // A dropdown is a button: the click was meant for its list.
        if (box?.matches("button")) box.click();
    }, [alone]);
    /** The next value of the card: the dropdown of a lookup is gone once a card is chosen, and the focus must not get lost with it. */
    const fieldAfter = (column: string) => {
        const fields = [...(root.current?.querySelectorAll<HTMLElement>(".card-input") ?? [])];
        const at = fields.findIndex((f) => f.closest("li")?.matches(`[data-lookup="${CSS.escape(column)}"]`));
        const next = fields[at + 1];
        return next ? inputOf(next) : root.current?.closest<HTMLElement>(".react-flow__node");
    };
    if (!node || !model) return null;
    const [dragType = "", dragNode = "", dragHandle = ""] = dragged.split("|");
    const dragFrom = dragged ? { type: dragType, nodeId: dragNode, handle: dragHandle } : null;

    const { rows, partyRows, fieldRows, statuses, statusDiffer } = model;
    const existing = node.existing;
    const existingColumn = existing?.column ? table?.columns.find((c) => c.logicalName === existing.column) : undefined;
    const existingText = existingColumn && existing?.value != null ? settingText(existingColumn, { kind: "fixed", value: existing.value }, messages) : "";
    const chosen = node.status;
    const status = chosen && statuses.find((c) => c.state === chosen.state && c.reason === chosen.reason);
    // The cards this card is created for each record of; the chips of its lookup rows say the same row by row.
    const forEach = multipliersOf(scenario, id);
    const perParents = forEach.map((e) => labels[e.to] ?? "");
    const count = cardCount(scenario, node);
    const fixedTitle = count === node.count ? m.countTitle : m.countScaled(node.count, scenario.scale ?? 1, count);
    const isPerParent = perParents.length > 0;
    const state = store.getState();
    // Dragging from a lookup row marks the cards that row may point to, dragging from a card the ones it can be linked to at all.
    const fromCard = dragFrom?.type === "target" || dragFrom?.handle === "out";
    const takesDrop = dragFrom && (fromCard ? state.linkOptions(dragFrom.nodeId, id).length > 0 : state.canConnect(dragFrom.nodeId, dragFrom.handle, id));
    const cardDrop = !dragFrom || dragFrom.nodeId === id ? "" : takesDrop ? " drop-ok" : " drop-no";

    /** While a line is drawn from the port of another card: whether this column takes that card. */
    const dropOn = (column: string) =>
        dragFrom && fromCard && dragFrom.nodeId !== id ? (state.canConnect(id, column, dragFrom.nodeId) ? " drop-ok" : " drop-no") : "";

    /** The port of a column that points to other cards: a link is made by dragging from it to a card, or the other way round. */
    const rowPort = (column: string, label: string, empty: boolean) => (
        <Handle
            type="source"
            position={Position.Left}
            id={column}
            className="port port-lookup"
            title={empty ? m.dropPortTitle : undefined}
            role="img"
            aria-label={label}
        />
    );

    /** Pointer only: the list and the inspector do the same for the keyboard, and a tab stop per row would make the canvas endless. */
    const removeButton = (name: string, remove: () => void) => (
        <button
            type="button"
            tabIndex={-1}
            className="nodrag card-row-remove"
            aria-label={m.removeColumn(name)}
            title={m.removeColumnTitle}
            onClick={(e) => {
                e.stopPropagation();
                remove();
            }}
        >
            <Icon name="close" size={12} />
        </button>
    );

    /** A value as text. Pointer only, like the remove button: with the keyboard the card is selected first, then its fields are tab stops. */
    const valueText = (column: string, text: string, chosen: boolean) => (
        <button
            type="button"
            tabIndex={-1}
            className={`nodrag card-value editable${chosen ? "" : " muted"}`}
            title={text}
            onClick={(e: MouseEvent) => {
                if (e.ctrlKey || e.metaKey || e.shiftKey) return;
                clicked.current = column;
                state.select(id);
            }}
        >
            {text}
        </button>
    );

    /** Says that single records have another value than the card, and leads to them. Pointer only: the inspector has the same for the keyboard. */
    const differMark = (records: number) =>
        records > 0 && (
            <button type="button" tabIndex={-1} className="nodrag link-btn card-differ" title={m.differTitle} onClick={() => onRecords(id)}>
                {m.differ(records)}
            </button>
        );

    const countBadge = node.existing ? (
        <span className="card-count-badge" title={m.existingTitle}>
            <span className="card-count-unit">{node.existing.pool ? m.existingPoolBadge(node.existing.pool.size) : m.existingBadge}</span>
        </span>
    ) : (
        <span className="card-count-badge" title={isPerParent ? m.countPerTitle(perParents) : fixedTitle}>
            <span aria-hidden="true">×</span>
            <span className="card-count-value">{m.countValue(count)}</span>
            <span className="card-count-unit">{isPerParent ? m.countPer(perParents) : m.countTotal(count)}</span>
        </span>
    );

    return (
        <div ref={root} className={`card${selected ? " selected" : ""}${alone ? " alone" : ""}${cardDrop}`} role="group" aria-label={m.label(label)}>
            <Handle type="target" position={Position.Right} id="in" className="port port-in" title={m.dragPortTitle} role="img" aria-label={m.portIn(label)} />
            {!node.existing && (
                <Handle
                    type="source"
                    position={Position.Left}
                    id="out"
                    className="port port-out"
                    title={m.dragPortTitle}
                    role="img"
                    aria-label={m.portOut(label)}
                />
            )}
            {!node.existing && (
                <div className="nodrag nopan card-columns">
                    <button
                        type="button"
                        className="nokey"
                        aria-label={messages.columnList.title(label)}
                        aria-haspopup="dialog"
                        aria-expanded={columnsOpen}
                        onClick={(e) => {
                            // The click must not open the drawer of a narrow window under the list.
                            e.stopPropagation();
                            onColumns(id, e.currentTarget);
                        }}
                    >
                        <Icon name="plus" size={14} />
                        {messages.columnList.open}
                    </button>
                </div>
            )}
            <header className="card-head">
                <div className="card-title">
                    <p className="card-name">{label}</p>
                    <div className="card-meta">
                        <p className="card-logical">{logicalName}</p>
                        {countBadge}
                    </div>
                    {/* Drawn over the lines above, which keep their room: a card is as high from afar as it is up close, so zooming never changes the layout. */}
                    {far && (
                        <p className="card-from-afar" aria-hidden="true">
                            {label} {countBadge}
                        </p>
                    )}
                </div>
                <button type="button" className="nodrag icon-btn" aria-label={m.remove} title={m.remove} onClick={() => state.remove(id)}>
                    <Icon name="close" size={14} />
                </button>
            </header>
            {node.existing && (
                <ul className="card-rows" aria-label={m.existingColumn}>
                    <li className="card-field">
                        <span className="field-name">{existingColumn?.displayName ?? node.existing.column ?? m.existingColumn}</span>
                        <span className={`card-value${existingText ? "" : " muted"}`} title={existingText}>
                            {existingText || m.existingNotChosen}
                        </span>
                    </li>
                </ul>
            )}
            {rows.length + partyRows.length + fieldRows.length > 0 && (
                <ul className="card-rows" aria-label={m.columnsHeading}>
                    {rows.map((row) => {
                        const name = row.lookup?.displayName ?? row.column;
                        const edge = row.current;
                        return (
                            <li
                                key={row.column}
                                data-lookup={row.column}
                                data-column={row.column}
                                className={`card-lookup${edge ? "" : " open"}${dropOn(row.column)}`}
                            >
                                {rowPort(row.column, m.portLookup(name), edge === null)}
                                <span className="field-name" title={name}>
                                    <span className="name-text">{name}</span>
                                    {row.required && <RequiredMark label={m.requiredTag} />}
                                </span>
                                {edge ? (
                                    <span className="card-value" title={`→ ${labels[edge.to] ?? ""}`}>
                                        {`→ ${labels[edge.to]}`}
                                        <LinkModeChip scenario={scenario} edge={edge} />
                                    </span>
                                ) : row.candidates.length === 0 ? (
                                    <span className="card-value muted" title={row.own ? m.lookupOwnTitle : undefined}>
                                        {row.own ? m.lookupOwn[row.own] : m.lookupOpen}
                                    </span>
                                ) : alone ? (
                                    <Select
                                        className="field-input card-input nodrag"
                                        label={m.pickTarget(name)}
                                        value=""
                                        options={[
                                            { value: "", label: row.own ? m.lookupOwn[row.own] : m.pickTargetPlaceholder },
                                            ...row.candidates.map((target) => ({ value: target.id, label: labels[target.id] ?? target.table })),
                                        ]}
                                        onChange={(to) => {
                                            const next = fieldAfter(row.column);
                                            state.connect(id, row.column, to);
                                            next?.focus({ preventScroll: true });
                                        }}
                                    />
                                ) : (
                                    valueText(row.column, row.own ? m.lookupOwn[row.own] : m.lookupOpen, false)
                                )}
                                {!row.required && removeButton(name, () => state.hideLookup(id, row.column))}
                            </li>
                        );
                    })}
                    {partyRows.map(({ column, list, links }) => {
                        const name = list?.displayName ?? column;
                        const text = links.length > 0 ? `→ ${links.map((l) => labels[l.to] ?? "").join(", ")}` : m.lookupOpen;
                        return (
                            <li key={column} data-lookup={column} className={`card-lookup${links.length > 0 ? "" : " open"}${dropOn(column)}`}>
                                {rowPort(column, m.portList(name), links.length === 0)}
                                <span className="field-name" title={name}>
                                    <span className="name-text">{name}</span>
                                </span>
                                <span className={`card-value${links.length > 0 ? "" : " muted"}`} title={text}>
                                    {text}
                                </span>
                                {removeButton(name, () => state.hideLookup(id, column))}
                            </li>
                        );
                    })}
                    {fieldRows.map(({ name, column, differ }) => {
                        const text = column ? settingText(column, node.fields[name], messages) : m.unknownLookup;
                        return (
                            <li key={name} data-column={name} className="card-field">
                                <span className="field-name" title={name}>
                                    {column?.displayName ?? name}
                                </span>
                                {!column ? (
                                    <span className="card-value muted">{text}</span>
                                ) : alone ? (
                                    <FieldValue
                                        column={column}
                                        setting={node.fields[name]}
                                        className="field-input card-input nodrag"
                                        // The value may be unfinished when the user selects another card.
                                        commitOnUnmount
                                        // An emptied column stays on the card, and the generator fills it.
                                        onChange={(setting) => state.setField(id, name, setting ?? { kind: "generated" })}
                                    />
                                ) : (
                                    valueText(name, text, isChosen(node.fields[name]))
                                )}
                                {differMark(differ)}
                                {removeButton(column?.displayName ?? name, () => state.setField(id, name, null))}
                            </li>
                        );
                    })}
                </ul>
            )}
            {(status || statusDiffer > 0) && (
                <p className="card-status">
                    <span className="card-status-dot" aria-hidden="true" />
                    {m.statusOnCard(status ? `${status.stateLabel}: ${status.reasonLabel}` : m.statusDefault)}
                    {differMark(statusDiffer)}
                </p>
            )}
        </div>
    );
}
