import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useStore } from "zustand";
import type { PlanStore } from "../../app/planStore";
import type { OwnRecord, TableDetail } from "../../core/metadata";
import {
    cardCount,
    clampCount,
    MAX_COUNT,
    MAX_POOL,
    MIN_COUNT,
    multipliersOf,
    onlyExisting,
    recordTotals,
    type ExistingRecord,
    linkMode,
    hasLinkModes,
    matchPath,
    type PlanEdge,
} from "../../core/plan";
import { addColumn, cardModel, columnChoices, findableColumns, MAX_NEW_CARDS } from "../cardModel";
import { useMessages } from "../i18n/useMessages";
import { useCollapseFocus } from "../useCollapseFocus";
import { Associations } from "./Associations";
import { DraftInput } from "./DraftInput";
import { ExistingValue, type FindValues } from "./ExistingValue";
import { FieldValue } from "./FieldValue";
import { Icon } from "./Icon";
import { LinkModeChip } from "./LinkModeChip";
import { LinkInspector } from "./LinkInspector";
import { LinkSuggestions } from "./LinkSuggestions";
import { NewCardButton } from "./NewCardButton";
import { PartyItem } from "./PartyItem";
import { RequiredMark } from "./RequiredMark";
import { Select } from "./Select";

const NONE: readonly string[] = [];

interface InspectorProps {
    plan: PlanStore;
    /** Card labels by node id, for the lookup targets. */
    labels: Record<string, string>;
    /** The display name of a table, for hints that name the tables a lookup can point to. */
    displayName: (table: string) => string;
    /** Shows the records of the selected card. */
    onRecords: () => void;
    /** Reads what an existing record can be chosen from. */
    findValues: FindValues;
    /** False collapses the inspector to a narrow rail with a button to open it. */
    open: boolean;
    /** A narrow window: the rail is always there and the inspector opens as a drawer over the canvas instead of beside it. */
    drawer?: boolean;
    onToggle: () => void;
}

/**
 * Where the selected card is edited: how many records, its canvas name, the status they end in, its lookups and
 * its columns. The card on the canvas only shows the result, so the canvas stays a readable overview.
 */
