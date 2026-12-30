/**
 * The plan being designed: one scenario of the collection, the selected node and the metadata
 * of every table on the canvas. All changes go through the core plan commands.
 */
import { createStore } from "zustand/vanilla";
import type { TableDetail } from "../core/metadata";
import {
    addNode,
    clearField,
    addParty,
    associate,
    canFindBy,
    connect,
    disassociate,
    setAssociationMode,
    setPartyMode,
    removeParty,
    collectionFileName,
    copyCards,
    createCollection,
    DEFAULT_RULES,
    disconnect,
    emptyScenario,
    freeSlot,
    linkOptions,
    linkRefusal,
    markExisting,
    moveBeforeChild,
    moveBesidePartner,
    offsetForCopies,
    moveNode,
    onlyExisting,
    parseCollection,
    pasteRecords,
    partyColumnsOf,
    pasteCards,
    removeNode,
    serializeCollection,
    setAlias,
    setCount,
    setExistingFilter,
    setPool,
    setField,
    setRecordStatus,
    setRecordValue,
    setLocale,
    setLinkMode,
    setScale,
    setEdgeCases,
    setStatus,
    tidyUp,
    type CardClip,
    type CardSizes,
    editableKind,
    numbersOf,
    type CommandResult,
    type FieldSetting,
    type FixedValue,
    type PastePlace,
    type PlanEdge,
    type PlanAssociation,
    type PlanParty,
    type PlanRules,
    type ImportError,
    type LinkOption,
    type PlanError,
    type Position,
    type Scenario,
    type TargetStatus,
} from "../core/plan";
import { exportCode, NotRunnableError, type CodeLanguage } from "../core/export";
import type { Clipboard as SystemClipboard, FileStore } from "../core/ports";
import type { TableDetails } from "./tableDetails";

/** A file dialog or file access failed (not a cancel). */
type FileProblem = "save-failed" | "open-failed" | "code-blocked" | "code-failed" | "copy-failed";

/** Why the last action did not change the plan; cleared by the next change. detail is technical. */
export interface PlanProblem {
    code: PlanError | ImportError | FileProblem;
    detail: string | null;
    /** For a refused text such as 1.500: how to write either number it can mean. */
    numbers?: [thousands: string, fraction: string];
}

/** Copied cards and the lookups the user had opened on them. */
interface Clipboard {
    clip: CardClip;
    shownLookups: Record<string, string[]>;
}

/**
 * What undo restores: the plan and the lookups that stand on the cards without a target, because putting any column on a card or
 * taking it off is a step. Names and the selection are not history.
 */
type Snapshot = Pick<PlanState, "scenario" | "shownLookups">;

/** How many steps undo can go back. */
const HISTORY_LIMIT = 100;

