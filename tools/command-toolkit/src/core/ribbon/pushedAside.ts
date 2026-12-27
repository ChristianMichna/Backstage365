/** Tells the buttons a user has moved from those that only got another number, because one beside them needed the room. */
import { writeXml, type XmlElement } from "../xml/xml";
import { everyList, type AppBar, type BarControl } from "./appBar";
import type { ChangeGroup } from "./changeGroups";
import { sameBar } from "./location";
import { ownButtons, type OwnButton } from "./ownButtons";
import type { OwnRibbon } from "./ownRibbon";

/** Their numbers are an order the user sees, and nothing gives them another one to make room. */
const CONTAINERS = ["Tab", "Group", "MenuSection"];

const withoutNumbers = (xml: XmlElement): XmlElement => ({
    ...xml,
    attributes: CONTAINERS.includes(xml.name) ? xml.attributes : { ...xml.attributes, Sequence: "" },
    children: xml.children.map((child) => (child.kind === "element" ? withoutNumbers(child) : child)),
});
/** Whether nothing but numbers has changed in what `relevant` leaves over. */
export const hasOnlyNewNumbers = ({ changes }: ChangeGroup, relevant = (xml: XmlElement) => xml) => {
    const said = (xml: XmlElement) => writeXml(relevant(withoutNumbers(xml)));
    return changes.every(({ before, after }) => before && after && said(before) === said(after));
};
/** The heaviest ids that both lists have in the same order. */
function heaviestInOrder(before: string[], after: string[], weightOf: (id: string) => number): string[] {
    const both = after.filter((id) => before.includes(id));
    const best: Array<{ ids: string[]; weight: number }> = [];
    for (const id of both) {
        const place = before.indexOf(id);
        const earlier = best.filter(({ ids }) => before.indexOf(ids.at(-1) ?? id) < place);
        const longest = earlier.reduce((a, b) => (b.weight > a.weight ? b : a), { ids: [] as string[], weight: 0 });
        best.push({ ids: [...longest.ids, id], weight: longest.weight + weightOf(id) });
    }
    return best.reduce((a, b) => (b.weight > a.weight ? b : a), { ids: [] as string[], weight: 0 }).ids;
}

/** The changes of a draft, seen in one bar. */
interface Places {
    /** The same groups, whose facts call exactly those buttons moved that the user sees somewhere else. */
    groups: ChangeGroup[];
    /** The indexes of those that only give buttons another number, while the user still sees them where they were. */
    pushedAside: ReadonlySet<number>;
    /** Whether the user still sees a button where it was, whatever number it has. */
    isInPlace: (button: OwnButton) => boolean;
}

export function comparePlaces(groups: ChangeGroup[], [base, draft]: [OwnRibbon, OwnRibbon], [before, after]: [AppBar, AppBar]): Places {
    const isHere = ({ location }: OwnButton) => sameBar(location, before.location);
    const [old, current] = [base, draft].map((ribbon) => ownButtons(ribbon).filter(isHere));
    const numbered = groups.map((group) => hasOnlyNewNumbers(group));
    const byAction = new Map(groups.flatMap(({ changes }, index) => changes.map(({ part }) => [part.id, index])));
    /** The group each button belongs to that has a place of its own. Others may only tell something about it. */
    const placed = [...(old ?? []), ...(current ?? [])].filter(({ list }) => list !== null);
    const homes = new Map(placed.flatMap(({ id, action }) => (byAction.has(action) ? [[id, byAction.get(action)]] : [])));
    const facts = groups.flatMap((group) => group.facts.filter(({ button }) => isHere(button)));

    const changed = new Set(facts.flatMap(({ button, kind }) => (kind === "moved" ? [] : [button.id])));
    const oldIds = new Set(old?.map(({ id }) => id));

    /** How likely it is that the user has not moved a button. The two states do not tell who has passed whom. */
    function weightIn(size: number, { id, isHidden }: BarControl): number {
        const home = homes.get(id);
        // Without a change of its own there is nothing the user could take back. And nobody sees when a hidden one is passed.
        if (home === undefined) return isHidden ? 0 : (size + 1) ** 2;
        // Other changes show the button anyway, but a move of the one beside it would go unseen.
        if (changed.has(id)) return size + 1;
        // Nobody but the user moves a button of Microsoft.
        return numbered[home] || oldIds.has(id) ? size : 1;
    }

    const oldLists = new Map(everyList(before).map(({ id, controls }) => [id, controls.map((control) => control.id)]));
    const kept = new Set(
        everyList(after).flatMap(({ id: list, controls }) => {
            const weights = new Map(controls.map((control) => [control.id, weightIn(controls.length, control)]));
            return heaviestInOrder(oldLists.get(list) ?? [], [...weights.keys()], (id) => weights.get(id) ?? 0);
        }),
    );
    const isInPlace = (button: OwnButton) => isHere(button) && kept.has(button.id);

    const wasThere = new Set([...oldLists.values()].flat());
    const isTold = ({ id, list }: OwnButton) =>
        facts.some(
            ({ button, kind }) =>
                (button.id === id && ["moved", "added", "version"].includes(kind)) || (kind === "entryOrder" && button.menu?.includes(list ?? "")),
        );
    // A button of Microsoft only gets an own copy where it stands when the user moves it, even if it has come back to its place.
    const isOnlyCopy = ({ kind, button: { id, action } }: ChangeGroup["facts"][number]) => {
        const home = groups[byAction.get(action) ?? -1];
        return kind === "moved" && !oldIds.has(id) && home !== undefined && home.facts.every((fact) => fact.kind === "moved");
    };
    const untold = (current ?? []).filter((button) => button.list !== null && wasThere.has(button.id) && !isInPlace(button) && !isTold(button));
    return {
        groups: groups.map((group, index) => ({
            ...group,
            facts: [
                ...group.facts.filter((fact) => fact.kind !== "moved" || !isInPlace(fact.button) || isOnlyCopy(fact)),
                ...untold.flatMap((button) => (homes.get(button.id) === index ? [{ button, kind: "moved" as const }] : [])),
            ],
        })),
        pushedAside: new Set(
            groups.flatMap(({ button, facts: said }, index) => {
                const all = [...(button ? [button] : []), ...said.map((fact) => fact.button)];
                return numbered[index] && button && all.every(isInPlace) ? [index] : [];
            }),
        ),
        isInPlace,
    };
}