export function Inspector({ plan, labels, displayName, onRecords, findValues, open, drawer = false, onToggle }: InspectorProps) {
    const messages = useMessages();
    const m = messages.card;
    const t = messages.inspector;
    const layout = messages.layout;
    const scenario = useStore(plan, (s) => s.scenario);
    const selected = useStore(plan, (s) => s.selected);
    const selection = useStore(plan, (s) => s.selection);
    const link = useStore(plan, (s) => s.link);
    const node = scenario.nodes.find((n) => n.id === selected);
    const selectedName = node ? (labels[node.id] ?? node.table) : null;
    const tables = useStore(plan, (s) => s.tables);
    const rules = useStore(plan, (s) => s.rules);
    const table = node && tables[node.table];
    const failed = useStore(plan, (s) => (node ? s.failedTables.includes(node.table) : false));
    const shown = useStore(plan, (s) => (node ? s.shownLookups[node.id] : undefined)) ?? NONE;

    // The model is worked out from the plan and the metadata, so it is kept until one of them or the card changes.
    const model = useMemo(() => node && cardModel(scenario, node, tables, shown), [scenario, node, tables, shown]);

    const hasColumns = model !== undefined && model.rows.length + model.partyRows.length + model.fieldRows.length > 0;

    const countHint = useId();
    const scaledHint = useId();
    const lockedHint = useId();
    /** The last count typed and committed on a card; the hint below is derived from it (see `clamped`). */
    const [typed, setTyped] = useState<{ node: string; text: string } | null>(null);
    // Another card starts without a hint.
    if (typed !== null && typed.node !== selected) setTyped(null);
    const root = useRef<HTMLElement>(null);
    const rail = useRef<HTMLButtonElement>(null);
    const hide = useRef<HTMLButtonElement>(null);
    const panelId = useId();
    useCollapseFocus("inspector", open, rail, hide);
    // What is picked next is read from its start.
    useEffect(() => {
        if (root.current) root.current.scrollTop = 0;
    }, [selected, link]);
    // Where the focus goes after the next render: a row that was just added, or an add list after a removal. What needs the
    // metadata of a new card comes some renders later: the focus waits for it, unless the user puts it somewhere else.
    const focusNext = useRef<string | null>(null);
    useEffect(() => {
        if (!focusNext.current) return;
        const next = root.current?.querySelector<HTMLElement>(focusNext.current);
        if (next || document.activeElement !== document.body) focusNext.current = null;
        next?.focus();
    });

    // The rail stands for the inspector while it is collapsed, and always in a narrow window (then it also names the card
    // the drawer shows). It is the inspector's landmark and focus target only while the inspector itself is out of sight.
    // One element throughout, so the focus stays on the button when the drawer opens and closes.
    const railLabel = drawer ? layout.inspectorRail : layout.showInspector;
    const railOnly = !open;
    const railEl = (
        <div
            className="inspector-rail nokey"
            role={railOnly ? "complementary" : undefined}
            aria-label={railOnly ? t.label : undefined}
            data-area={railOnly ? "inspector" : undefined}
            data-rail="inspector"
        >
            <button
                ref={rail}
                type="button"
                className="icon-btn"
                aria-label={railLabel}
                title={railLabel}
                aria-expanded={open}
                aria-controls={open ? panelId : undefined}
                onClick={onToggle}
            >
                <Icon name="panelRight" size={16} />
            </button>
            {drawer && (
                <span className="rail-title label" aria-hidden="true">
                    {t.label}
                    {selectedName && <b> · {selectedName}</b>}
                </span>
            )}
        </div>
    );
    if (!open) return <>{railEl}</>;

    const state = plan.getState();
    // The hint shows while the card still holds the value the tool corrected the typed one to. Once the count differs
    // (undo or another change) it disappears, because the hint would then describe a number that is no longer on the card.
    const clamped =
        node && typed?.node === node.id && clampCount(Number(typed.text)) !== Number(typed.text) && clampCount(Number(typed.text)) === node.count
            ? { entered: typed.text, used: node.count }
            : null;
    const addable = node && model && table ? columnChoices(node, table, model).filter((c) => !c.onCard) : [];
    // The cards this card is created for each record of: its count is per record (or combination of records) of them.
    const multipliers = node ? multipliersOf(scenario, node.id) : [];
    /** What a bound lookup does, in one sentence. */
    const helpOf = (edge: PlanEdge) => {
        const parent = labels[edge.to] ?? "";
        const mode = linkMode(scenario, edge);
        const via = mode === "match" && matchPath(scenario, edge)?.[0]?.to;
        if (via) return m.helpMatch(labels[edge.from] ?? "", parent, labels[via] ?? "");
        const pool = scenario.nodes.find((n) => n.id === edge.to)?.existing?.pool;
        if (pool) return pool.order === "random" ? m.helpChance(parent, pool.size) : m.helpSpread(parent, pool.size);
        return mode === "perParent" ? m.helpEach(node?.count ?? 1, parent, multipliers.length > 1) : m.helpSpread(parent, totals.get(edge.to) ?? 0);
    };
    /** Says that single records differ from the card in a column, and leads to them. */
    const differHelp = (records: number, column: string) => (
        <p className="lookup-help">
            {m.differHelp(records)}{" "}
            <button type="button" className="link-btn" aria-label={m.differShowLabel(column)} onClick={onRecords}>
                {m.differShow}
            </button>
        </p>
    );
    const perParents = multipliers.map((e) => labels[e.to] ?? "");
    const totals = recordTotals(scenario);
    const cardNumber = node ? cardCount(scenario, node) : 0;
    /** Why the card shows another number than the one typed here, or null when it does not. */
    const whyScaled = node && cardNumber !== node.count ? m.countScaled(node.count, scenario.scale ?? 1, cardNumber) : null;
    const id = node?.id ?? "";
    // Such a card can become one for an existing record, but not the other way round.
    const locked = node?.existing !== undefined && onlyExisting(node.table, rules);

    // "nokey": React Flow ignores keys typed in inputs and selects; without it Backspace on a button in here would delete the selected card.
    return (
        <>
            {drawer && railEl}
            <aside
                ref={root}
                id={panelId}
                className={drawer ? "inspector drawer nokey" : "inspector nokey"}
                aria-label={t.label}
                data-area="inspector"
                data-overlay={drawer ? "inspector" : undefined}
            >
                <div className="inspector-head">
                    <h2 className="label">{t.label}</h2>
                    <button ref={hide} type="button" className="icon-btn" aria-label={layout.hideInspector} title={layout.hideInspector} onClick={onToggle}>
                        <Icon name="panelRight" size={16} />
                    </button>
                </div>
                {link && !node ? (
                    <LinkInspector plan={plan} link={link} labels={labels} />
                ) : !node || !model ? (
                    <p className="inspector-note">{t.empty}</p>
                ) : (
                    <div className="inspector-body" key={node.id}>
                        {selection.length > 1 && <p className="inspector-note">{t.several(labels[node.id] ?? node.table, selection.length)}</p>}
                        <div className="inspector-title">
                            <div>
                                <p className="card-name">{labels[node.id] ?? node.table}</p>
                                <p className="card-logical">{node.table}</p>
                            </div>
                            <button
                                type="button"
                                className="icon-btn"
                                aria-label={m.duplicate(selection.length)}
                                title={m.duplicateTitle(selection.length)}
                                data-focus="duplicate"
                                onClick={() => {
                                    // The inspector shows the copy now; the focus stays on the button, so it can be pressed again.
                                    focusNext.current = '[data-focus="duplicate"]';
                                    void state.duplicateSelection();
                                }}
                            >
                                <Icon name="copy" size={14} />
                            </button>
                            <button type="button" className="icon-btn" aria-label={m.remove} title={m.remove} onClick={() => state.remove(id)}>
                                <Icon name="close" size={14} />
                            </button>
                        </div>
                        {/* How the card behaves, not columns of the record: how many records, what the card is called, the status they end in. */}
                        <div className="inspector-controls">
                            {!node.existing && (
                                <>
                                    <label className="inspector-row" title={perParents.length > 0 ? m.countPerTitle(perParents) : (whyScaled ?? m.countTitle)}>
                                        <span>{m.count}</span>
                                        <span className="inspector-count">
                                            <DraftInput
                                                type="number"
                                                className="field-input card-count"
                                                aria-label={m.count}
                                                min={MIN_COUNT}
                                                max={MAX_COUNT}
                                                value={String(node.count)}
                                                aria-describedby={whyScaled ? `${countHint} ${scaledHint}` : countHint}
                                                commitWhile={(text) => clampCount(Number(text)) === Number(text)}
                                                onCommit={(count) => {
                                                    state.setCount(id, Number(count));
                                                    setTyped({ node: id, text: count });
                                                }}
                                            />
                                            <span className="inspector-unit">{perParents.length > 0 ? m.countPer(perParents) : m.countTotal(node.count)}</span>
                                        </span>
                                    </label>
                                    <p id={countHint} className={clamped ? "inspector-hint alert" : "inspector-hint"} role={clamped ? "status" : undefined}>
                                        {clamped ? m.countClamped(clamped.entered, clamped.used) : m.countLimit(MIN_COUNT, MAX_COUNT)}
                                    </p>
                                    {whyScaled && (
                                        <p id={scaledHint} className="inspector-hint">
                                            {whyScaled}
                                        </p>
                                    )}
                                </>
                            )}
                            <label className="inspector-row" title={m.nameTitle}>
                                <span>{m.nameRow}</span>
                                <DraftInput
                                    className="field-input"
                                    aria-label={m.nameLabel}
                                    placeholder={displayName(node.table)}
                                    value={node.alias ?? ""}
                                    onCommit={(alias) => state.setAlias(id, alias)}
                                />
                            </label>
                            {!node.existing && model.statuses.length > 0 && (
                                <div className="inspector-row" title={m.statusTitle}>
                                    <span>{m.status}</span>
                                    <Select
                                        className="field-input"
                                        label={m.status}
                                        value={node.status ? `${node.status.state}|${node.status.reason}` : ""}
                                        options={[
                                            { value: "", label: m.statusDefault },
                                            ...model.statuses.map((c) => ({ value: `${c.state}|${c.reason}`, label: `${c.stateLabel}: ${c.reasonLabel}` })),
                                        ]}
                                        onChange={(next) => {
                                            const [stateCode = "", reasonCode = ""] = next.split("|");
                                            state.setStatus(id, next ? { state: Number(stateCode), reason: Number(reasonCode) } : null);
                                        }}
                                    />
                                </div>
                            )}
                            {model.statusDiffer > 0 && differHelp(model.statusDiffer, m.status)}
                            <label className="inspector-row inspector-existing" title={m.existingTitle}>
                                <span>{m.existingToggle}</span>
                                {/* Not `disabled`: it keeps the focus, and the reason can be read. */}
                                <input
                                    type="checkbox"
                                    checked={node.existing !== undefined}
                                    aria-disabled={locked || undefined}
                                    aria-describedby={locked ? lockedHint : undefined}
                                    onChange={(e) => state.useExisting(id, e.target.checked)}
                                />
                            </label>
                            {locked && (
                                <p id={lockedHint} className="inspector-hint">
                                    {m.existingOnly}
                                </p>
                            )}
                            {node.existing && <ExistingRecordFields plan={plan} nodeId={id} existing={node.existing} table={table} findValues={findValues} />}
                        </div>

                        <LinkSuggestions plan={plan} nodeId={id} labels={labels} />
                        {!node.existing && (
                            <>
                                <h3 className="inspector-section">{t.columns}</h3>
                                {!hasColumns && !failed && <p className="inspector-note">{t.columnsAuto}</p>}
                                {failed && <p className="inspector-note">{m.columnsFailed}</p>}
                                {hasColumns && (
                                    <ul className="inspector-list" aria-label={m.columnsLabel}>
                                        {model.rows.map((row) => {
                                            const name = row.lookup?.displayName ?? row.column;
                                            const unknown = table?.lookups !== undefined && row.lookup === null;
                                            const edge = row.current;
                                            const choosable = edge !== null && hasLinkModes(scenario, edge);
                                            return (
                                                <li key={row.column} data-lookup={row.column} className="inspector-item">
                                                    <span className="inspector-name" title={name}>
                                                        <span className="name-text">{name}</span>
                                                        {row.required && <RequiredMark label={m.requiredTag} />}
                                                    </span>{" "}
                                                    {edge ? (
                                                        <span className="inspector-value lookup-target" title={`→ ${labels[edge.to] ?? ""}`}>
                                                            → {labels[edge.to]}
                                                            <LinkModeChip scenario={scenario} edge={edge} />
                                                        </span>
                                                    ) : row.candidates.length > 0 ? (
                                                        <Select
                                                            className="field-input"
                                                            label={m.pickTarget(name)}
                                                            value=""
                                                            options={[
                                                                { value: "", label: row.own ? m.lookupOwn[row.own] : m.pickTargetPlaceholder },
                                                                ...row.candidates.map((target) => ({
                                                                    value: target.id,
                                                                    label: labels[target.id] ?? target.table,
                                                                })),
                                                            ]}
                                                            onChange={(to) => {
                                                                // Never the button that takes the lookup off again, which Enter pressed twice would hit.
                                                                focusNext.current = `[data-lookup="${row.column}"] .link-btn, button.card-add-column`;
                                                                state.connect(id, row.column, to);
                                                            }}
                                                        />
                                                    ) : (
                                                        <NewTargets
                                                            own={row.own}
                                                            onlyExisting={(target) => onlyExisting(target, rules)}
                                                            tables={row.lookup?.targets.map((target) => target.table) ?? []}
                                                            lookup={name}
                                                            displayName={displayName}
                                                            onAdd={(target) => {
                                                                // A card for an existing record is selected next, for the user to say which one.
                                                                focusNext.current = onlyExisting(target, rules)
                                                                    ? '.inspector input[role="combobox"]'
                                                                    : `[data-lookup="${row.column}"] button`;
                                                                void state.connectNew(id, row.column, target);
                                                            }}
                                                        />
                                                    )}
                                                    {unknown && (
                                                        <span className="lookup-unknown" title={m.unknownLookupTitle}>
                                                            {m.unknownLookup}
                                                        </span>
                                                    )}
                                                    {/* A required lookup that is empty stays: it is unbound, never closed. */}
                                                    {(edge || !row.required) && (
                                                        <button
                                                            type="button"
                                                            className="icon-btn"
                                                            aria-label={row.required ? m.unlink(name) : m.removeColumn(name)}
                                                            title={row.required ? m.unlinkTitle : m.removeColumnTitle}
                                                            onClick={() => {
                                                                focusNext.current =
                                                                    edge && row.required ? `[data-lookup="${row.column}"] button` : "button.card-add-column";
                                                                state.hideLookup(id, row.column);
                                                            }}
                                                        >
                                                            <Icon name="close" size={12} />
                                                        </button>
                                                    )}
                                                    {edge && choosable && (
                                                        <p className="lookup-help">
                                                            {helpOf(edge)}{" "}
                                                            <button
                                                                type="button"
                                                                className="link-btn"
                                                                aria-label={m.helpChangeLabel(name)}
                                                                onClick={() => state.selectLink({ kind: "lookup", edgeId: edge.id })}
                                                            >
                                                                {m.helpChange}
                                                            </button>
                                                        </p>
                                                    )}
                                                </li>
                                            );
                                        })}
                                        {model.partyRows.map((row) => (
                                            <PartyItem
                                                key={row.column}
                                                plan={plan}
                                                nodeId={id}
                                                row={row}
                                                unknown={table !== undefined && row.list === null}
                                                labels={labels}
                                                onFocusNext={(selector) => (focusNext.current = selector)}
                                            />
                                        ))}
                                        {model.fieldRows.map(({ name, column, differ }) => (
                                            <li key={name} data-field={name} className="inspector-item">
                                                <span className="inspector-name" title={name}>
                                                    {column?.displayName ?? name}
                                                </span>
                                                {column ? (
                                                    <FieldValue
                                                        column={column}
                                                        setting={node.fields[name]}
                                                        className="field-input"
                                                        // Emptying the value of a field on the card keeps the field and lets the generator fill it.
                                                        onChange={(setting) => state.setField(id, name, setting ?? { kind: "generated" })}
                                                    />
                                                ) : (
                                                    <span className="lookup-unknown" title={m.unknownLookupTitle}>
                                                        {m.unknownLookup}
                                                    </span>
                                                )}
                                                <button
                                                    type="button"
                                                    className="icon-btn"
                                                    aria-label={m.removeColumn(column?.displayName ?? name)}
                                                    title={m.removeColumnTitle}
                                                    onClick={() => {
                                                        focusNext.current = "button.card-add-column";
                                                        state.setField(id, name, null);
                                                    }}
                                                >
                                                    <Icon name="close" size={12} />
                                                </button>
                                                {differ > 0 && differHelp(differ, column?.displayName ?? name)}
                                            </li>
                                        ))}
                                    </ul>
                                )}
                                {addable.length > 0 && (
                                    <Select
                                        className="card-add card-add-column"
                                        label={m.addColumn}
                                        value=""
                                        options={[
                                            { value: "", label: m.addColumnPlaceholder },
                                            ...addable.map((c) => ({
                                                value: c.name,
                                                label: m.columnOption(
                                                    c.displayName,
                                                    c.name,
                                                    c.lookup?.targets.map((target) => displayName(target.table)).join(", ") ??
                                                        (c.pointsToCards ? m.legendParty : null),
                                                ),
                                            })),
                                        ]}
                                        onChange={(name) => {
                                            const choice = addable.find((c) => c.name === name);
                                            if (!choice) return;
                                            focusNext.current = choice.pointsToCards
                                                ? `[data-lookup="${name}"] button`
                                                : `[data-field="${name}"] :is(input, textarea, button)`;
                                            addColumn(plan, id, choice);
                                        }}
                                    />
                                )}
                            </>
                        )}
                        <Associations plan={plan} nodeId={id} labels={labels} />
                    </div>
                )}
            </aside>
        </>
    );
}