export interface PlanState {
    name: string;
    scenario: Scenario;
    /** Further scenarios of an imported collection; not shown yet, but written back on export. */
    otherScenarios: Scenario[];
    /** The library entry this plan was opened from or last saved to; null for a new, imported or AI-proposed plan. */
    source: string | null;
    /** The card the columns tab and the preview follow: the last one of the selection. */
    selected: string | null;
    /** Every selected card, in the order they were selected. */
    selection: string[];
    /** The link picked on the canvas, if any. Cards and a link are never selected together: picking one drops the other. */
    link: LinkRef | null;
    /** What was copied last; pasting can be repeated, each time a bit further away. Dropped when another plan is opened. */
    clipboard: Clipboard | null;
    /**
     * The lookups and lists of participants the user opened on each card, in the order they were opened (see lookupRows and
     * partyRows). Only the view of a card, not part of the plan (an opened lookup without a target creates nothing), but part of the undo history.
     */
    shownLookups: Record<string, string[]>;
    /**
     * What the canvas measured of each card, so layouts use real heights. Not part of the plan or its history; the canvas
     * keeps it up to date, and a card that was not measured yet is estimated.
     */
    cardSizes: CardSizes;
    /** Metadata per table on the canvas, loaded when the table is added. */
    tables: Record<string, TableDetail>;
    /** What the user lets plans do: a setting of the tool that every plan has to keep to. */
    rules: PlanRules;
    /** Tables whose metadata could not be loaded; their cards cannot be connected. */
    failedTables: string[];
    problem: PlanProblem | null;
    /** Earlier states of the plan, oldest first; undo steps back through them. Cleared when another plan is loaded. */
    past: Snapshot[];
    /** States undone and not yet overwritten by a new change; redo steps forward through them. */
    future: Snapshot[];
    /** Counts the plans loaded or started over, so the canvas knows when to show the whole new plan instead of just revealing a new card. */
    revision: number;
    /** Set when cards were removed and nothing changed since, so the UI can offer Undo; `id` is new for every removal. */
    removed: { id: number; count: number } | null;
    /**
     * Seed of the generated values and the run id: the preview and the run show the same records for
     * the same seed. Random per session, so two developers never get the same run prefix; a run rolls
     * a new seed once it has started, so two runs of one plan never share an id.
     */
    seed: number;
    rename(name: string): void;
    /**
     * The words for a new plan after the language changed. A plan that still has the old default name (and is not a
     * saved collection) takes the new one, so the default name is a text of the language, not a stored English one.
     */
    setDefaults(next: PlanDefaults): void;
    /** False while the plan was never saved and still has the name every new one starts with. */
    hasName(): boolean;
    setRules(rules: PlanRules): void;
    /**
     * Puts a card of the table on the plan, selects it and loads the table's metadata; resolves to the new card's id. The card stands
     * for an existing record when the rules allow nothing else.
     */
    addTable(table: string, position?: Position): Promise<string>;
    select(nodeId: string | null): void;
    /** Selects several cards; the last one becomes `selected`. */
    setSelection(nodeIds: readonly string[]): void;
    /** Picks a link (and drops the card selection), or with null lets go of it. */
    selectLink(link: LinkRef | null): void;
    /** Takes the picked link off the plan (as one step of the history); nothing happens if it is gone already. */
    removeLink(): void;
    /** A card was dragged to `position`: it counts as placed by hand from now on. */
    move(nodeId: string, position: Position): void;
    /** Moves several cards in one change, for example after a selected group was dragged. */
    moveNodes(positions: Record<string, Position>): void;
    /**
     * Arranges the cards by their links (see tidyLayout in core) as one step of the history; selection and everything else
     * stay. With `only` just those cards are arranged among themselves and the rest stays where it is.
     */
    tidyUp(only?: readonly string[]): void;
    /** The canvas reports the measured sizes of its cards (not a plan change, no history). */
    setCardSizes(sizes: CardSizes): void;
    /** Remembers the selected cards for paste; without a selection the clipboard stays as it was. */
    copySelection(): void;
    /** Puts the copied cards on the plan: at `at` (the top left of the group) or below the originals. */
    paste(at?: Position): Promise<void>;
    /** Copies the selected cards right away, below the originals, without touching the clipboard. */
    duplicateSelection(): Promise<void>;
    setCount(nodeId: string, count: number): void;
    /** What a lookup does with the records of the card it points to: "for each", in turn, or the one the card's other links lead to. */
    setLinkMode(edgeId: string, mode: PlanEdge["mode"]): void;
    /** Language of the generated names and places; a language the tool does not know changes nothing. */
    setLocale(locale: string): void;
    /** Factor for the number of records of the whole plan; anything but a whole number from 1 up changes nothing. */
    setScale(scale: number): void;
    setEdgeCases(on: boolean): void;
    setAlias(nodeId: string, alias: string): void;
    remove(nodeId: string): void;
    /** Removes several cards as one step of the history. */
    removeNodes(nodeIds: readonly string[]): void;
    /** Takes back the last change of the plan (not renames, selection or what the clipboard holds). */
    undo(): void;
    /** Applies what undo took back, until the next change. */
    redo(): void;
    /** Opens a lookup or a list of participants as an empty row, ready to be bound by dragging or by choosing a target. */
    showLookup(nodeId: string, column: string): void;
    /** Closes such a row; what it points to is unbound with it. */
    hideLookup(nodeId: string, column: string): void;
    /** True when connect would accept this binding; changes nothing, so a drag can mark valid targets. */
    canConnect(from: string, column: string, to: string): boolean;
    /** Points a column of the card `from` to the card `to`: a lookup, or a list of participants of an activity (to, cc, from …), which can hold several cards. */
    connect(from: string, column: string, to: string): boolean;
    /**
     * Adds a card of `table` left of the card and binds the lookup to it, as one step of the history. The selection stays, unless the
     * new card stands for an existing record: the user has to say which one, so it is selected.
     */
    connectNew(from: string, column: string, table: string): Promise<void>;
    /** Every way to link the two cards when no column is named (see linkOptions in core); none until both tables are read. */
    linkOptions(first: string, second: string): LinkOption[];
    /** Links two cards through the first of their `linkOptions`, for a caller who knows that there is nothing to ask; without one the problem says why. */
    connectAny(from: string, to: string): boolean;
    /** The user has read the problem. */
    dismissProblem(): void;
    disconnect(from: string, column: string): void;
    /** Sets or clears (null) the value of one column of a card's records. */
    setField(nodeId: string, column: string, setting: FieldSetting | null): void;
    setStatus(nodeId: string, status: TargetStatus | null): void;
    /** Gives one record of a card a value of its own; null goes back to what the card says. */
    setRecordValue(nodeId: string, record: number, column: string, value: FixedValue | null): void;
    /** Gives one record of a card a status of its own; null goes back to the one of the card. */
    setRecordStatus(nodeId: string, record: number, status: TargetStatus | null): void;
    /** Puts copied rows into the records of a card, as one step of the history (see pasteRecords in core). */
    pasteRecords(nodeId: string, text: string, place: PastePlace): void;
    /** Makes a card stand for one record that already exists, found by its name until the user picks another column (or a normal card again, if the rules allow one). */
    useExisting(nodeId: string, on: boolean): void;
    /** Names the column and value that find the existing record; a column alone clears the value. */
    setExisting(nodeId: string, column: string, value: string | number | boolean | null): void;
    /** Makes a card for an existing record a pool of `size` matching records (2 or more), handed out in turn or by chance; 1 is one record. */
    setPool(nodeId: string, size: number, order: "turn" | "random"): void;
    /** Links the records of two cards through a many-to-many relationship; false when the plan refuses it. */
    associate(from: string, to: string, relationship: string): boolean;
    setAssociationMode(associationId: string, mode: PlanAssociation["mode"]): void;
    disassociate(associationId: string): void;
    setPartyMode(partyId: string, mode: PlanParty["mode"]): void;
    removeParty(partyId: string): void;
    /** Rolls new generated values. */
    reseed(): void;
    /** Saves the collection file; a cancelled dialog changes nothing. */
    exportCollection(): Promise<void>;
    /** Saves a text the user asked for (a diagram, a description) through the file dialog. */
    exportText(suggestedName: string, text: string): Promise<void>;
    /** Puts the plan as code in the language on the clipboard, with the values the preview shows now; false (and a problem) when the plan has problems or the clipboard refuses. */
    exportCode(language: CodeLanguage, clipboard: SystemClipboard): Promise<boolean>;
    /** Loads the metadata of every card again, for example after the language of the names changed. */
    refreshTables(): Promise<void>;
    /** Replaces the plan with another scenario and loads the metadata of its tables. `source` names the library entry it comes from. */
    loadPlan(name: string, scenario: Scenario, otherScenarios?: Scenario[], source?: string): Promise<void>;
    /** Says which library entry the plan belongs to, e.g. after saving it there; null detaches it. */
    setSource(source: string | null): void;
    /** Starts over with an empty plan. */
    reset(): void;
    /** Replaces the plan with a collection file; a cancelled dialog or a broken file keeps the plan. */
    importCollection(): Promise<void>;
}

