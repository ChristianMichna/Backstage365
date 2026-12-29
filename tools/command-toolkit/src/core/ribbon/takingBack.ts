/** Takes one change of a draft back and keeps the others. */
import { everyControl, everyList, everyPlace, type AppBar, type BarControl } from "./appBar";
import { groupChanges, type ChangeGroup } from "./changeGroups";
import { ownButtons, type OwnButton } from "./ownButtons";
import type { OwnRibbon, RibbonPart } from "./ownRibbon";
import { inTime, moveButton, type Place } from "./placing";
import { definitionsIn, placeOf, referencesIn } from "./references";
import { mapInside } from "./ribbonEdits";
import type { XmlElement } from "../xml/xml";
import { contestedPlaces, withoutChanges, type RibbonChange } from "./ribbonChanges";
import { hasOnlyNewNumbers, comparePlaces } from "./pushedAside";
import type { Surroundings } from "./surroundings";

/** The places a part brings along, and the ones it names. */
function placesOf({ id, xml }: Pick<RibbonPart, "id" | "xml">) {
    const places = (all: Array<{ what: string; id: string }>) => all.flatMap((each) => (each.what === "place" ? [each.id] : []));
    return { made: places(definitionsIn(id, xml)), named: places(referencesIn(xml)) };
}

/** How often a ribbon makes each place, and those it names without making them or uses twice. */
function placesIn(ribbon: OwnRibbon) {
    const places = ribbon.parts.map(placesOf);
    const counts = new Map<string, number>();
    for (const place of places.flatMap(({ made }) => made)) counts.set(place, (counts.get(place) ?? 0) + 1);
    return { counts, open: new Set([...places.flatMap(({ named }) => named.filter((place) => !counts.has(place))), ...contestedPlaces(ribbon)]) };
}

/** The places that are neither as in one of the two states nor as in the other: a button is gone or there twice, or a menu for it is missing. */
function brokenPlaces(rest: OwnRibbon, base: OwnRibbon, draft: OwnRibbon): Set<string> {
    const now = placesIn(rest);
    const states = [base, draft].map(placesIn);
    const isOdd = (place: string) => {
        const count = now.counts.get(place) ?? 0;
        const known = states.map(({ counts }) => counts.get(place) ?? 0);
        return count < Math.min(...known) || count > Math.max(...known);
    };
    const made = states.flatMap(({ counts }) => [...counts.keys()]);
    return new Set([...made.filter(isOdd), ...[...now.open].filter((place) => !states.some(({ open }) => open.has(place)))]);
}

const nameOf = ({ part: { kind, id } }: RibbonChange) => `${kind}|${id}`;

/**
 * What a user sees in the bar of both states but not in the rest, with the menus it stood in. A button of Microsoft can be lost, too: the hide
 * goes with the move into the bar, while an own version of its menu comes without it.
 */
function lostFrom(rest: AppBar, [base, draft]: [AppBar, AppBar]): string[] {
    const seenIn = (bar: AppBar) => new Set(everyControl(bar).flatMap(({ id, isHidden }) => (isHidden ? [] : [id])));
    const [now, old, current] = [rest, base, draft].map(seenIn);
    const isLost = (id: string) => old?.has(id) && current?.has(id) && !now?.has(id);
    return everyPlace(base).flatMap(({ control, menus }) => (isLost(control.id) ? [control.id, ...menus.map(({ id }) => id)] : []));
}

/** The states around a change to take back. */
interface States {
    base: OwnRibbon;
    draft: OwnRibbon;
    /** The open bar with the changes of a ribbon. Null while it is not there. */
    barOf: (ribbon: OwnRibbon) => AppBar | null;
}

/** The actions that come before the one that makes their place, each with the one that does. Dataverse would drop them. */
function tooEarlyIn({ parts }: OwnRibbon): Map<string, string> {
    const actions = parts.filter(({ xml }) => xml.name === "CustomAction");
    const timeOf = ({ xml }: RibbonPart) => Number(xml.attributes.Sequence);
    const made = actions.map((part) => ({ part, places: placesOf(part).made }));
    return new Map(
        actions.flatMap((part) => {
            const makers = made.filter((each) => each.part !== part && each.places.includes(placeOf(part.xml)));
            const [first] = makers;
            return first && makers.every((each) => timeOf(part) < timeOf(each.part)) ? [[part.id, first.part.id] as const] : [];
        }),
    );
}

/** A draft without some of its changes. */
interface Rest {
    ribbon: OwnRibbon;
    /** Those that make no sense without them and go along, such as a button that has left a menu and the menu that no longer has it. */
    along: ChangeGroup[];
    /** Those of them that lose more than the button that goes back. */
    losingMore: ChangeGroup[];
}

/**
 * Those that lose more than the change that is taken back: not a menu that has only lost the button, or got another number with it.
 * The XML has to say so, too, because not every change has a fact.
 */
