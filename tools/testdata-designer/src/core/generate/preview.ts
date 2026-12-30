/**
 * The records a run would create, computed without Dataverse: values per column, the record
 * each lookup points to, and the run prefix. The run uses the same function, so what the
 * preview shows is what gets created.
 */
import type { Faker } from "@faker-js/faker";
import { isRequired, type ColumnInfo, type TableDetail } from "../metadata";
import {
    buildPlan,
    DEFAULT_LOCALE,
    editableKind,
    fitsColumn,
    leadsTo,
    optionLabels,
    prefixColumn,
    PREFIX_LENGTH,
    planStructure,
    RUN_ID_LENGTH,
    runPrefix,
    type PatternReference,
    type PlanNode,
    type PlanStructure,
    type Scenario,
} from "../plan";
import { attachmentValues } from "./attachment";
import { edgeValue } from "./edgeValues";
import { settingValue } from "./setting";
import { createFaker, generateValue, personColumns, type GeneratedValue, type RecordContext } from "./values";
import { deriveSeed, integerIn, seededRandom, type Random } from "./random";

/** Digits and capitals without look-alikes (0/O, 1/I), safe in FetchXML "like" conditions. */
export const RUN_ID_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

/** The run id for a seed. Callers must use a fresh seed per run, or two runs share a cleanup prefix. */
export function createRunId(seed: number): string {
    const random = seededRandom(deriveSeed(seed, "run-id"));
    return Array.from({ length: RUN_ID_LENGTH }, () => RUN_ID_ALPHABET[integerIn(random, 0, RUN_ID_ALPHABET.length - 1)]).join("");
}

/** The text every record of the run for this seed starts with (TDG-<RunID>-). */
export const runPrefixOf = (seed: number): string => runPrefix(createRunId(seed));

const recordKey = (ref: RecordRef) => `${ref.nodeId}#${String(ref.number)}`;

interface RecordRef {
    nodeId: string;
    /** 1-based number of the record within its card. */
    number: number;
}

export interface PreviewRecord extends RecordRef {
    values: Record<string, GeneratedValue>;
    /** The record each bound lookup points to, by lookup column. */
    links: Record<string, RecordRef>;
}

export interface PreviewOptions {
    seed: number;
    /** Dates are generated around this moment. */
    now: Date;
    /** Records that exist already, by `<card>#<number>`: they stay as they were created, whatever their card says now, and so do the values others take from them. */
    kept?: ReadonlyMap<string, PreviewRecord>;
    /** Only the first records of each card, for a quick look at large plans. */
    maxPerCard?: number;
}

/** Columns that get a value: the card's settings, required columns and the prefix column, in metadata order. */
function columnsToFill(node: PlanNode, detail: TableDetail, prefix: string | null, edgeCases: boolean) {
    // With edge cases every column that takes a value is tried, because the empty and the extreme values are the point.
    return detail.columns.filter((c) => editableKind(c) && (edgeCases || c.logicalName in node.fields || isRequired(c) || c.logicalName === prefix));
}

/** A column that gets a value, with a chance of its own: a column that is added or set leaves the values of the others as they were. */
interface FilledColumn {
    column: ColumnInfo;
    random: Random;
    faker: Faker;
    /** See RecordContext. */
    addresses: Set<string>;
}

/** A card of the run and what its records are made from. */
interface CardOfRun {
    scenario: Scenario;
    node: PlanNode;
    detail: TableDetail;
    total: number;
    /** What records without a better name are called, and how many records of the cards before this one are called the same. */
    called: { label: string; before: number };
    structure: PlanStructure;
    runId: string;
    options: PreviewOptions;
    /** The metadata of every table of the plan, for the labels of a parent's choices. */
    tables: Readonly<Record<string, TableDetail>>;
    /** The records of the cards created before this one, by card id and record number: where a pattern finds its parent's values. */
    made: ReadonlyMap<string, PreviewRecord>;
}

