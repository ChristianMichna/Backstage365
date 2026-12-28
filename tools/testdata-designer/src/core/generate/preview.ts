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
import { createFaker, generateValue, personColumns, type GeneratedValue } from "./values";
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

function cardRecords(
    scenario: Scenario,
    node: PlanNode,
    detail: TableDetail,
    total: number,
    structure: PlanStructure,
    runId: string,
    options: PreviewOptions,
    /** The records of the cards created before this one, by card id and record number: where a pattern finds its parent's values. */
    made: ReadonlyMap<string, PreviewRecord>,
    /** What records without a better name are called, and how many of the cards before this one are called the same. */
    called: { label: string; before: number },
) {
    const locale = scenario.locale ?? DEFAULT_LOCALE;
    const prefix = prefixColumn(detail);
    const edgeCases = scenario.edgeCases === true;
    const edges = scenario.edges.filter((e) => e.from === node.id);
    // Every column draws from a chance of its own: a column that is added or set leaves the values of the others as they were.
    const columns = new Map(
        columnsToFill(node, detail, prefix, edgeCases).map((column) => {
            const random = seededRandom(deriveSeed(options.seed, `${node.id}|${column.logicalName}`));
            return [column.logicalName, { column, random, faker: createFaker(random, locale), addresses: new Set<string>() }] as const;
        }),
    );
    const names = personColumns([...columns.values()].map((c) => c.column));
    /** A value as designed: the run prefix is left off, because the text that uses it has its own. */
    const designed = (value: GeneratedValue | undefined) => {
        const text = String(value ?? "");
        return text.startsWith(runPrefix(runId)) ? text.slice(runPrefix(runId).length) : text;
    };

    return Array.from({ length: Math.min(total, options.maxPerCard ?? total) }, (_, index): PreviewRecord => {
        const number = index + 1;
        // The structure knows which record of the other card each record points to: for each parent record or
        // combination of parent records (the first records belong to the first one), or handed out in turn.
        const links = Object.fromEntries(edges.map((e) => [e.column, { nodeId: e.to, number: structure.parentNumber(e, number, options.seed) }]));
        const values = new Map<string, GeneratedValue | undefined>();
        /** The value of a column of this record, made when it is first asked for: a pattern can need one that comes later. */
        const own = (name: string): string => {
            const entry = columns.get(name);
            if (entry && !values.has(name)) {
                // Columns that need each other are a problem of the plan; here it only has to end.
                values.set(name, undefined);
                values.set(name, make(entry));
            }
            return designed(values.get(name));
        };
        const reference = ({ lookup, column }: PatternReference) => {
            if (lookup === null) return own(column);
            const parent = links[lookup];
            return designed(parent && made.get(recordKey(parent))?.values[column]);
        };
        const person = () => ({ first: names.first ? own(names.first) : "", last: names.last ? own(names.last) : "" });
        const make = ({ column, random, faker, addresses }: { column: ColumnInfo; random: Random; faker: Faker; addresses: Set<string> }) => {
            const name = column.logicalName;
            const setting = node.fields[name];
            const room = name === prefix ? PREFIX_LENGTH : 0;
            const ctx = { faker, locale, number, called: { label: called.label, number: called.before + number }, room, person, addresses };
            const chosen = setting && setting.kind !== "generated" && fitsColumn(column, setting);
            // A column the user set stays as set; the others take the edge value when the plan asks for it.
            const edge = chosen || !edgeCases ? null : edgeValue(column, number, room, isRequired(column) || name === prefix);
            const value = chosen
                ? settingValue(column, setting, { ...ctx, random, now: options.now, total, reference })
                : edge === null
                  ? generateValue(column, random, options.now, ctx)
                  : edge;
            return value !== undefined && name === prefix ? runPrefix(runId) + String(value) : value;
        };
        const filled: Record<string, GeneratedValue> = {};
        for (const name of columns.keys()) {
            own(name);
            const value = values.get(name);
            if (value !== undefined) filled[name] = value;
        }
        for (const [name, value] of Object.entries(attachmentValues(node, detail, number, prefix))) filled[name] = value;
        const record = { nodeId: node.id, number, values: filled, links };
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
            const created = cardRecords(scenario, node, detail, step.total, structure, runId, options, made, { label, before });
            for (const record of created) made.set(recordKey(record), record);
            return created;
        });
    return { runId, records };
}