function losingMore(along: ChangeGroup[], group: ChangeGroup, after: AppBar, now: AppBar): ChangeGroup[] {
    const ids = new Set(group.facts.map(({ button }) => button.id));
    const orderIn = (bar: AppBar, list: string) => idsIn(bar, list).filter((id) => !ids.has(id));
    const isInPlace = (list: string | null) => list !== null && orderIn(after, list).join() === orderIn(now, list).join();
    const isOther = (element: XmlElement) => !ids.has(element.attributes.Id ?? "");
    return along.filter(
        (each) =>
            !hasOnlyNewNumbers(each, (xml) => mapInside(xml, (element) => (isOther(element) ? element : null))) ||
            !each.facts.every(({ kind, button }) => ids.has(button.id) || (kind === "moved" && isInPlace(button.list))),
    );
}

function withoutGroups({ base, draft, barOf }: States, all: ChangeGroup[], taken: ChangeGroup[]): Pick<Rest, "ribbon" | "along"> {
    const [before, after] = [barOf(base), barOf(draft)];
    let gone = taken.flatMap(({ changes }) => changes);
    const names = new Set(gone.map(nameOf));
    const others = all.filter(({ changes }) => !changes.some((change) => names.has(nameOf(change))));
    let left = others;
    for (;;) {
        const rest = withoutChanges(base, draft, gone);
        const now = barOf(rest);
        const broken = brokenPlaces(rest, base, draft);
        if (now && before && after) for (const id of lostFrom(now, [before, after])) broken.add(id);
        const isInvolved = ({ part: { id }, before: old, after: current }: RibbonChange) =>
            [old, current].some((xml) => {
                if (!xml) return false;
                const { made, named } = placesOf({ id, xml });
                return [...made, ...named].some((place) => broken.has(place));
            });
        const next = left.filter(({ changes }) => changes.some(isInvolved));
        // A menu that has moved comes later than before, and so must all that stand in it. What was too early before is not ours to change.
        if (!next.length) {
            const wasEarly = tooEarlyIn(base);
            // By way of the one that makes the place: all that wait for it move by the same amount, so they keep their order among each other.
            const ribbon = [...tooEarlyIn(rest)].reduce((all, [id, maker]) => (wasEarly.has(id) ? all : inTime(all, maker)), rest);
            return { ribbon, along: others.filter((each) => !left.includes(each)) };
        }
        gone = [...gone, ...next.flatMap(({ changes }) => changes)];
        left = left.filter((each) => !next.includes(each));
    }
}

const idsIn = (bar: AppBar, list: string) =>
    everyList(bar)
        .find(({ id, modern }) => id === list || modern === list)
        ?.controls.map(({ id }) => id) ?? [];

/**
 * The order a list should have: the one of the draft, with those that come back beside the ones they stood beside before.
 * @param moved Buttons that stay where the user has moved them, so their old neighbours do not follow them if there are others.
 */
function wantedOrder(
    list: string,
    { before, after, now }: Record<"before" | "after" | "now", AppBar>,
    { comesBack, moved }: Record<"comesBack" | "moved", ReadonlySet<string>>,
): string[] {
    const there = new Set(idsIn(now, list));
    const old = idsIn(before, list).filter((id) => there.has(id));
    const wanted = idsIn(after, list).filter((id) => there.has(id) && !comesBack.has(id));
    old.forEach((id, index) => {
        if (wanted.includes(id)) return;
        const stays = (each: string) => wanted.includes(each) && !moved.has(each);
        const earlier = old.slice(0, index).reverse();
        const [previous, next] = [earlier.find(stays), old.slice(index + 1).find(stays)];
        if (previous === undefined && next !== undefined) wanted.splice(wanted.indexOf(next), 0, id);
        else wanted.splice(wanted.indexOf(previous ?? earlier[0] ?? "") + 1, 0, id);
    });
    return wanted;
}

/** The buttons of a list the user sees. Nobody sees where a hidden one stands, so none of them is a place to go to. */
const seenIn = (bar: AppBar | null, list: string) =>
    bar
        ? everyList(bar)
              .find((each) => each.id === list)
              ?.controls.filter(({ isHidden }) => !isHidden)
        : undefined;

type Beside = Extract<Place, { beside: string }>;

/** Whether a button stands right beside another one, on the side asked for. */
function isBeside(controls: BarControl[], id: string, { beside, side }: Beside): boolean {
    const ids = controls.map((each) => each.id);
    return ids.indexOf(id) - ids.indexOf(beside) === (side === "after" ? 1 : -1);
}

