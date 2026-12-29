import { Fragment, useMemo, useState } from "react";
import { useStore } from "zustand";
import type { PlanStore } from "../../app/planStore";
import { previewRun } from "../../core/generate";
import type { ColumnInfo, TableDetail } from "../../core/metadata";
import {
    changedRecords,
    editableKind,
    firstFreeRecord,
    initialStatus,
    ownLookups,
    pasteRecords,
    prefixColumn,
    recordTotals,
    runPrefix,
    STATUS_COLUMN,
    statusChoices,
    statusKey,
    statusOf,
    type PasteResult,
    type PastePlace,
    type Scenario,
} from "../../core/plan";
import { valueText } from "../fieldFormat";
import type { Messages } from "../i18n";
import { useMessages } from "../i18n/useMessages";
import type { GridColumn } from "../recordCells";
import { Icon } from "./Icon";
import { PasteDialog, PasteLineText, type PasteLine } from "./PasteDialog";
import { RecordGrid } from "./RecordGrid";

/** Large cards show only their first records; the run creates all of them. */
const SHOWN_RECORDS = 100;

/** Room for what a column usually holds; a table with more columns than fit scrolls sideways. */
const WIDTHS: Partial<Record<ColumnInfo["type"], number>> = { text: 190, memo: 240, datetime: 160, choices: 190, choice: 150 };
const NARROW = 120;
const NAME_WIDTH = 240;
const STATUS_WIDTH = 210;
const LINK_WIDTH = 170;

interface PreviewPanelProps {
    plan: PlanStore;
    /** Card labels by node id. */
    labels: Record<string, string>;
    /** What became of the last change to a record. Kept outside, so that a refused text is still named after another tab was open. */
    notice: PreviewNotice | null;
    onNotice: (notice: PreviewNotice | null) => void;
}

export interface PreviewNotice {
    lines: PasteLine[];
    refused: boolean;
    nodeId: string;
    scenario: Scenario;
    /** The plan it is about: another one that is loaded can have a card with the same id. */
    revision: number;
}

