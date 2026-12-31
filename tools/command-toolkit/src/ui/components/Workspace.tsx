/** One place of a table: the list, the chains, the details and the preview. */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { DraftState } from "../../app/draftStore";
import type { OpenAppState } from "../../app/openAppStore";
import { draftOf, type RibbonState } from "../../app/ribbonStore";
import type { RecordState } from "../../app/recordStore";
import type { RightsState } from "../../app/rightsStore";
import type { UploadState } from "../../app/uploadStore";
import type { ShownIn, Trial } from "../../core/openApp";
import type { Environment } from "../../core/ports";
import { namesCondition, type ConditionName, type NewButton } from "../../core/ribbon/commandEditing";
import { demandIn, isOthersToo, type ConditionChange, type Demand, type SingleDemand } from "../../core/ribbon/conditionEditing";
import { conditionKey, scriptsIn, type Condition } from "../../core/ribbon/conditions";
import { barIn, counterpartOf, onlyInOneApp, originalOf, ownIn, replacedIn, roleOf, versionsOf } from "../../core/ribbon/appVersions";
import { imageOf, replacesAnother, textsOf } from "../../core/ribbon/editing";
import { hiddenPlace, hiddenPlaces } from "../../core/ribbon/hiding";
import { belongsTo, isModernGroup, locationOf } from "../../core/ribbon/location";
import { movableIn, ownVersions, takenOriginals, isBound, type Movable } from "../../core/ribbon/movingOriginals";
import { offersFor } from "../../core/ribbon/offers";
import { entriesIn, everyControl, type BarControl } from "../../core/ribbon/appBar";
import { actionsOf, otherChanges, ownChains, ownMenusOf, type Chain } from "../../core/ribbon/ownChains";
import { ownButtons, type OwnButton } from "../../core/ribbon/ownButtons";
import type { OwnRibbon } from "../../core/ribbon/ownRibbon";
import { changesBetween } from "../../core/ribbon/ribbonChanges";
import { previewBar, previewOf, situationWith, visibilityWithin, type Situation } from "../../core/ribbon/preview";
import { fitsApp, type Place } from "../../core/ribbon/placing";
import { givenImage, restyledBy } from "../../core/ribbon/restyling";
import { BUILT_IN } from "../../core/ribbon/surroundings";
import { barsOf } from "../../core/ribbon/wholeApp";
import { valuesIn } from "../../core/records";
import { privilegesIn } from "../../core/rights";
import type { Table } from "../../core/solutions";
import { nameOf } from "../changeText";
import { landingOf, type Dragged, type Dropping } from "../dragging";
import { useFeature } from "../features";
import { messagesOfCode, useMessages } from "../i18n";
import { useIsClosed, useLayout } from "../layout";
import { useDeleteKey } from "../useDeleteKey";
import { useUndoKey } from "../useUndoKey";
import { useOpened } from "../useOpened";
import { useIsNarrow } from "../useIsNarrow";
import { usePanelKeys } from "../usePanelKeys";
import {
    chainStates,
    columnsIn,
    conditionStates,
    findingsOf,
    findingsOn,
    lackOf,
    canChangeCommand,
    openMenus,
    placeIn,
    screensAt,
    takesIn,
    withAnswer,
    type Selection,
    barWithDraft,
} from "../workspace";
import { ActionPicker } from "./ActionPicker";
import type { Adding } from "./AddButton";
import { CommandDesigner } from "./CommandDesigner";
import { ButtonEditor } from "./ButtonEditor";
import { TEXT_ATTRIBUTES } from "./TextsField";
import { ChainBoard, type Removal } from "./ChainBoard";
import { ConditionEditor, isCombined, isOpposite } from "./ConditionEditor";
import { ConditionPicker } from "./ConditionPicker";
import { ConditionDetails, DoneButton, Findings, OtherButtonDetails, OwnButtonDetails, Panel } from "./Details";
import { DetailsPanel } from "./DetailsPanel";
import { EmptyBar } from "./EmptyBar";
import { IconPicker } from "./IconPicker";
import { LoadState } from "./LoadState";
import { PreviewDock, situationsAt } from "./PreviewDock";
import { AboutApps, appNoteOf, functionsOf } from "./AppVersions";
import { PanelToggle } from "./PanelToggle";
import { SideList } from "./SideList";
import { Splitter } from "./Splitter";
import { TrialRun } from "./TrialRun";

const NONE: ReadonlySet<string> = new Set();

/**
 * What a condition is about. Different privileges and columns add up, and so do values a column must not have. Null for one that adds up
 * with any other.
 */
function subjectOf(demand: Demand): string | null {
    if (demand.kind === "value" && isOpposite(demand)) return `${demand.kind} ${demand.column} not ${demand.value}`;
    if (demand.kind === "anyOf" || isOpposite(demand)) return null;
    if (demand.kind === "privilege") return `${demand.kind} ${demand.privilege} ${demand.table}`;
    return demand.kind === "value" ? `${demand.kind} ${demand.column}` : demand.kind;
}

interface Props {
    state: RibbonState;
    table: Table;
    drafts: DraftState;
    uploads: UploadState;
    records: RecordState;
    rights: RightsState;
    openApp: OpenAppState;
    environment: Environment | null | undefined;
    /** Whether the host can send modern commands. The extension for VS Code cannot. */
    canAddModern: boolean;
}