/** A link on the canvas: a lookup (by the id of its edge in the plan), a many-to-many link or a participant link (by their ids). */
export type LinkRef = { kind: "lookup"; edgeId: string } | { kind: "association"; id: string } | { kind: "party"; id: string };

export type PlanStore = ReturnType<typeof createPlanStore>;

const linkExists = (scenario: Scenario, link: LinkRef) => {
    if (link.kind === "lookup") return scenario.edges.some((e) => e.id === link.edgeId);
    return (link.kind === "party" ? (scenario.parties ?? []) : (scenario.associations ?? [])).some((a) => a.id === link.id);
};

/** The record without one key. */
const without = <T>(record: Record<string, T>, key: string): Record<string, T> => Object.fromEntries(Object.entries(record).filter(([k]) => k !== key));

/** The opened columns with one more of a card; the same ones when it is open already. */
const withShown = (shown: Record<string, string[]>, nodeId: string, column: string): Record<string, string[]> => {
    const columns = shown[nodeId] ?? [];
    return columns.includes(column) ? shown : { ...shown, [nodeId]: [...columns, column] };
};

/** Picking cards lets go of the link. */
const selectionOf = (ids: readonly string[]) => ({ selection: [...ids], selected: ids[ids.length - 1] ?? null, link: null });

const randomSeed = () => Math.floor(Math.random() * 2 ** 31);

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** What a plan is called until the user names it. The UI passes them in the user's language. */
export interface PlanDefaults {
    collection: string;
    scenario: string;
}