/** The data preview tab: the records the selected card would create, computed without Dataverse, each with values of its own if the user gives it some. */
export function PreviewPanel({ plan, labels, notice, onNotice }: PreviewPanelProps) {
    const messages = useMessages();
    const m = messages.preview;
    const scenario = useStore(plan, (s) => s.scenario);
    const tables = useStore(plan, (s) => s.tables);
    const revision = useStore(plan, (s) => s.revision);
    const seed = useStore(plan, (s) => s.seed);
    const selected = useStore(plan, (s) => s.selected);
    const [now] = useState(() => new Date());
    const preview = useMemo(() => previewRun(scenario, tables, { seed, now, maxPerCard: SHOWN_RECORDS }), [scenario, tables, seed, now]);

    const node = scenario.nodes.find((n) => n.id === selected);
    const detail = node && tables[node.table];
    // It is gone as soon as the plan is another one; a refused text stays until the user goes on.
    const isNew = notice?.nodeId === selected && notice.scenario === scenario;
    const isLeft = notice?.refused && notice.revision === revision && notice.nodeId in labels;
    const shown = isNew || isLeft ? notice : null;
    const status = (hint: string) => (
        <span
            role="status"
            className={`preview-status${shown ? "" : " resting"}${shown?.refused ? " refused" : ""}`}
            title={shown || hint === "" ? undefined : hint}
        >
            {shown?.refused && <Icon name="alert" size={14} />}
            {shown && shown.nodeId !== selected && `${labels[shown.nodeId] ?? ""}: `}
            {shown
                ? shown.lines.map((line) => (
                      <Fragment key={line.text}>
                          <PasteLineText {...line} />{" "}
                      </Fragment>
                  ))
                : hint}
        </span>
    );
    if (!node || !detail || node.existing)
        return (
            <>
                {shown && <div className="dock-filters">{status("")}</div>}
                <p className="dock-note">{node?.existing ? m.existing : m.pickCard}</p>
            </>
        );

    const records = preview.records.filter((r) => r.nodeId === node.id);
    const total = recordTotals(scenario).get(node.id) ?? 0;
    const label = labels[node.id] ?? node.table;
    const nameColumn = prefixColumn(detail);
    const prefix = runPrefix(preview.runId);
    const recordOf = (number: number) => node.records?.[number];

    // The column with the prefix names the records, so it comes first; then the columns of the card, in its order.
    const onCard = [nameColumn, ...Object.keys(node.fields)];
    const placeOf = (c: ColumnInfo) => (onCard.includes(c.logicalName) ? onCard.indexOf(c.logicalName) : onCard.length);
    const values = detail.columns
        .filter((c) => records.some((r) => c.logicalName in r.values))
        .sort((a, b) => placeOf(a) - placeOf(b))
        .map((c): GridColumn => {
            const kind = editableKind(c);
            const named = c.logicalName === nameColumn;
            return {
                key: c.logicalName,
                title: c.displayName,
                width: named ? NAME_WIDTH : (WIDTHS[c.type] ?? NARROW),
                ...(named ? { prefix } : {}),
                takes: kind === null || kind === "image" ? null : c,
                cells: records.map((r) => {
                    const value = r.values[c.logicalName];
                    const text = value === undefined ? "" : valueText(c, value);
                    return { text: named && text.startsWith(prefix) ? text.slice(prefix.length) : text, own: recordOf(r.number)?.fields?.[c.logicalName] };
                }),
            };
        });
    const choices = statusChoices(detail.columns);
    const statuses = choices.map((c) => ({
        value: statusKey(c),
        label: `${c.stateLabel}: ${c.reasonLabel}`,
        status: { state: c.state, reason: c.reason },
    }));
    const statusText = (number: number) => {
        const status = statusOf(node, number) ?? initialStatus(detail);
        return statuses.find((s) => s.status.state === status?.state && s.status.reason === status.reason)?.label ?? messages.card.statusDefault;
    };
    const statusColumn: GridColumn = {
        key: STATUS_COLUMN,
        title: messages.card.status,
        width: STATUS_WIDTH,
        takes: "status",
        cells: records.map((r) => ({ text: statusText(r.number), own: recordOf(r.number)?.status })),
    };
    // The run fills these in with the user or the business unit, the same for every record.
    const filled = new Map(ownLookups(scenario, node, detail).map((o) => [o.lookup.column, messages.card.lookupOwn[o.own]]));
    const links = detail.lookups
        .filter((l) => filled.has(l.column) || records.some((r) => l.column in r.links))
        .map((l): GridColumn => {
            const target = (link: { nodeId: string; number: number } | undefined) =>
                link ? `${labels[link.nodeId] ?? ""} ${String(link.number)}` : (filled.get(l.column) ?? "");
            return {
                key: l.column,
                title: l.displayName,
                width: LINK_WIDTH,
                takes: null,
                cells: records.map((r) => ({ text: target(r.links[l.column]), own: undefined })),
            };
        });
    const columns = [...values, ...(choices.length > 0 ? [statusColumn] : []), ...links];

    const say = (lines: PasteLine[], refused: boolean) => onNotice({ lines, refused, nodeId: node.id, revision, scenario: plan.getState().scenario });
    const read = (text: string, place: PastePlace) => pasteRecords(scenario, node.id, detail, text, place);
    const describe = (result: PasteResult, done: boolean) => pasteLines(result, { nodeId: node.id, before: node.count, detail, done }, messages);
    const apply = (text: string, place: PastePlace) => {
        const result = read(text, place);
        if (!result) return;
        plan.getState().pasteRecords(node.id, text, place);
        say(describe(result, true), false);
    };
    const startingAt = (record: number): PastePlace => ({ record, columns: columns.flatMap((c) => (c.takes === null ? [] : [c.key])) });

    return (
        <>
            <div className="dock-filters">
                <span className="preview-run">{m.runId(preview.runId)}</span>
                <button type="button" className="btn" onClick={() => plan.getState().reseed()}>
                    {m.reroll}
                </button>
                <PasteDialog
                    firstRecord={firstFreeRecord(scenario, node.id)}
                    describe={(text, record) => {
                        const result = read(text, startingAt(record));
                        return { lines: result ? describe(result, false) : [], fits: (result?.records.length ?? 0) > 0 };
                    }}
                    onApply={(text, record) => apply(text, startingAt(record))}
                />
                {total > records.length && (
                    <span className="preview-hint">
                        {m.showing(records.length, total, changedRecords(node, total).filter((r) => r.number > records.length).length)}
                    </span>
                )}
                {status(m.hint)}
            </div>
            <RecordGrid
                key={node.id}
                plan={plan}
                nodeId={node.id}
                detail={detail}
                label={m.tableLabel(label)}
                columns={columns}
                records={records.length}
                statuses={statuses}
                onRefused={(reason) => (reason === null ? onNotice(null) : say([{ text: reason, lost: false }], true))}
                onPaste={apply}
            />
        </>
    );
}

/** How many cells that could not be read are named one by one. */
const NAMED_CELLS = 3;

/** What pasted rows do (or did, once `done`) to a card, a sentence each: what they fill, and everything that is lost by them. */
function pasteLines(result: PasteResult, card: { nodeId: string; before: number; detail: TableDetail; done: boolean }, messages: Messages): PasteLine[] {
    const m = messages.preview.paste;
    const nameOf = (column: string) =>
        column === STATUS_COLUMN ? messages.card.status : (card.detail.columns.find((c) => c.logicalName === column)?.displayName ?? column);
    const count = result.scenario.nodes.find((n) => n.id === card.nodeId)?.count ?? 0;
    const total = recordTotals(result.scenario).get(card.nodeId) ?? 0;
    const unread = result.unread.slice(0, NAMED_CELLS).map((c) => m.unreadCell(c.text, nameOf(c.column), c.record));
    const done = [
        ...(result.records.length > 0 ? [(card.done ? m.filled : m.fills)(result.records, result.columns.map(nameOf))] : []),
        // Rows that all lie beyond the card say nothing about its columns.
        ...(result.records.length === 0 && result.left < result.rows ? [m.nothing] : []),
        ...(count !== card.before ? [m.count(total)] : []),
    ];
    const lost = [
        ...(result.replaced.length > 0 ? [(card.done ? m.replaced : m.replaces)(result.replaced)] : []),
        ...(result.notNames.length > 0 ? [m.notNames(result.notNames)] : []),
        ...(result.unread.length > 0 ? [m.unread(unread, result.unread.length - unread.length)] : []),
        ...(result.unknown.length > 0 ? [m.noColumn(result.unknown)] : []),
        ...(result.left > 0 ? [m.rowsLeft(result.left, result.most)] : []),
    ];
    return [...done.map((text) => ({ text, lost: false })), ...lost.map((text) => ({ text, lost: true }))];
}