/** Moves the own buttons of a bar until every list has the order it should have. Those that have it already keep their numbers. */
function inWantedOrder(start: OwnRibbon, { base, barOf }: States, wantedIn: (list: string) => string[], surroundings: Surroundings | null): OwnRibbon {
    const first = barOf(start);
    if (!first) return start;
    // The same id may be in the view and in the subgrid.
    const buttonsIn = (ribbon: OwnRibbon) => ownButtons(ribbon).filter(({ location, list }) => location === first.location && list !== null);
    const isFree = ({ isInline }: OwnButton) => !isInline;
    const oldNumbers = new Map(buttonsIn(base).flatMap((each) => (isFree(each) ? [[each.id, each.sequence]] : [])));
    const isNew = ({ id, sequence }: BarControl) => oldNumbers.has(id) && oldNumbers.get(id) !== sequence;

    /** Where a button of a list has to go. Null when it is there. */
    function targetOf(controls: BarControl[], id: string, [previous, next]: [string | undefined, string | undefined]): Beside | null {
        const at = controls.findIndex((control) => control.id === id);
        const [control, ...neighbours] = [controls[at], controls[at - 1], controls[at + 1]];
        // The app knows the order of those that have had the same number before, but not of any others.
        const isUnclear = neighbours.some((each) => control && each?.sequence === control.sequence && (isNew(each) || isNew(control)));
        if (!control || (neighbours[0]?.id === previous && !isUnclear)) return null;
        return previous ? { beside: previous, side: "after" } : next ? { beside: next, side: "before" } : null;
    }

    const movable = buttonsIn(start).filter(isFree);
    return everyList(first).reduce((ordered, { id: list, modern }) => {
        const seen = new Set(seenIn(first, list)?.map(({ id }) => id));
        const wanted = wantedIn(list).filter((id) => seen.has(id));
        const isHere = (id: string) => movable.some((each) => each.id === id && (each.list === list || each.list === modern));
        return wanted.reduce((ribbon, id, index) => {
            const bar = isHere(id) ? barOf(ribbon) : null;
            const controls = seenIn(bar, list);
            const place = controls && targetOf(controls, id, [wanted[index - 1], wanted[index + 1]]);
            // Moving an entry of a menu may write the others into it, so it has to be looked up in the current ribbon.
            const button = place && buttonsIn(ribbon).find((each) => each.id === id);
            if (!button) return ribbon;
            const moved = moveButton(ribbon, bar, button, place, surroundings, base);
            // A move that cannot reach the place goes on to the next one, past buttons that are in order already. So it is dropped.
            return isBeside(seenIn(barOf(moved), list) ?? [], id, place) ? moved : ribbon;
        }, ordered);
    }, start);
}

/**
 * A draft without one of its changes. The others stay where the draft has them, and a button that comes back goes between the ones it stood
 * between: its old number alone would not do, because others may have it by now.
 */
export function takenBack({ base, draft, barOf: drawBar }: States, group: ChangeGroup, surroundings: Surroundings | null): Rest {
    // A bar takes a while to draw, and most of the time the ribbon is the same as before.
    const bars = new Map<OwnRibbon, AppBar | null>();
    const barOf = (ribbon: OwnRibbon) => {
        const bar = bars.has(ribbon) ? bars.get(ribbon) : drawBar(ribbon);
        bars.set(ribbon, bar ?? null);
        return bar ?? null;
    };
    const states = { base, draft, barOf };
    const all = groupChanges(base, draft);
    const [before, after] = [barOf(base), barOf(draft)];
    if (!before || !after) {
        const rest = withoutGroups(states, all, [group]);
        return { ...rest, losingMore: rest.along };
    }
    // Those that have made room get their old numbers back, too. The ones that still have to make room get another one below.
    const { pushedAside, isInPlace } = comparePlaces(all, [base, draft], [before, after]);
    const aside = all.filter((_, index) => pushedAside.has(index));
    const { ribbon, along } = withoutGroups(states, all, [group, ...aside]);

    const own = [...ownButtons(base), ...ownButtons(draft)];
    // One that has not moved keeps its place, whatever else of it is taken back. An entry that is written into a menu has no fact of its own.
    const movedIn = (groups: ChangeGroup[]) => {
        const actions = new Set(groups.flatMap(({ changes }) => changes.map(({ part }) => part.id)));
        const buttons = [...groups.flatMap(({ facts }) => facts.map(({ button }) => button)), ...own.filter(({ action }) => actions.has(action))];
        return new Set(buttons.flatMap((button) => (isInPlace(button) ? [] : [button.id])));
    };
    const comesBack = movedIn([group, ...along]);
    const moved = new Set([...movedIn(all)].filter((id) => !comesBack.has(id)));
    const now = barOf(ribbon) ?? before;
    const wantedIn = (list: string) => wantedOrder(list, { before, after, now }, { comesBack, moved });
    const ordered = inWantedOrder(ribbon, states, wantedIn, surroundings);
    return { ribbon: ordered, along, losingMore: losingMore(along, group, after, barOf(ordered) ?? now) };
}