export function createPlanStore(details: TableDetails, files: FileStore, initialDefaults: PlanDefaults, initialRules: PlanRules = DEFAULT_RULES) {
    return createStore<PlanState>()((set, get) => {
        let defaults = initialDefaults;
        /** Counts the removals of this store and is never reset, so a removal id is never used twice (edit() clears `removed`). */
        let removals = 0;
        /**
         * Loads the metadata of tables. With `reload`, tables that are already known are read again and
         * replaced (a failed reload keeps the old entry). A load that finishes after the language of the
         * names changed is dropped: the refresh that came with the change loads the cards again.
         */
        async function loadTables(tables: readonly string[], reload = false): Promise<void> {
            const language = details.languageCode;
            const wanted = [...new Set(tables)].filter((t) => reload || !(t in get().tables));
            const results = await Promise.allSettled(wanted.map(async (t) => [t, await details.get(t)] as const));
            if (details.languageCode !== language) return;
            const loaded = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
            const failed = wanted.filter((_, i) => results[i]?.status === "rejected");
            set((s) => ({
                tables: { ...s.tables, ...Object.fromEntries(loaded) },
                failedTables: [...s.failedTables.filter((t) => !wanted.includes(t)), ...failed.filter((t) => !(t in s.tables))],
            }));
        }

        /**
         * Applies a change and remembers what was before it for undo. A change that leaves the plan and the opened lookups
         * as they were (a card dropped where it already is) is applied without a history entry.
         */
        function edit(update: (s: PlanState) => Partial<PlanState>): void {
            set((s) => {
                const patch = update(s);
                const { scenario, shownLookups } = s;
                const differs = (next: unknown, now: unknown) => next !== undefined && JSON.stringify(next) !== JSON.stringify(now);
                const changes = differs(patch.scenario, scenario) || differs(patch.shownLookups, shownLookups);
                // A picked link that this change took off the plan is not picked any more.
                const stale = patch.scenario !== undefined && patch.link === undefined && s.link !== null && !linkExists(patch.scenario, s.link);
                const base: Partial<PlanState> = { removed: null, ...(stale ? { link: null } : {}), ...patch };
                return changes ? { ...base, past: [...s.past, { scenario, shownLookups }].slice(-HISTORY_LIMIT), future: [] } : base;
            });
        }

        /** Steps from one list of snapshots to the other: the state now goes onto `to`, the newest of `from` becomes current. */
        function step(from: "past" | "future", to: "past" | "future") {
            set((s) => {
                const snapshot = s[from][s[from].length - 1];
                if (!snapshot) return s;
                const target = snapshot.scenario;
                const known = new Set(s.scenario.nodes.map((n) => n.id));
                const restored = target.nodes.map((n) => n.id).filter((id) => !known.has(id));
                const still = s.selection.filter((id) => target.nodes.some((n) => n.id === id));
                return {
                    ...snapshot,
                    [from]: s[from].slice(0, -1),
                    [to]: [...s[to], { scenario: s.scenario, shownLookups: s.shownLookups }],
                    // Bringing a card back selects it, so the user sees what came back.
                    ...selectionOf(restored.length > 0 ? restored : still),
                    // A picked link stays picked while the step leaves it on the plan, so a change to it can be undone and redone in place.
                    ...(restored.length === 0 && still.length === 0 && s.link !== null && linkExists(target, s.link) ? { link: s.link } : {}),
                    removed: null,
                    problem: null,
                };
            });
        }

        const change = (scenario: Scenario) => edit(() => ({ scenario, problem: null }));

        const fail = (code: PlanProblem["code"], detail: string | null = null) => set({ problem: { code, detail } });

        /** Runs a command that needs the metadata of the node's table; refused while it is missing. */
        function applyWithTable(
            nodeId: string,
            command: (scenario: Scenario, table: TableDetail) => CommandResult,
            then?: (scenario: Scenario) => Scenario,
        ): boolean {
            const { scenario, tables } = get();
            const node = scenario.nodes.find((n) => n.id === nodeId);
            const table = node && tables[node.table];
            const result: CommandResult = !node
                ? { ok: false, error: "unknown-node" }
                : table
                  ? command(scenario, table)
                  : { ok: false, error: "metadata-missing" };
            if (!result.ok) {
                fail(result.error);
                return false;
            }
            change(then ? then(result.scenario) : result.scenario);
            return true;
        }

        /** A new card of the table; where the rules allow no new records it stands for an existing one, found by its name. */
        function newCard(scenario: Scenario, table: string, position: Position, byHand = false): ReturnType<typeof addNode> {
            const added = addNode(scenario, table, position, byHand);
            if (!onlyExisting(table, get().rules)) return added;
            const marked = markExisting(added.scenario, added.node.id, true, "name");
            return marked.ok ? { scenario: marked.scenario, node: added.node } : added;
        }

        /** After a lookup was bound the card follows its partner, unless the user placed it by hand; the move is part of the same step. */
        const followPartner = (from: string, to: string) => (scenario: Scenario) => moveBesidePartner(scenario, from, to, get().cardSizes);

        /** Points a column to a card: a lookup has one target, a list of participants takes one more. */
        const bind = (scenario: Scenario, link: { from: string; column: string; to: string }, table: TableDetail): CommandResult =>
            partyColumnsOf(table).some((c) => c.column === link.column)
                ? addParty(scenario, { ...link, mode: "all" }, get().tables)
                : connect(scenario, link, table.lookups);

        /** Puts a clip on the plan, at a place or below the originals, selects the copies and loads the metadata of their tables. */
        async function place(clipboard: Clipboard, at: Position | null): Promise<void> {
            const offset = offsetForCopies(get().scenario, clipboard.clip.nodes, at, get().cardSizes);
            const { scenario, copies } = pasteCards(get().scenario, clipboard.clip, offset);
            const carried = copies.flatMap(({ from, to }) => (clipboard.shownLookups[from] ? [[to, clipboard.shownLookups[from]] as const] : []));
            edit((s) => ({
                scenario,
                ...selectionOf(copies.map((c) => c.to)),
                shownLookups: { ...s.shownLookups, ...Object.fromEntries(carried) },
                problem: null,
            }));
            await loadTables(clipboard.clip.nodes.map((n) => n.table));
        }

        /** The selected cards as a clip, or null when nothing is selected. */
        function clipOfSelection(): Clipboard | null {
            const { scenario, selection, shownLookups } = get();
            const clip = copyCards(scenario, selection);
            if (clip.nodes.length === 0) return null;
            const shown = Object.fromEntries(clip.nodes.flatMap((n) => (shownLookups[n.id] ? [[n.id, shownLookups[n.id] as string[]] as const] : [])));
            return { clip, shownLookups: shown };
        }

        return {
            name: defaults.collection,
            scenario: emptyScenario(defaults.scenario),
            otherScenarios: [],
            source: null,
            selected: null,
            selection: [],
            link: null,
            clipboard: null,
            shownLookups: {},
            cardSizes: {},
            tables: {},
            rules: initialRules,
            failedTables: [],
            problem: null,
            past: [],
            future: [],
            removed: null,
            revision: 0,
            seed: randomSeed(),
            rename(name) {
                set({ name: name.trim() || defaults.collection });
            },
            setDefaults(next) {
                const named = get().hasName();
                defaults = next;
                if (!named) set({ name: next.collection });
            },
            hasName() {
                const { source, name } = get();
                return source !== null || name !== defaults.collection;
            },
            setRules(rules) {
                set({ rules });
            },
            async addTable(table, position) {
                const { scenario, node } = newCard(get().scenario, table, position ?? freeSlot(get().scenario, get().cardSizes), position !== undefined);
                edit(() => ({ scenario, ...selectionOf([node.id]), problem: null }));
                await loadTables([table]);
                return node.id;
            },
            select(nodeId) {
                set(selectionOf(nodeId === null ? [] : [nodeId]));
            },
            setSelection(nodeIds) {
                set(selectionOf(nodeIds));
            },
            selectLink(link) {
                set({ ...selectionOf([]), link });
            },
            removeLink() {
                const { link, scenario } = get();
                if (link === null) return;
                if (link.kind === "association" || link.kind === "party") {
                    edit(() => ({ scenario: (link.kind === "party" ? removeParty : disassociate)(scenario, link.id), link: null, problem: null }));
                    return;
                }
                const edge = scenario.edges.find((e) => e.id === link.edgeId);
                if (edge) edit(() => ({ scenario: disconnect(scenario, edge.from, edge.column), link: null, problem: null }));
            },
            move(nodeId, position) {
                change(moveNode(get().scenario, nodeId, position));
            },
            moveNodes(positions) {
                change(Object.entries(positions).reduce((scenario, [id, position]) => moveNode(scenario, id, position), get().scenario));
            },
            tidyUp(only) {
                change(tidyUp(get().scenario, { sizes: get().cardSizes, ...(only ? { only } : {}) }));
            },
            setCardSizes(sizes) {
                set({ cardSizes: sizes });
            },
            copySelection() {
                const clipboard = clipOfSelection();
                if (clipboard) set({ clipboard });
            },
            async paste(at) {
                const { clipboard } = get();
                if (clipboard) await place(clipboard, at ?? null);
            },
            async duplicateSelection() {
                const clipboard = clipOfSelection();
                if (clipboard) await place(clipboard, null);
            },
            setCount(nodeId, count) {
                change(setCount(get().scenario, nodeId, count));
            },
            setLinkMode(edgeId, mode) {
                const result = setLinkMode(get().scenario, edgeId, mode);
                if (result.ok) change(result.scenario);
                else fail(result.error);
            },
            setLocale(locale) {
                change(setLocale(get().scenario, locale));
            },
            setScale(scale) {
                change(setScale(get().scenario, scale));
            },
            setEdgeCases(on) {
                change(setEdgeCases(get().scenario, on));
            },
            setAlias(nodeId, alias) {
                change(setAlias(get().scenario, nodeId, alias));
            },
            remove(nodeId) {
                get().removeNodes([nodeId]);
            },
            removeNodes(nodeIds) {
                const present = nodeIds.filter((id) => get().scenario.nodes.some((n) => n.id === id));
                if (present.length === 0) return;
                edit((s) => ({
                    scenario: present.reduce(removeNode, s.scenario),
                    ...selectionOf(s.selection.filter((id) => !present.includes(id))),
                    shownLookups: present.reduce(without, s.shownLookups),
                    problem: null,
                    removed: { id: ++removals, count: present.length },
                }));
            },
            undo() {
                step("past", "future");
            },
            redo() {
                step("future", "past");
            },
            showLookup(nodeId, column) {
                edit((s) => ({ shownLookups: withShown(s.shownLookups, nodeId, column) }));
            },
            hideLookup(nodeId, column) {
                edit((s) => {
                    const shown = (s.shownLookups[nodeId] ?? []).filter((c) => c !== column);
                    return {
                        scenario: disconnect(s.scenario, nodeId, column),
                        shownLookups: shown.length > 0 ? { ...s.shownLookups, [nodeId]: shown } : without(s.shownLookups, nodeId),
                        problem: null,
                    };
                });
            },
            canConnect(from, column, to) {
                const { scenario, tables } = get();
                const table = tables[scenario.nodes.find((n) => n.id === from)?.table ?? ""];
                return table !== undefined && bind(scenario, { from, column, to }, table).ok;
            },
            connect(from, column, to) {
                return applyWithTable(from, (scenario, table) => bind(scenario, { from, column, to }, table), followPartner(from, to));
            },
            async connectNew(from, column, table) {
                let card = "";
                const added = applyWithTable(from, (scenario, detail) => {
                    const { scenario: withCard, node } = newCard(scenario, table, { x: 0, y: 0 });
                    card = node.id;
                    const linked = connect(withCard, { from, column, to: node.id }, detail.lookups);
                    return linked.ok ? { ok: true, scenario: moveBeforeChild(linked.scenario, node.id, from, get().cardSizes) } : linked;
                });
                if (!added) return;
                if (onlyExisting(table, get().rules)) get().select(card);
                await loadTables([table]);
            },
            linkOptions(first, second) {
                return linkOptions(get().scenario, first, second, get().tables);
            },
            dismissProblem() {
                set({ problem: null });
            },
            connectAny(from, to) {
                const option = get().linkOptions(from, to)[0];
                if (option) return get().connect(option.from, option.column, option.to);
                fail(linkRefusal(get().scenario, from, to, get().tables));
                return false;
            },
            disconnect(from, column) {
                change(disconnect(get().scenario, from, column));
            },
            setField(nodeId, column, setting) {
                // Taking a column off the card needs no metadata; this also removes columns the environment does not know.
                if (setting === null) {
                    change(clearField(get().scenario, nodeId, column));
                    return;
                }
                const { scenario: current, tables } = get();
                const node = current.nodes.find((n) => n.id === nodeId);
                const info = node && tables[node.table]?.columns.find((c) => c.logicalName === column);
                const applied = applyWithTable(nodeId, (scenario) => (info ? setField(scenario, nodeId, info, setting) : { ok: false, error: "not-editable" }));
                if (applied || !info || setting.kind !== "fixed") return;
                // A whole number takes no fraction, so there is only one thing to write and nothing to ask.
                const fractions = editableKind(info) === "number" && info.type !== "integer" && info.type !== "bigint";
                const numbers = fractions ? numbersOf(String(setting.value)) : null;
                if (numbers) set({ problem: { code: "invalid-value", detail: null, numbers } });
            },
            reseed() {
                set({ seed: randomSeed() });
            },
            associate(from, to, relationship) {
                const { scenario, tables } = get();
                const result = associate(scenario, { from, to, relationship, mode: "all" }, tables);
                if (result.ok) change(result.scenario);
                else fail(result.error);
                return result.ok;
            },
            setAssociationMode(associationId, mode) {
                change(setAssociationMode(get().scenario, associationId, mode));
            },
            disassociate(associationId) {
                change(disassociate(get().scenario, associationId));
            },
            setPartyMode(partyId, mode) {
                change(setPartyMode(get().scenario, partyId, mode));
            },
            removeParty(partyId) {
                const party = get().scenario.parties?.find((p) => p.id === partyId);
                if (!party) return;
                // A list of the table stays on the card, however it got there: taking the wrong card out is often followed by putting the right one in.
                edit((s) => ({
                    scenario: removeParty(s.scenario, partyId),
                    shownLookups: withShown(s.shownLookups, party.from, party.column),
                    problem: null,
                }));
            },
            useExisting(nodeId, on) {
                const { scenario, tables, rules } = get();
                const node = scenario.nodes.find((n) => n.id === nodeId);
                if (!on && node && onlyExisting(node.table, rules)) return;
                const name = tables[node?.table ?? ""]?.columns.find((c) => c.isPrimaryName && canFindBy(c));
                const result = markExisting(scenario, nodeId, on, name?.logicalName);
                if (result.ok) change(result.scenario);
                else fail(result.error);
            },
            setExisting(nodeId, column, value) {
                applyWithTable(nodeId, (scenario, table) => {
                    const info = table.columns.find((c) => c.logicalName === column);
                    return info ? setExistingFilter(scenario, nodeId, info, value) : { ok: false, error: "not-editable" };
                });
            },
            setPool(nodeId, size, order) {
                const result = setPool(get().scenario, nodeId, size, order);
                if (result.ok) change(result.scenario);
                else fail(result.error);
            },
            setStatus(nodeId, status) {
                applyWithTable(nodeId, (scenario, table) => setStatus(scenario, nodeId, status, table.columns));
            },
            setRecordValue(nodeId, record, column, value) {
                applyWithTable(nodeId, (scenario, table) => {
                    const info = table.columns.find((c) => c.logicalName === column);
                    return info ? setRecordValue(scenario, nodeId, record, info, value, table) : { ok: false, error: "not-editable" };
                });
            },
            setRecordStatus(nodeId, record, status) {
                applyWithTable(nodeId, (scenario, table) => setRecordStatus(scenario, nodeId, record, status, table));
            },
            pasteRecords(nodeId, text, place) {
                applyWithTable(nodeId, (scenario, table) => {
                    const pasted = pasteRecords(scenario, nodeId, table, text, place);
                    return pasted ? { ok: true, scenario: pasted.scenario } : { ok: false, error: "unknown-node" };
                });
            },
            async exportCollection() {
                const { name, scenario, otherScenarios } = get();
                try {
                    await files.saveText(collectionFileName(name), serializeCollection(createCollection(name, [scenario, ...otherScenarios])));
                } catch (error) {
                    fail("save-failed", errorText(error));
                }
            },
            async exportText(suggestedName, text) {
                try {
                    await files.saveText(suggestedName, text);
                } catch (error) {
                    fail("save-failed", errorText(error));
                }
            },
            async exportCode(language, clipboard) {
                const { name, scenario, tables, seed, rules } = get();
                let code: string;
                try {
                    code = exportCode({ name, scenario, tables }, { language, seed, now: new Date(), rules });
                } catch (error) {
                    fail(error instanceof NotRunnableError ? "code-blocked" : "code-failed", errorText(error));
                    return false;
                }
                try {
                    await clipboard.copyText(code);
                } catch (error) {
                    fail("copy-failed", errorText(error));
                    return false;
                }
                // A refusal from before is out of date now.
                set({ problem: null });
                return true;
            },
            async importCollection() {
                let text: string | null;
                try {
                    text = await files.openText();
                } catch (error) {
                    fail("open-failed", errorText(error));
                    return;
                }
                if (text === null) return;
                const parsed = parseCollection(text);
                if (!parsed.ok) {
                    fail(parsed.error, parsed.detail);
                    return;
                }
                const [scenario = emptyScenario(defaults.scenario), ...otherScenarios] = parsed.collection.scenarios;
                await get().loadPlan(parsed.collection.name, scenario, otherScenarios);
            },
            async refreshTables() {
                await loadTables(
                    get().scenario.nodes.map((n) => n.table),
                    true,
                );
            },
            async loadPlan(name, scenario, otherScenarios = [], source) {
                set((s) => ({
                    revision: s.revision + 1,
                    name,
                    scenario,
                    otherScenarios,
                    source: source ?? null,
                    ...selectionOf([]),
                    clipboard: null,
                    shownLookups: {},
                    problem: null,
                    past: [],
                    future: [],
                    removed: null,
                }));
                await loadTables(scenario.nodes.map((n) => n.table));
            },
            setSource(source) {
                set({ source });
            },
            reset() {
                set((s) => ({
                    revision: s.revision + 1,
                    name: defaults.collection,
                    scenario: emptyScenario(defaults.scenario),
                    otherScenarios: [],
                    source: null,
                    ...selectionOf([]),
                    clipboard: null,
                    shownLookups: {},
                    problem: null,
                    past: [],
                    future: [],
                    removed: null,
                }));
            },
        };
    });
}
