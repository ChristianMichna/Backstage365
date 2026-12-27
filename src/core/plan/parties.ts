/**
 * The people and things that take part in an activity: sender and recipients of an email, the attendees of an
 * appointment. Dataverse keeps them as rows of `activityparty`, one per record and list; a plan names the list (a
 * column of the activity such as `to`) and the card whose records go in it. Which record takes part comes from the
 * numbers of the records within their cards, the same ones the preview and the run use.
 */
import type { ColumnInfo, TableDetail } from "../metadata";
import { associationCount, associationPairs, perRecord, type AssociationPair } from "./associations";
import type { PlanNode, PlanParty, Scenario } from "./model";

/** Most pairs one link may write; they all go into the create requests of the activities, so more is a data load, not test data. */
export const MAX_PARTIES = 10_000;

/**
 * Dataverse's `participationtypemask` of the lists of an activity. The lists are columns of the activity (the metadata tells
 * which ones a table has), but the mask each one is written with is fixed by Dataverse and not part of the metadata.
 */
const MASKS: Readonly<Record<string, number>> = { from: 1, to: 2, cc: 3, bcc: 4, requiredattendees: 5, optionalattendees: 6, organizer: 7 };

/** Lists that hold one party at most: an email has one sender, an appointment one organizer. */
const SINGLE_PARTY = new Set(["from", "organizer"]);
export const holdsOneParty = (column: string): boolean => SINGLE_PARTY.has(column);

/**
 * The lists some activity record would get more than one participant in, although they hold one: (activity card, column).
 * Counted, not listed, so a huge link costs nothing: every record of a card gets the same number from a link.
 */
export function crowdedLists(scenario: Scenario): Array<{ from: string; column: string }> {
    const sums = new Map<string, number>();
    for (const party of scenario.parties ?? []) {
        if (!SINGLE_PARTY.has(party.column)) continue;
        const key = `${party.from}\u0000${party.column}`;
        sums.set(key, (sums.get(key) ?? 0) + perRecord(scenario, party, { pools: true }));
    }
    return [...sums].filter(([, sum]) => sum > 1).map(([key]) => ({ from: key.split("\u0000")[0] as string, column: key.split("\u0000")[1] as string }));
}

/** A list of an activity that records can be put in on create. */
export interface PartyColumn {
    column: string;
    displayName: string;
    /** What `participationtypemask` says for this list. */
    mask: number;
}

/** The lists of a table: its party list columns that Dataverse takes on create and that we know the mask of. */
export function partyColumnsOf(detail: TableDetail | undefined): PartyColumn[] {
    return (detail?.columns ?? []).flatMap((c: ColumnInfo) => {
        const mask = MASKS[c.logicalName];
        return c.rawType === "PartyListType" && c.isValidForCreate && mask !== undefined ? [{ column: c.logicalName, displayName: c.displayName, mask }] : [];
    });
}

/** The relationship of an activity to its parties, which names the property that carries them in a create request (`email_activity_parties`). */
export function partyRelationshipOf(detail: TableDetail | undefined): string | undefined {
    return detail?.referencedBy.find((r) => r.table === "activityparty" && r.column === "activityid")?.relationship;
}

/** True when records of the table can take part in an activity: Dataverse lets the table's rows be the `partyid` of an activityparty. */
export function canTakePart(detail: TableDetail | undefined): boolean {
    return detail?.referencedBy.some((r) => r.table === "activityparty" && r.column === "partyid") ?? false;
}

/** How many parties a link writes, without listing them. */
export function partyCount(scenario: Scenario, party: Pick<PlanParty, "from" | "to" | "mode">): number {
    return associationCount(scenario, party, { pools: true });
}

/** Which record of the participant card goes in which record of the activity card, in the order the run writes them. */
export function partyPairs(scenario: Scenario, party: Pick<PlanParty, "from" | "to" | "mode">): AssociationPair[] {
    return associationPairs(scenario, party, { pools: true });
}