/** The values of record `number` of a card, by column. */
function recordValues(card: CardOfRun, columns: ReadonlyMap<string, FilledColumn>, number: number, links: PreviewRecord["links"]) {
    const { scenario, node, detail, options, called } = card;
    const prefix = prefixColumn(detail);
    const mark = runPrefix(card.runId);
    const names = personColumns([...columns.values()].map((c) => c.column));
    const values = new Map<string, GeneratedValue | undefined>();
    const attached = attachmentValues(node, detail, number, prefix);

    /** A value as designed: the run prefix is left off, because the text that uses it has its own. */
    const designed = (value: GeneratedValue | undefined) => {
        const text = String(value ?? "");
        return text.startsWith(mark) ? text.slice(mark.length) : text;
    };
    /** A value as a text refers to it: a choice and yes or no by their labels, not by the number that is stored. */
    function inWords(column: ColumnInfo | undefined, value: GeneratedValue | undefined): string {
        if (value === undefined) return "";
        if (column?.type === "boolean") return (value === true ? column.trueOption : column.falseOption).label;
        if (column?.type === "choice" || column?.type === "choices") return optionLabels(column.options, value);
        return designed(value);
    }
    /** The value of a column, made when it is first asked for: a pattern can need one that comes later. */
    function valueOf(name: string): GeneratedValue | undefined {
        const filled = columns.get(name);
        if (filled && !values.has(name)) {
            // Columns that need each other are a problem of the plan; the preview of such a plan only has to end.
            values.set(name, undefined);
            values.set(name, make(filled));
        }
        return values.get(name);
    }
    function reference({ lookup, column }: PatternReference): string {
        const named = (of: TableDetail | undefined) => of?.columns.find((c) => c.logicalName === column);
        if (lookup === null) return inWords(named(detail), valueOf(column));
        const parent = links[lookup];
        const table = parent && scenario.nodes.find((n) => n.id === parent.nodeId)?.table;
        return inWords(named(table === undefined ? undefined : card.tables[table]), parent && card.made.get(recordKey(parent))?.values[column]);
    }
    function make({ column, random, faker, addresses }: FilledColumn): GeneratedValue | undefined {
        const name = column.logicalName;
        const setting = node.fields[name];
        const room = name === prefix ? PREFIX_LENGTH : 0;
        /** A name that itself uses this column cannot be used for it. */
        const nameFor = (source: string | undefined) => (source === undefined || leadsTo(node, source, name) ? "" : designed(valueOf(source)));
        const context: RecordContext = {
            faker,
            locale: scenario.locale ?? DEFAULT_LOCALE,
            number,
            called: { label: called.label, number: called.before + number },
            room,
            person: () => ({ first: nameFor(names.first), last: nameFor(names.last) }),
            addresses,
        };
        const chosen = setting && setting.kind !== "generated" && fitsColumn(column, setting);
        // A column the user set stays as set; the others take the edge value when the plan asks for it.
        const edge = chosen || !scenario.edgeCases ? null : edgeValue(column, number, room, isRequired(column) || name === prefix);
        const value = chosen
            ? settingValue(column, setting, { ...context, random, now: options.now, total: card.total, reference })
            : name in attached
              ? attached[name]
              : edge === null
                ? generateValue(column, random, options.now, context)
                : edge;
        // Drawn first all the same, so that the values of the records after this one stay as they were.
        const change = node.records?.[number];
        const own = change?.fields?.[name];
        if (own !== undefined && fitsColumn(column, { kind: "fixed", value: own })) {
            const text = settingValue(column, { kind: "fixed", value: own }, { ...context, random, now: options.now, total: card.total, reference });
            return name === prefix ? mark + String(text) : text;
        }
        return value !== undefined && name === prefix ? mark + String(value) : value;
    }

    const record: Record<string, GeneratedValue> = {};
    for (const name of columns.keys()) {
        const value = valueOf(name);
        if (value !== undefined) record[name] = value;
    }
    // The name and type of a file are there without a column on the card, too.
    return { ...attached, ...record };
}

function cardRecords(card: CardOfRun): PreviewRecord[] {
    const { scenario, node, detail, total, structure, options } = card;
    const edges = scenario.edges.filter((e) => e.from === node.id);
    const columns = new Map(
        columnsToFill(node, detail, prefixColumn(detail), scenario.edgeCases === true).map((column): [string, FilledColumn] => {
            const random = seededRandom(deriveSeed(options.seed, `${node.id}|${column.logicalName}`));
            return [column.logicalName, { column, random, faker: createFaker(random, scenario.locale), addresses: new Set() }];
        }),
    );
    return Array.from({ length: Math.min(total, options.maxPerCard ?? total) }, (_, index): PreviewRecord => {
        const number = index + 1;
        // The structure knows which record of the other card each record points to: for each parent record or
        // combination of parent records (the first records belong to the first one), or handed out in turn.
        const links = Object.fromEntries(edges.map((e) => [e.column, { nodeId: e.to, number: structure.parentNumber(e, number, options.seed) }]));
        const record = { nodeId: node.id, number, values: recordValues(card, columns, number, links), links };
        return options.kept?.get(recordKey(record)) ?? record;
    });
}

/** Every record of the run in creation order. Cards whose table metadata is missing are left out. */
export function previewRun(
    scenario: Scenario,
    tables: Readonly<Record<string, TableDetail>>,
    options: PreviewOptions,
): { runId: string; records: PreviewRecord[] } {
    const runId = createRunId(options.seed);
    const structure = planStructure(scenario);
    const made = new Map<string, PreviewRecord>();
    const labels = new Map<string, number>();
    const records = buildPlan(scenario)
        .flat()
        .flatMap((step) => {
            const node = scenario.nodes.find((n) => n.id === step.nodeId);
            const detail = tables[step.table];
            if (!node || !detail) return [];
            const label = node.alias ?? detail.table.displayName;
            const before = labels.get(label) ?? 0;
            labels.set(label, before + step.total);
            const created = cardRecords({ scenario, node, detail, total: step.total, called: { label, before }, structure, runId, options, made, tables });
            for (const record of created) made.set(recordKey(record), record);
            return created;
        });
    return { runId, records };
}