export function Workspace({ state, table, drafts, uploads, records, rights, openApp, environment, canAddModern }: Props) {
    const m = useMessages();
    const { own, bar: published, location } = state;
    const [chosenSituation, setChosenSituation] = useState<Situation>(situationsAt(location)[0]);
    const { picked: record, leave: leaveRecord } = records;
    const { user, load: loadRights, leave: leaveRights } = rights;
    const leave = useCallback(() => {
        leaveRecord();
        leaveRights();
    }, [leaveRecord, leaveRights]);
    useEffect(() => leave, [leave]);
    const row = record?.row.status === "ready" ? record.row.value : null;
    /** Null as soon as the record itself is there. */
    const pending = row ? null : record;
    const columns = state.columns.status === "ready" ? state.columns.value : null;
    const isKnown = row !== null && columns !== null && location !== "subgrid" && location !== "top";
    const screens = screensAt(state, location);
    const situation = useMemo(
        (): Situation => ({
            ...(isKnown ? situationWith(location, valuesIn(row, columns)) : chosenSituation),
            screens,
            // Without the record nobody can tell what the user may do with it.
            rights: isKnown && rights.rights.status === "ready" ? rights.rights.value : undefined,
        }),
        [isKnown, row, columns, location, chosenSituation, screens, rights.rights],
    );
    const [answeredNo, setAnsweredNo] = useState(NONE);
    const canCombine = useFeature("combining");
    const canTry = useFeature("trial");
    const canAddClassic = useFeature("classicButtons") || !canAddModern;
    const [picked, setPicked] = useState<Selection | null>(null);
    const isNarrow = useIsNarrow();
    const isListClosed = useIsClosed("list");
    const isPreviewClosed = useIsClosed("preview");
    const areDetailsClosed = useIsClosed("details");
    /** Then they only come when the user needs them, and lie over the chains. */
    const isDrawer = isNarrow || areDetailsClosed;
    /** Whether the user wants to see the details where they lie over the chains. */
    const [isOpen, setIsOpen] = useState(false);
    const [wasDrawer, setWasDrawer] = useState(isDrawer);
    // Whoever puts the details away does not want to see them come back at once.
    if (wasDrawer !== isDrawer) {
        setWasDrawer(isDrawer);
        setIsOpen(false);
    }
    const togglePanel = useLayout((layout) => layout.toggle);
    const showsHidden = useLayout((layout) => layout.showsHidden);
    const main = useRef<HTMLElement>(null);
    const center = useRef<HTMLDivElement>(null);
    /** It stays while the user goes from button to button. */
    const [language, setLanguage] = useState<string | null>(null);

    const base = own.status === "ready" ? own.value : null;
    const ribbon = draftOf(state);
    /** The app the user works on. Null for what all apps share. */
    const { app } = state;
    const { originals } = state;
    const barOfAll = useMemo(() => barWithDraft({ own, bar: published, originals, location }, ribbon), [own, published, originals, location, ribbon]);
    // Only a bar with the buttons of all apps tells which of them have which menu.
    const everyChain = useMemo(() => (ribbon ? ownChains(ribbon, barOfAll) : []), [ribbon, barOfAll]);
    /** Those of every app. */
    const allButtons = useMemo(() => everyChain.map((chain) => chain.button), [everyChain]);
    // From here on the bar is the one the user will get.
    const bar = useMemo(
        () => (published.status === "ready" && barOfAll ? { ...published, value: barIn(app, barOfAll, allButtons) } : published),
        [published, barOfAll, app, allButtons],
    );
    const appBar = bar.status === "ready" ? bar.value : null;
    const buttons = useMemo(() => ribbon && ownIn(app, allButtons), [ribbon, app, allButtons]);
    /** The buttons of Microsoft this ribbon has an own version of. */
    const isVersion = useMemo(() => (ribbon ? ownVersions(ribbon) : () => false), [ribbon]);
    const changes = useMemo(() => {
        // The buttons the ribbon hides stand among the others of their bar, as far as the tool knows them.
        const listed = new Set(appBar && everyControl(appBar).flatMap(({ id, isHidden }) => (isHidden ? [id] : [])));
        const isElsewhere = (place: string | null) => place !== null && (listed.has(place) || !belongsTo(place, location));
        if (!ribbon) return [];
        const inBar = new Set(appBar && everyControl(appBar).map(({ id }) => id));
        const isShown = (restyled: string | null) => restyled !== null && (inBar.has(restyled) || !belongsTo(restyled, location));
        const isReplaced = (place: string | null) => everyChain.some(({ button }) => button.id === place && isVersion(button));
        const all = otherChanges(ribbon, everyChain).map((part) => ({ ...part, hides: hiddenPlace(part, ribbon.table) }));
        return all.filter((part) => !isElsewhere(part.hides) && !isReplaced(part.hides) && !isShown(restyledBy(part.xml)));
    }, [ribbon, everyChain, appBar, location, isVersion]);
    const hidden = useMemo(() => (ribbon ? hiddenPlaces(ribbon, location) : NONE), [ribbon, location]);
    const findings = state.findings.status === "ready" ? state.findings.value : [];
    const assumptions = { table, situation, answeredNo };
    const ownStates = chainStates(
        everyChain.filter(({ button }) => button.location === location && buttons?.includes(button)),
        bar,
        assumptions,
    );
    const preview = useMemo(() => (appBar ? previewBar(appBar, table, situation, answeredNo) : []), [appBar, table, situation, answeredNo]);

    const movable = useMemo(() => {
        if (!ribbon || !appBar) return new Map<string, Movable>();
        // Another place would be one in every app.
        const fixed = new Set(allButtons.flatMap((button) => (roleOf(button, app, allButtons) === "ofTable" ? [button.id] : [])));
        return new Map([...movableIn(ribbon, appBar)].filter(([id]) => !fixed.has(id)));
    }, [ribbon, appBar, app, allButtons]);

    const barLoading = bar.status === "loading" || (bar.status === "ready" && Boolean(bar.outdated));
    /** Those of the open bar. Another one may have a button with the same id. */
    const ownIds = buttons && new Set(ownStates.map(({ chain }) => chain.button.id));
    // Until the user picks something, the first own button is open.
    const first = ownStates[0]?.chain.button.id;
    const isThere = picked && (buttons?.some(({ id }) => id === picked.button) || (appBar && everyControl(appBar).some(({ id }) => id === picked.button)));
    // In another app it may have another version.
    const elsewhere = picked && !isThere ? allButtons.find(({ id }) => id === picked.button) : undefined;
    const counterpart = elsewhere && counterpartOf(elsewhere, buttons ?? []);
    const chosen = (isThere && picked) || (counterpart ? { button: counterpart.id } : first === undefined ? null : { button: first });
    /** A button of the table, while the user works on one app. A change would go to all of them, so they first say what they want. */
    const isOfTable = (button: OwnButton) => roleOf(button, app, allButtons) === "ofTable";
    const isChoosing = chosen?.choosing !== undefined && chosen.choosing !== "trial";
    const cannotChoose = isChoosing && allButtons.some((button) => button.id === chosen.button && isOfTable(button));

    const { surroundings } = state;
    const opened = useOpened(state, chosen?.button ?? null, everyChain);
    /** What the board shows: the own ones, and the one of Microsoft the user has open. */
    const chains = opened
        ? chainStates(
              opened.all.filter((chain) => chain === opened.chain || ownStates.some((each) => each.chain === chain)),
              bar,
              assumptions,
          ).map((each) => (each.chain === opened.chain ? { ...each, isOriginal: true as const } : each))
        : ownStates;
    // An undo may take the condition away, and the button stays.
    const isConditionGone =
        chosen?.condition !== undefined &&
        chains.some(({ chain: { button, conditions } }) => button.id === chosen.button && !conditions.some((each) => conditionKey(each) === chosen.condition));
    const selection = isConditionGone || cannotChoose ? { button: chosen.button } : chosen;
    /** What the user sees of the open button is written in here. */
    const drawn = opened?.ribbon ?? ribbon;
    const isTaken = useMemo(() => (ribbon ? takenOriginals(ribbon, surroundings) : () => false), [ribbon, surroundings]);
    const added = useMemo(() => {
        const old = new Set(base && ownButtons(base).map(({ id }) => id));
        return new Set(allButtons.filter((button) => !old.has(button.id) && !isTaken(button)).map(({ id }) => id));
    }, [base, allButtons, isTaken]);

    /** The buttons as the app has them, without the draft. */
    const publishedChains = useMemo(
        () => (canTry && base ? ownChains(base, published.status === "ready" ? published.value : null) : []),
        [canTry, base, published],
    );
    const shownIn = (chain: Chain, all: Chain[]): ShownIn => {
        const own = all.map(({ button }) => button);
        return { onlyInApp: chain.button.modern?.app ?? null, notInApps: replacedIn(chain.button, own).map((each) => each.app), workedOn: app };
    };
    const trialOf = (id: string): Trial | null => {
        const chain = publishedChains.find(({ button }) => button.id === id);
        if (!chain) return null;
        const { button, conditions, actions } = chain;
        // A call of `isNaN` only loads a script, and says nothing about the button.
        const names = (functions: Array<{ functionName: string }>) =>
            [...new Set(functions.map(({ functionName }) => functionName || "?"))].filter((name) => !BUILT_IN.includes(name));
        return {
            button: button.modern?.nameInApp ?? button.id,
            // The app names it in the language of the user, which may be another one than the tool shows.
            label: (published.status === "ready" && everyControl(published.value).find(({ id }) => id === button.id)?.label) || button.label,
            place: location,
            ...shownIn(chain, publishedChains),
            record: location === "form" && record ? record.name.id : null,
            rules: names(conditions.flatMap(({ checks }) => scriptsIn(checks))),
            actions: names(actions.filter((action) => action.kind === "javascript")),
            language: m.locale,
        };
    };

    const { loadColumns, loadLanguages } = state;
    useEffect(() => void loadLanguages(), [loadLanguages]);
    const looksAt = appBar ? everyControl(appBar).filter(({ id }) => id === selection?.button) : [];
    const needsColumns =
        state.columns.status === "idle" &&
        (record !== null || [...everyChain, ...looksAt].some(({ conditions }) => conditions.some(({ checks }) => columnsIn(checks).length)));
    useEffect(() => {
        if (needsColumns) void loadColumns();
    }, [needsColumns, loadColumns]);

    /** What the rules of the bar ask about the user, as soon as a record is picked. */
    const aboutUser = useMemo(() => {
        if (!record || !appBar) return null;
        const conditions = [...everyChain, ...everyControl(appBar)].flatMap((each) => each.conditions);
        return {
            user: user && user.id,
            table: table.name,
            record: record.name.id,
            asked: privilegesIn(
                conditions.flatMap(({ checks }) => checks),
                table.name,
            ),
        };
    }, [user, record, appBar, everyChain, table]);
    useEffect(() => {
        if (aboutUser) void loadRights(aboutUser);
    }, [aboutUser, loadRights]);

    const selected = chains.find((each) => each.chain.button.id === selection?.button);
    const offers = selected && drawn ? offersFor(selected.chain, everyChain, drawn, appBar) : { own: [], microsofts: [] };
    const take = (condition: Condition) => selected && state.addCondition(selected.chain.button, condition);
    /** Shows the condition the button has then, which another one may have come for. */
    const setCondition = (button: OwnButton, demand: Demand, change?: ConditionChange) => {
        const name = state.setCondition(button, demand, change);
        if (!name) return;
        const openedAs = change && (selection?.openedAs ?? conditionKey(change.name));
        setPicked({ button: button.id, condition: conditionKey(name), openedAs });
    };
    /**
     * Two conditions about the same thing only get into each other's way, so the user goes on at the one that is there. A function can be
     * asked again, because it may get something else.
     */
    const addNew = ({ button, conditions }: Chain, demand: SingleDemand) => {
        const subject = subjectOf(demand);
        const isSame = (each: Condition) => {
            const has = drawn && demandIn(drawn, each);
            return subject !== null && has && subjectOf(has) === subject;
        };
        const same = demand.kind === "javascript" ? undefined : conditions.find(isSame);
        // The user has chosen the value, while the others only begin with a usual one.
        if (same && (demand.kind === "value" || demand.kind === "formState")) setCondition(button, demand, { name: same });
        else if (same) setPicked({ button: button.id, condition: conditionKey(same) });
        else setCondition(button, demand);
    };
    // The menus around the selected one. The app opens none it does not show.
    const around = appBar ? openMenus(appBar, selection?.button) : [];
    const [outermost] = around;
    const menus = previewOf(around, table, situation, answeredNo);
    const looks = around.map((menu, index) => {
        const outer = menus.slice(0, index + 1).map(({ control: { label }, visibility }) => ({ label, visibility }));
        const entries = previewOf(entriesIn(menu), table, situation, answeredNo).map(({ control, visibility }) => ({
            control,
            visibility: visibilityWithin(outer, visibility),
        }));
        return { menu, entries, isOpen: outer.every(({ visibility }) => visibility.visible) };
    });

    // An undo may take the button away.
    const isDrawerOpen = isDrawer && isOpen && Boolean(isThere);
    const open = (next: Selection) => {
        setPicked(next);
        setIsOpen(true);
    };
    /** From outside of the board. The first click shows the chain, as far as the button has one, and the second one the details. */
    const find = (next: Selection) => {
        const hasChain = ownIds?.has(next.button) || (surroundings !== null && state.withCustomized(next.button) !== null);
        setPicked(next);
        setIsOpen(isDrawerOpen || !hasChain || next.button === selection?.button);
    };
    const close = () => {
        setIsOpen(false);
        (center.current?.querySelector<HTMLElement>('article [aria-pressed="true"]') ?? center.current)?.focus();
    };
    const pickNew = (id: string | null) => {
        if (id === null) return;
        // The first text of a button is one in the default language of the environment.
        setLanguage(null);
        open({ button: id, isNew: true });
    };
    /** The usual place of a new button is beside the one the user is at. */
    const usualPlace = (): Place | null => {
        // New ones go into the bar. For the entries of a menu there is a place of its own.
        const inThisBar = chains.map(({ chain }) => chain);
        const ownMenu = selected && ownMenusOf(selected.chain, inThisBar)[0]?.button.id;
        const inApp = outermost ?? (appBar && openMenus(appBar, ownMenu)[0]);
        const beside = inApp?.id ?? ownMenu ?? selection?.button;
        return beside === undefined ? null : { beside, side: "after" };
    };
    /** What new buttons are called: a word in the default language of the environment, where the tool speaks it. */
    const names = messagesOfCode(ribbon?.language, m);
    const add = ({ kind, isModern }: Pick<NewButton, "kind" | "isModern">, place = usualPlace()) => {
        pickNew(state.addButton(kind === "menu" ? names.list.addMenu : names.list.add, place, kind, isModern));
    };
    const adding: Adding = {
        onAdd: state.surroundings && ((wanted) => add(wanted)),
        addable: [...(canAddModern && location !== "top" ? (["modern"] as const) : []), ...(canAddClassic || location === "top" ? (["classic"] as const) : [])],
    };
    const addEntry = (list: string) => pickNew(state.addButton(names.chain.newEntry, { into: list }));

    /** What to say about the last change, the button the board has gone on with, and the draft that came of it. */
    const [done, setDone] = useState<{ text: string; next: string | null; draft: OwnRibbon | null; turned?: { id: string; was: string } } | null>(null);
    /** Goes on with the next button, like any list. */
    const deleteOwn = (button: OwnButton) => {
        const isGone = ({ chain }: (typeof chains)[number]) => [chain, ...ownMenusOf(chain, everyChain)].some((each) => each.button.id === button.id);
        const index = chains.findIndex(({ chain }) => chain.button.id === button.id);
        const next = chains.slice(index).find((each) => !isGone(each)) ?? chains[index - 1];
        setDone({ text: m.chain.deleted(button.label), next: next?.chain.button.id ?? null, draft: state.deleteButton(button) });
        setPicked(next ? { button: next.chain.button.id } : null);
        setIsOpen(false);
    };
    /** The app shows the button of the table again. */
    const leaveVersion = (version: OwnButton, original: OwnButton) => {
        setDone({ text: m.apps.isOfTableAgain(original.label), next: original.id, draft: state.deleteButton(version) });
        setPicked({ button: original.id });
    };
    /** Gives the app its own version. The user goes on there with what they were looking at. */
    const changeHere = (button: OwnButton) => {
        const id = state.addVersion(button);
        if (id !== null) open({ button: id, condition: selection?.condition });
    };
    const appNote = (button: OwnButton) => appNoteOf(button, app, allButtons, m);
    /** An entry may have to wait for the original of its menu. */
    const canShowAgain = (id: string) => state.withShown(id) !== null;
    /** The user goes on with the button of Microsoft. */
    const leaveOwnVersion = (button: OwnButton, isShown: boolean) => {
        // The bar no longer has a hidden entry of an own version of a menu.
        const isEntry = !isShown && !isVersion(button);
        const menu =
            isEntry && appBar
                ? openMenus(appBar, button.id)
                      .filter(({ id }) => id !== button.id)
                      .at(-1)
                : null;
        state.leaveOwnVersion(button, isShown);
        setPicked({ button: menu?.id ?? button.id });
    };
    /** Moves a button and says so when a menu has become a classic one for that. */
    const moveWithMenu = (button: Pick<Movable, "id" | "action">, place: Place) => {
        const turned = state.moveButton(button, place);
        if (!turned?.draft) return null;
        // The bar also knows the ones of Microsoft.
        const known = [...allButtons, ...(appBar ? everyControl(appBar) : []), ...ownButtons(turned.draft)];
        const labelOf = (id: string) => known.find((each) => each.id === id)?.label ?? "";
        setDone({ text: m.chain.turnedClassic(labelOf(turned.id), labelOf(button.id), turned.isElsewhere), next: null, draft: turned.draft, turned });
        return turned;
    };
    const lastDone = state.edits && state.edits.draft === done?.draft ? done : null;
    const undo = () => {
        state.undo();
        // The menu the user is at has its old id again.
        if (lastDone?.turned && lastDone.turned.id === selection?.button) setPicked({ button: lastDone.turned.was });
    };
    const move = (button: Movable, place: Place) => {
        moveWithMenu(button, place);
        // Until the user picks one, it is the first of the bar, and that may be another one now.
        setPicked({ ...(selection?.button === button.id && selection), button: button.id });
    };
    const [dragged, setDragged] = useState<Dragged | null>(null);
    const takesInHere = (list: string, button: string) => takesIn(bar, list, button);
    const dropping: Dropping = {
        dragged,
        isOriginal: (what) => "button" in what && !ownIds?.has(what.button.id),
        landing: (what, place, menu) => landingOf(what, place, menu, state, { ribbon, takesIn: takesInHere }, m),
        onDrop: (what, place) => {
            setDragged(null);
            if ("wanted" in what) add(what.wanted, place ?? undefined);
            else if (place) move(what.button, place);
            else find({ button: what.button.id });
        },
    };
    const removeCondition = (button: OwnButton, condition: Condition) => {
        state.removeCondition(button, condition);
        setPicked({ button: button.id });
    };
    const canRemove = (chain: Chain, condition: ConditionName) =>
        drawn !== null && canChangeCommand(chain) && namesCondition(drawn, chain.button, appBar?.commands ?? {}, condition);
    const removalOf = (): Removal | null => {
        if (!ribbon) return null;
        if (!selected) {
            const other = looksAt.find(({ id, modern }) => !modern && !hidden.has(id) && belongsTo(id, location));
            return other ? { text: m.details.hide, icon: "hidden", run: () => state.hide(other.id) } : null;
        }
        // Until then nobody knows what else needs the parts of the button.
        if (!state.surroundings) return null;
        const { chain } = selected;
        const { button, actions } = chain;
        if (isOfTable(button)) return null;
        if (selection?.choosing === "action") return actions.length === 1 ? { text: m.chain.removeAction, run: () => state.removeAction(button, 0) } : null;
        const condition = selected.conditions.find((each) => conditionKey(each.condition) === selection?.condition)?.condition;
        if (condition) return canRemove(chain, condition) ? { text: m.details.removeCondition, run: () => removeCondition(button, condition) } : null;
        if (isBound(button)) return null;
        if (selected.isOriginal) return { text: m.details.hide, icon: "hidden", run: () => state.hide(button.id) };
        const original = originalOf(button, allButtons);
        if (original) return { text: m.apps.of[button.menu ? "menu" : "button"].useOriginal, icon: null, run: () => leaveVersion(button, original) };
        if (isTaken(button)) return { text: m.details.hide, icon: "hidden", run: () => leaveOwnVersion(button, false) };
        const isEntry = chain.menus.length > 0 || ownMenusOf(chain, everyChain).length > 0;
        return { text: button.menu ? m.details.deleteMenu : isEntry ? m.details.deleteEntry : m.details.delete, run: () => deleteOwn(button) };
    };
    const removal = removalOf();
    useDeleteKey(main, () => {
        const { choosing } = selection ?? {};
        // The user is looking for something new there.
        if (!removal || (choosing && choosing !== "action")) return;
        // What has the focus may go away. The details stay for what is left of the button.
        if (!isDrawerOpen || (!choosing && !selection?.condition)) center.current?.focus();
        removal.run();
    });
    useUndoKey(main, () => state.edits && undo());
    usePanelKeys(main, (area) => {
        if (area !== "details" || !isNarrow) togglePanel(area);
        else if (isDrawerOpen) close();
        else if (selection) open(selection);
    });

    /** An entry of a menu for one app shows in that app only. It has to be known what its menu is for. */
    const canChooseApp = (chain: Chain) => {
        const { modern, id, list } = chain.button;
        if (!modern || !added.has(id) || isOfTable(chain.button)) return false;
        // The name ties the versions together, so none of them can go to another app.
        if (originalOf(chain.button, allButtons) || versionsOf(chain.button, allButtons).length) return false;
        const menus = [...chain.menus, ...ownMenusOf(chain, everyChain).map(({ button }) => button)];
        return isModernGroup(list ?? "") || (menus.length > 0 && menus.every((menu) => !menu.modern?.app));
    };
    const publishedLabel = (button: OwnButton) => {
        const before = base && ownButtons(base).find(({ id, location: place }) => id === button.id && place === button.location);
        return before ? textsOf(base, before, "LabelText") : [];
    };
    /** A button of Microsoft that has only got another icon is still theirs. */
    const restoreIcon = (id: string) => (ribbon && givenImage(ribbon, { id, action: null }) !== null ? () => state.setImage({ id, action: null }, null) : null);
    const editor = (draft: OwnRibbon, { chain, isOriginal = false }: { chain: Chain; isOriginal?: boolean }) => {
        const { button } = chain;
        const original = originalOf(button, allButtons);
        const moving = movable.get(button.id);
        const list = button.menu?.at(-1);
        return (
            <ButtonEditor
                key={button.id}
                languages={{
                    known: state.languages,
                    load: () => void loadLanguages(),
                    chosen: language,
                    byDefault: draft.language,
                    onChoose: setLanguage,
                }}
                readable={appBar?.texts ?? {}}
                texts={TEXT_ATTRIBUTES.map((attribute) => ({ attribute, values: textsOf(draft, button, attribute) }))}
                published={publishedLabel(button)}
                place={moving && appBar ? placeIn(appBar, button.id, assumptions) : null}
                isAtTop={location === "top"}
                appChoice={
                    canChooseApp(chain)
                        ? {
                              app: button.modern?.app ?? null,
                              isInSubgrid: button.location === "subgrid",
                              apps: state.apps,
                              load: state.loadApps,
                              fits: (app) => fitsApp(draft, button, app),
                              onChange: (app) => state.setApp(button, app),
                          }
                        : null
                }
                isMenu={button.menu !== null}
                isModern={button.modern !== undefined}
                onAddEntry={state.surroundings && list !== undefined ? () => addEntry(list) : null}
                isFresh={selection?.isNew ?? false}
                replaces={!isOriginal && replacesAnother(draft, button) && !isVersion(button)}
                onText={(...change) => state.setText(button, ...change)}
                image={imageOf(draft, button)}
                onChangeIcon={() => setPicked({ button: button.id, choosing: "icon" })}
                onMove={(place) => moving && move(moving, place)}
                isOriginal={isOriginal}
                onRestore={isOriginal ? restoreIcon(button.id) : isVersion(button) && state.surroundings ? () => leaveOwnVersion(button, true) : null}
                keepsChanges={isVersion(button) && state.keepsChanges(button)}
                isTaken={isOriginal || isTaken(button)}
                isAppVersion={original !== undefined}
                home={isBound(button) ? homeOf(button.id) : null}
                onDelete={
                    // Until then nobody knows what else needs the command of the button.
                    state.surroundings && !isBound(button)
                        ? () => {
                              if (isOriginal) state.hide(button.id);
                              else if (original) leaveVersion(button, original);
                              else if (isTaken(button)) leaveOwnVersion(button, false);
                              else deleteOwn(button);
                              if (isDrawerOpen) center.current?.focus();
                          }
                        : null
                }
            />
        );
    };

    const calls = everyChain.flatMap(({ actions, conditions }) => [
        ...actions.filter((action) => action.kind === "javascript"),
        ...conditions.flatMap(({ checks }) => scriptsIn(checks)),
    ]);
    const usedScripts = new Set(calls.map(({ library }) => library));
    const scripts = {
        scripts: state.scripts,
        functions: state.functions,
        loadScripts: state.loadScripts,
        loadFunctions: state.loadFunctions,
        isLikely: (script: string) => usedScripts.has(script) || script.startsWith(`${state.solution?.prefix}_`),
    };
    const sources = { table: table.name, location, columns: { of: state.columns, load: loadColumns }, scripts };
    const isChanged = () => ribbon !== null && base !== null && changesBetween(base, ribbon).length > 0;
    /** Only modern commands can have formulas. */
    const designerFor = (chain: Chain, about: "click" | "visibility") =>
        chain.button.modern &&
        environment && (
            <CommandDesigner
                key={chain.button.id}
                table={table}
                environment={environment}
                place={location}
                about={about}
                shownIn={shownIn(chain, everyChain)}
                isChanged={isChanged()}
                openApp={openApp}
                onReload={() => void state.openTable(table, location)}
            />
        );
    const actionPicker = (chain: Chain, problems: ReactNode) => {
        const { button, actions } = chain;
        return (
            <ActionPicker
                key={button.id}
                button={button.label}
                isModern={button.modern !== undefined}
                location={location}
                actions={actions}
                scripts={scripts}
                onSet={(place, action) => state.setAction(button, place, action)}
                onRemove={(place) => state.removeAction(button, place)}
                onMoveUp={(place) => state.moveActionUp(button, place)}
                onDone={() => setPicked({ button: button.id })}
                designer={designerFor(chain, "click")}
                addsClassic={canAddClassic}
            >
                {problems}
            </ActionPicker>
        );
    };

    const iconPicker = (draft: OwnRibbon, button: OwnButton) => (
        <IconPicker
            key={button.id}
            button={button.label}
            isAtTop={location === "top"}
            isModern={button.modern !== undefined}
            current={imageOf(draft, button)}
            icons={state.icons}
            loadIcons={state.loadIcons}
            loadPictures={state.loadPictures}
            upload={uploads.upload}
            solution={state.solution?.displayName ?? ""}
            onUpload={(file) => void uploads.uploadIcon(button, file, environment)}
            isLikely={(name) => name.startsWith(`${state.solution?.prefix}_`)}
            onPick={(image) => state.setImage(button, image)}
            onDone={() => setPicked({ button: button.id })}
        />
    );

    /** The name of the bar a button belongs to, if that is another one: then a ribbon cannot do anything to it here. */
    const homeOf = (id: string) => {
        const home = locationOf(id);
        return home && !belongsTo(id, location) ? m.places[home].name : null;
    };

    /** Why a button of Microsoft does not open. For the others the user already reads why, and one that is about to open needs no reason. */
    const whyClosed = (id: string) => {
        if (hidden.has(id) || !belongsTo(id, location) || (movable.has(id) && !surroundings)) return null;
        // How Microsoft writes a button that has just come back only the app will tell.
        const isBack = base !== null && (hiddenPlaces(base, location).has(id) || ownButtons(base).some((button) => button.id === id));
        return <p className="hint">{isBack ? m.details.later : m.details.cannotMove}</p>;
    };

    /** What a click on a button of Microsoft does, as far as the app tells. */
    const actionsIn = ({ command }: BarControl) => {
        const known = command === null ? undefined : appBar?.commands[command];
        return known ? actionsOf(known) : [];
    };

    const aboutApps = (chain: Chain) =>
        ribbon && <AboutApps chain={chain} chains={everyChain} state={state} onChangeHere={state.surroundings && (() => changeHere(chain.button))} />;

    const details = () => {
        const chain = selected;
        if (!chain) {
            const button = [...preview, ...looks.flatMap(({ entries }) => entries)].find((each) => each.control.id === selection?.button);
            const list = button?.control.menu?.at(-1)?.id;
            return (
                button && (
                    <OtherButtonDetails
                        location={location}
                        kicker={ownIds ? m.details.otherButton : m.chain.button}
                        button={button}
                        conditions={conditionStates(button.control.conditions, assumptions)}
                        isHidden={hidden.has(button.control.id)}
                        isWaiting={hidden.has(button.control.id) && !canShowAgain(button.control.id)}
                        home={homeOf(button.control.id)}
                        onToggle={ribbon && (() => (hidden.has(button.control.id) ? state.showAgain : state.hide)(button.control.id))}
                        onAddEntry={state.surroundings && list !== undefined ? () => addEntry(list) : null}
                        actions={actionsIn(button.control)}
                    >
                        {whyClosed(button.control.id)}
                    </OtherButtonDetails>
                )
            );
        }
        const { button } = chain.chain;
        const isLocked = isOfTable(button);
        const original = originalOf(button, allButtons);
        const inOtherApps = original ? everyChain.flatMap((each) => (each.button === original ? functionsOf(each) : [])) : [];
        if (selection?.choosing === "action") return actionPicker(chain.chain, <Findings of={findingsOf(chain.chain, findings)} />);
        if (selection?.choosing === "icon" && drawn) return iconPicker(drawn, button);
        if (selection?.choosing === "trial" && environment && base)
            return (
                <Panel kicker={button.label} title={m.trial.title} icon={button.icon}>
                    <TrialRun
                        key={button.id}
                        table={table}
                        environment={environment}
                        trial={trialOf(button.id)}
                        isChanged={isChanged()}
                        seenBy={user && user.name}
                        openApp={openApp}
                    />
                    <DoneButton onDone={() => setPicked({ button: button.id })} />
                </Panel>
            );
        if (selection?.choosing === "condition")
            return (
                <ConditionPicker
                    button={button.label}
                    canJoin={chain.chain.conditions.some((each) => drawn && demandIn(drawn, each))}
                    offers={offers}
                    sources={sources}
                    onNew={(demand) => addNew(chain.chain, demand)}
                    onTake={take}
                    onDone={() => setPicked({ button: button.id })}
                    designer={designerFor(chain.chain, "visibility")}
                />
            );
        const condition = chain.conditions.find((each) => conditionKey(each.condition) === selection?.condition);
        if (!condition)
            return (
                <OwnButtonDetails
                    state={chain}
                    findings={findingsOf(chain.chain, findings)}
                    canSwitchOn={!isLocked}
                    onSwitchOn={button.isOff ? () => state.switchOn(button) : null}
                    aboutApps={!canChooseApp(chain.chain) && aboutApps(chain.chain)}
                    inOtherApps={inOtherApps.join() === functionsOf(chain.chain).join() ? [] : inOtherApps}
                    onChooseAction={
                        !isLocked && state.surroundings && lackOf(chain.chain, everyChain) === "incomplete"
                            ? () => setPicked({ button: button.id, choosing: "action" })
                            : null
                    }
                >
                    {drawn && !isLocked && editor(drawn, chain)}
                </OwnButtonDetails>
            );
        const name = condition.condition;
        const demand = drawn && !isLocked && state.surroundings && canChangeCommand(chain.chain) ? demandIn(drawn, name) : null;
        const isForExperts = demand !== null && isCombined(demand) && !canCombine;
        const usedBy = chain.chain.conditions.find((each) => conditionKey(each) === selection?.condition)?.usedBy ?? [];
        return (
            <ConditionDetails
                button={button.label}
                location={location}
                screens={screens}
                user={user && user.name}
                state={condition}
                findings={findingsOn(name, findings)}
                isForExperts={isForExperts}
                sharedWith={usedBy.map(nameOf)}
                onAnswer={(met) => setAnsweredNo(withAnswer(answeredNo, condition.condition, met))}
                onRemove={
                    !isLocked && state.surroundings && canRemove(chain.chain, condition.condition) ? () => removeCondition(button, condition.condition) : null
                }
            >
                {isLocked
                    ? aboutApps(chain.chain)
                    : name.checks.some(({ kind }) => kind === "formula")
                      ? designerFor(chain.chain, "visibility")
                      : drawn &&
                        demand &&
                        state.surroundings &&
                        !isForExperts && (
                            <ConditionEditor
                                key={`${button.id}|${selection?.openedAs ?? conditionKey(name)}`}
                                demand={demand}
                                sources={sources}
                                others={isOthersToo(drawn, name, state.surroundings) ? 0 : usedBy.length}
                                onChange={(next, change) => setCondition(button, next, { name, ...change })}
                            />
                        )}
            </ConditionDetails>
        );
    };
    const panel = details();
    const notKept = drafts.failures.get(table.name);
    const failed = uploads.upload?.result.status === "failed" ? uploads.upload : null;

    return (
        <main
            ref={main}
            className="workspace"
            onKeyDown={({ key, target, defaultPrevented }) => {
                // In a search field it empties the field.
                const isSearching = target instanceof HTMLInputElement && target.type === "search" && target.value !== "";
                if (key === "Escape" && !defaultPrevented && !isSearching && isDrawerOpen) close();
            }}
        >
            <SideList
                bars={barsOf(table.name)}
                location={location}
                app={app?.name ?? null}
                appNote={appNote}
                inOneApp={app ? [] : onlyInOneApp(allButtons.filter((button) => button.location === location))}
                onOpenIn={(app, button) => {
                    state.selectApp(app);
                    setPicked({ button });
                }}
                own={buttons && { buttons, chains: ownStates, changes, others: preview.filter((button) => !ownIds?.has(button.control.id)) }}
                entries={new Map(looks.map(({ menu, entries }) => [menu.id, entries]))}
                checking={state.findings.status === "loading"}
                findings={findings}
                selection={selection}
                onLocation={(next) => {
                    setIsOpen(false);
                    void state.selectLocation(next);
                }}
                onSelect={find}
                {...adding}
                onShowAgain={ribbon && state.showAgain}
                canShowAgain={canShowAgain}
                added={added}
                isTaken={isTaken}
                movable={movable}
                // Without the bar nobody knows the places.
                onDrag={appBar ? setDragged : undefined}
            />
            {!isListClosed && <Splitter panel="list" />}
            <div
                ref={center}
                className="center"
                tabIndex={-1}
                // A click beside the cards puts the drawer away, but not what the user is about to choose there.
                onClick={({ target }) => isDrawerOpen && !selection?.choosing && target instanceof Element && !target.closest("button") && close()}
            >
                <LoadState of={own} onRetry={() => void state.openTable(table, location)} />
                {own.status === "failed" && own.reason === "draftUnread" && (
                    <button type="button" className="button" onClick={() => void state.openWithoutDraft()}>
                        {m.drafts.goOnWithout}
                    </button>
                )}
                {state.findings.status === "failed" && (
                    <LoadState of={state.findings} what={m.findings.failed} onRetry={() => void state.openTable(table, location)} />
                )}
                {notKept !== undefined && (
                    <div className="failure" role="alert">
                        <span>
                            {m.drafts.notKept} {drafts.canRetry ? notKept : m.drafts.noEnvironment}
                        </span>
                        {drafts.canRetry && (
                            <button type="button" className="button" onClick={drafts.retry}>
                                {m.load.retry}
                            </button>
                        )}
                    </div>
                )}
                {state.restored && (
                    <p className="hint" role="status" aria-label={m.drafts.title}>
                        {m.drafts.restored(m.history.when(state.restored.savedAt))} {state.restored.isBehind && m.drafts.isBehind}
                    </p>
                )}
                {failed && (
                    <LoadState
                        of={failed.result}
                        what={m.iconPicker.uploadFailed(failed.file, failed.button.label)}
                        action={m.iconPicker.understood}
                        onRetry={uploads.dismiss}
                    />
                )}
                {ribbon && (
                    <ChainBoard
                        chains={chains}
                        openMenu={around.filter(({ id }) => !ownIds?.has(id)).at(-1) ?? null}
                        barLoading={barLoading}
                        selection={selection}
                        // What the user has open stays the way it is.
                        onSelect={(next) => (next.condition && next.condition === selection?.condition ? setIsOpen(true) : open(next))}
                        onUndo={state.edits && undo}
                        removal={removal}
                        // Only while it is the last thing that has changed.
                        done={lastDone}
                        findings={findings}
                        functions={state.functions}
                        empty={<EmptyBar canCustomize={location !== "top"} {...adding} />}
                        canEdit={state.surroundings !== null}
                        offers={offers.own}
                        onTake={take}
                        onAddEntry={addEntry}
                        isLocked={isOfTable}
                        appNote={(button) => (isOfTable(button) ? "" : appNote(button))}
                        onTakeIn={(button, into) => {
                            const turned = moveWithMenu(button, { into });
                            // The user goes on with the menu, which has another id now.
                            if (turned) setPicked({ button: turned.id });
                        }}
                        takesIn={takesInHere}
                        fitsInto={state.fitsInto}
                        onAddMenu={(beside) => add({ kind: "menu", isModern: false }, beside === null ? undefined : { beside, side: "after" })}
                        dropping={dropping}
                        hidden={hidden}
                        canHide={(id) => belongsTo(id, location)}
                        onHide={state.hide}
                        onShowAgain={state.showAgain}
                        canTry={canTry && environment !== null && base !== null}
                    />
                )}
                {!isPreviewClosed && <Splitter panel="preview" />}
                <PreviewDock
                    app={app?.name ?? null}
                    loading={bar}
                    buttons={preview}
                    menus={showsHidden ? looks : looks.filter(({ isOpen }) => isOpen)}
                    chains={buttons && ownStates}
                    situation={situation}
                    selection={selection}
                    record={
                        // Nobody has seen yet what the app takes from the rows of a subgrid.
                        location === "subgrid" || location === "top"
                            ? null
                            : {
                                  found: records.found,
                                  picked: record && record.name,
                                  loading: pending ? pending.row : state.columns,
                                  onFind: (text) => void records.find(table, text),
                                  onPick: (name) => void records.pick(table, name),
                                  onLeave: leave,
                                  onRetry: () => void (pending ? records.pick(table, pending.name) : loadColumns()),
                                  seenBy: {
                                      found: rights.found,
                                      onFind: (text) => void rights.find(text),
                                      user,
                                      rights: rights.rights,
                                      onPick: rights.seeAs,
                                      onRetry: () => void rights.retry(),
                                  },
                              }
                    }
                    onSituation={(next) => {
                        leave();
                        setChosenSituation(next);
                    }}
                    onSelect={find}
                    movable={movable}
                    onDrag={setDragged}
                    dropping={dropping}
                    onRetry={() => void state.selectLocation(location)}
                />
            </div>
            {panel && (isDrawerOpen || !isDrawer) && (
                <>
                    <Splitter panel="details" isOver={isDrawer} />
                    <DetailsPanel
                        about={[selection?.button, selection?.openedAs ?? selection?.condition, selection?.choosing].join("|")}
                        onClose={isDrawer ? close : null}
                    >
                        {panel}
                    </DetailsPanel>
                </>
            )}
            {areDetailsClosed && !isNarrow && (
                <div className="panel put-away">
                    <PanelToggle panel="details" />
                </div>
            )}
        </main>
    );
}