/** A list of an activity on its card. Unlike a lookup it can hold several cards. */
export interface PartyRow {
    column: string;
    /** Null when the environment does not know the list (an imported plan): it can only be taken off. */
    list: PartyColumn | null;
    links: PlanParty[];
    /** Every card that can be in the list, also the ones that are. */
    fitting: PlanNode[];
    /** The cards that could still be added to the list. */
    candidates: PlanNode[];
}

/** The lists an activity card shows: the ones among `shown` (the columns the user put on the card), then the ones that hold a card without that. */
export function partyRows(scenario: Scenario, nodeId: string, tables: Readonly<Record<string, TableDetail>>, shown: readonly string[]): PartyRow[] {
    const lists = partyColumnsOf(tables[scenario.nodes.find((n) => n.id === nodeId)?.table ?? ""]);
    const linked = (scenario.parties ?? []).filter((p) => p.from === nodeId);
    const columns = new Set([...shown.filter((c) => lists.some((l) => l.column === c)), ...linked.map((p) => p.column)]);
    return [...columns].map((column) => {
        const list = lists.find((l) => l.column === column) ?? null;
        const links = linked.filter((p) => p.column === column);
        const fitting = list === null ? [] : scenario.nodes.filter((n) => n.id !== nodeId && canTakePart(tables[n.table]));
        const isFull = holdsOneParty(column) && links.length > 0;
        return { column, list, links, fitting, candidates: isFull ? [] : fitting.filter((n) => !links.some((l) => l.to === n.id)) };
    });
}

/**
 * What a link drawn between two cards without naming a column can mean when one is an activity and the other can take part in it:
 * sender, recipient or something the activity points to. Only the user knows, so these are the columns to ask for. It does not matter
 * which way the link was drawn. Null when there is nothing to ask: no list is involved, or a lookup fits the way it was drawn.
 */
export function partyLinkChoices(
    scenario: Scenario,
    source: string,
    target: string,
    tables: Readonly<Record<string, TableDetail>>,
): { from: string; to: string; columns: Array<{ column: string; displayName: string }> } | null {
    const lookups = (from: string, to: string) => {
        const table = scenario.nodes.find((n) => n.id === to)?.table;
        const bound = new Set(scenario.edges.filter((e) => e.from === from).map((e) => e.column));
        const all = tables[scenario.nodes.find((n) => n.id === from)?.table ?? ""]?.lookups ?? [];
        return all.filter((l) => l.isValidForCreate && !bound.has(l.column) && l.targets.some((t) => t.table === table));
    };
    const lists = (from: string, to: string) => {
        const node = scenario.nodes.find((n) => n.id === from);
        const all = node && !node.existing ? partyColumnsOf(tables[node.table]) : [];
        const rows = partyRows(
            scenario,
            from,
            tables,
            all.map((c) => c.column),
        );
        return all.filter((c) => rows.some((r) => r.column === c.column && r.candidates.some((n) => n.id === to)));
    };
    const [from, to] = lists(source, target).length === 0 && lookups(source, target).length === 0 ? [target, source] : [source, target];
    const open = lists(from, to);
    return open.length === 0 ? null : { from, to, columns: [...lookups(from, to), ...open].map(({ column, displayName }) => ({ column, displayName })) };
}

/** A participant of one activity record: the link it comes from and the number of the participant's record within its card. */
export interface Participant {
    party: PlanParty;
    number: number;
}

/**
 * The participants of every activity record, by the activity's card and the record's number, in the order they are written:
 * the links in plan order, and within a link the records of the participant card in order.
 */
export function participantsByRecord(scenario: Scenario): Map<string, Map<number, Participant[]>> {
    const result = new Map<string, Map<number, Participant[]>>();
    for (const party of scenario.parties ?? []) {
        const records = result.get(party.from) ?? new Map<number, Participant[]>();
        for (const pair of partyPairs(scenario, party)) {
            const list = records.get(pair.from) ?? [];
            list.push({ party, number: pair.to });
            records.set(pair.from, list);
        }
        result.set(party.from, records);
    }
    return result;
}