interface NewTargetsProps {
    /** What the run fills in when no card is linked. */
    own: OwnRecord | null;
    /** True for a table whose new card can only stand for an existing record. */
    onlyExisting: (table: string) => boolean;
    /** The tables the lookup can point to. */
    tables: readonly string[];
    lookup: string;
    displayName: (table: string) => string;
    onAdd: (table: string) => void;
}

/** For a lookup no card of the plan fits yet: buttons that add the card it needs and link it, or its tables in words when there are many. */
function NewTargets({ own, onlyExisting, tables, lookup, displayName, onAdd }: NewTargetsProps) {
    const m = useMessages();
    if (tables.length === 0 || tables.length > MAX_NEW_CARDS) return <span className="lookup-hint">{m.card.needCard(tables.map(displayName).join(", "))}</span>;
    return (
        <span className="new-targets">
            {own && (
                <span className="lookup-hint" title={m.card.lookupOwnTitle}>
                    {m.card.lookupOwn[own]}
                </span>
            )}
            {tables.map((table) => (
                <NewCardButton key={table} lookup={lookup} table={displayName(table)} onlyExisting={onlyExisting(table)} onClick={() => onAdd(table)} />
            ))}
        </span>
    );
}

interface ExistingRecordFieldsProps {
    plan: PlanStore;
    nodeId: string;
    existing: ExistingRecord;
    table: TableDetail | undefined;
    findValues: FindValues;
}

/** How the existing record is found: a column of its table and the value it has there. The first match is used. */
function ExistingRecordFields({ plan, nodeId, existing, table, findValues }: ExistingRecordFieldsProps) {
    const m = useMessages().card;
    const state = plan.getState();
    const columns = findableColumns(table);
    const column = columns.find((c) => c.logicalName === existing.column);
    return (
        <>
            <div className="inspector-row" title={m.existingFirst}>
                <span>{m.existingColumn}</span>
                <Select
                    className="field-input"
                    label={m.existingColumn}
                    value={existing.column ?? ""}
                    options={[
                        { value: "", label: m.existingColumnPlaceholder },
                        ...columns.map((c) => ({ value: c.logicalName, label: `${c.displayName} (${c.logicalName})` })),
                    ]}
                    onChange={(next) => {
                        if (next) state.setExisting(nodeId, next, null);
                    }}
                />
            </div>
            {column && (
                <div className="inspector-row" title={m.existingFirst}>
                    <span>{m.existingValue}</span>
                    {table && column.type === "text" ? (
                        <ExistingValue
                            key={column.logicalName}
                            table={table.table}
                            column={column}
                            value={existing.value === null ? "" : String(existing.value)}
                            onChange={(value) => state.setExisting(nodeId, column.logicalName, value)}
                            findValues={findValues}
                        />
                    ) : (
                        <FieldValue
                            column={column}
                            setting={existing.value === null ? undefined : { kind: "fixed", value: existing.value }}
                            className="field-input"
                            plain
                            onChange={(setting) => state.setExisting(nodeId, column.logicalName, setting?.kind === "fixed" ? setting.value : null)}
                        />
                    )}
                </div>
            )}
            <div className="inspector-row" title={m.poolTitle}>
                <span>{m.poolSize}</span>
                <DraftInput
                    className="field-input"
                    type="number"
                    min={1}
                    max={MAX_POOL}
                    aria-label={m.poolSize}
                    value={String(existing.pool?.size ?? 1)}
                    onCommit={(text) => state.setPool(nodeId, Number(text), existing.pool?.order ?? "turn")}
                />
            </div>
            {existing.pool && (
                <div className="inspector-row" title={m.poolTitle}>
                    <span>{m.poolOrder}</span>
                    <Select
                        className="field-input"
                        label={m.poolOrder}
                        value={existing.pool.order}
                        options={[
                            { value: "turn", label: m.poolTurn },
                            { value: "random", label: m.poolRandom },
                        ]}
                        onChange={(order) => state.setPool(nodeId, existing.pool?.size ?? 1, order === "random" ? "random" : "turn")}
                    />
                </div>
            )}
        </>
    );
}
