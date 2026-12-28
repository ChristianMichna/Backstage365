/**
 * A menu and its entries are of one kind: buttons of the ribbon, or modern commands. A menu Dataverse does not have yet can still become one of
 * the ribbon, with everything in it. Whoever wants to know whether a button fits into a menu asks here.
 */
import { elementsOf, withDescendants } from "../xml/xml";
import type { AppBar } from "./appBar";
import { versionsOf } from "./appVersions";
import { addButton, setAction } from "./commandEditing";
import { addCondition, canHaveCopy } from "./conditionEditing";
import { imageOf, setImage, setText, textsOf, type TextAttribute } from "./editing";
import { sameBar, type BarLocation } from "./location";
import { moveAny, type Base, type Movable } from "./movingOriginals";
import { ownCommands } from "./ownChains";
import { entriesOf, ownButtons, type OwnButton } from "./ownButtons";
import type { OwnRibbon } from "./ownRibbon";
import { deleteButton, fitsApp, isMenuOfModern, menuWith, moveButton, type Place } from "./placing";
import { isActionOf, type ButtonName } from "./ribbonEdits";
import type { Surroundings } from "./surroundings";

/** Whether a button can go into a menu, or why not. */
export type Fit =
    | "fits"
    /** It does once the menu has become a classic one, which it can. */
    | "turnsClassic"
    | Misfit;
export type Misfit =
    /** Each of them is for another app, so nobody would see the button. */
    | "otherApp"
    /** The button is modern, and the menu is not. */
    | "classicMenu"
    /** The button is classic, and Dataverse has the menu as a modern one already. */
    | "publishedModern"
    /** The button is classic, and the menu is for one app only, which no classic one can be. */
    | "forOneApp"
    /** The button is classic, and the menu or something in it can only be modern. */
    | "holdsModern"
    /** The button is classic, and an app has its own version of the menu, which goes with modern ones only. */
    | "hasVersion"
    /** The button is classic, and too little is known yet to make the menu one, for example its place. */
    | "notLoaded";

export const isMisfit = (fit: Fit): fit is Misfit => fit !== "fits" && fit !== "turnsClassic";

type Button = Omit<Movable, "canBeEntry">;

const TEXTS: TextAttribute[] = ["LabelText", "ToolTipTitle", "ToolTipDescription"];

/** What the elements of a menu may say so that nothing gets lost. One from the history may say more. */
const SAYS = ["Id", "Command", "Sequence", "ModernImage", ...TEXTS];
const KNOWN: Record<string, string[]> = { Button: SAYS, FlyoutAnchor: SAYS, Menu: ["Id"], MenuSection: ["Id", "Sequence"], Controls: ["Id"] };

const entriesWithin = (menu: OwnButton, all: OwnButton[]): OwnButton[] =>
    (menu.menu ?? []).flatMap((list) => entriesOf(all, list)).flatMap((entry) => [entry, ...entriesWithin(entry, all)]);

/** Whether everything that is known about a menu can be said in the ribbon as well. */
function canBeClassic(ribbon: OwnRibbon, menu: OwnButton, published: OwnRibbon): boolean {
    const old = new Set(ownButtons(published).map(({ id }) => id));
    const commands = ownCommands(ribbon);
    return [menu, ...entriesWithin(menu, ownButtons(ribbon))].every((button) => {
        const { conditions = [], actions = [] } = commands.get(button.command ?? "") ?? {};
        const written = ribbon.parts.filter(isActionOf(button)).flatMap(({ xml }) => elementsOf(xml).flatMap(elementsOf).flatMap(withDescendants));
        return (
            !old.has(button.id) &&
            textsOf(ribbon, button, "LabelText").some(({ text }) => text) &&
            written.every(({ name, attributes }) => Object.keys(attributes).every((attribute) => KNOWN[name]?.includes(attribute))) &&
            (button.menu === null || button.menu.length === 1) &&
            actions.every((action) => action.kind === "javascript" && action.unread === undefined) &&
            conditions.every((condition) => canHaveCopy(ribbon, condition, false))
        );
    });
}

interface Turned {
    ribbon: OwnRibbon;
    /** The new ids of the menu, of its entries and of their lists, by the old ones. */
    ids: Map<string, string>;
    /** The menu, by its new id and by its old one. */
    menu: { id: string; was: string; isElsewhere: boolean };
}

/** Writes a new modern menu as one of the ribbon, in the same place and with the same entries. Null when there is no place for one. */
function asClassic(ribbon: OwnRibbon, menu: OwnButton, base: Base & { surroundings: Surroundings }): Turned | null {
    const { barOf, published, prefix, surroundings } = base;
    const all = ownButtons(ribbon);
    const commands = ownCommands(ribbon);
    const location = menu.location ?? "form";
    const ids = new Map<string, string>();

    /** @param into The list an entry goes into. The menu itself gets its place later. */
    function write(draft: OwnRibbon, old: OwnButton, into: string | null): { ribbon: OwnRibbon; button: ButtonName } | null {
        const kind = old.menu ? "menu" : "button";
        const { ribbon: added, button } = addButton(draft, published, { kind, location, prefix, label: old.label, isModern: false }, surroundings);
        const texts = TEXTS.flatMap((attribute) => textsOf(ribbon, old, attribute).map((each) => ({ attribute, ...each })));
        const languages = [...new Set(texts.flatMap(({ language }) => language ?? []))];
        const named = texts.reduce((result, { text, ...field }) => setText(result, button, field, text, surroundings, languages), added);
        const { actions = [], conditions = [] } = commands.get(old.command ?? "") ?? {};
        const acting = actions.reduce(
            (result, action, index) => (action.kind === "javascript" ? setAction(result, button, index, action, surroundings) : result),
            setImage(named, button, imageOf(ribbon, old)),
        );
        const whole = conditions.reduce((result, condition) => addCondition(result, button, condition, prefix, surroundings), acting);
        const placed = into === null ? whole : moveButton(whole, null, button, { into }, surroundings, published);
        if (into !== null && placed === whole) return null;
        ids.set(old.id, button.id);
        const list = ownButtons(placed).find(({ id }) => id === button.id)?.menu?.[0];
        if (!old.menu || list === undefined) return { ribbon: placed, button };
        old.menu.forEach((each) => ids.set(each, list));
        const entries = old.menu.flatMap((each) => entriesOf(all, each));
        const filled = entries.reduce<OwnRibbon | null>((result, entry) => result && (write(result, entry, list)?.ribbon ?? null), placed);
        return filled && { ribbon: filled, button };
    }

    const written = write(ribbon, menu, null);
    if (!written) return null;
    const { button } = written;
    const order = orderOf(barOf(ribbon));
    const at = order.indexOf(menu.id);
    const without = deleteButton(written.ribbon, menu, surroundings);
    const [left, right] = [order[at - 1], order[at + 1]].map((beside) => (beside === undefined ? [] : [beside])) as [string[], string[]];
    // Between its neighbours if possible, and otherwise beyond them.
    const places: Place[] = [
        ...left.map((beside) => ({ beside, side: "after" as const })),
        ...right.map((beside) => ({ beside, side: "before" as const })),
        ...left.map((beside) => ({ beside, side: "before" as const })),
    ];
    const bar = barOf(without);
    const possible = places.map((place) => moveButton(without, bar, button, place, surroundings, published)).filter((each) => each !== without);
    const wanted = order.map((id) => (id === menu.id ? button.id : id)).join();
    const same = possible.find((each) => orderOf(barOf(each)).join() === wanted);
    const placed = same ?? possible[0];
    return placed ? { ribbon: placed, ids, menu: { id: button.id, was: menu.id, isElsewhere: !same } } : null;
}

/** What the user sees in a bar, from left to right. */
const orderOf = (bar: AppBar | null) => bar?.groups.flatMap(({ list }) => list.controls.flatMap(({ id, isHidden }) => (isHidden ? [] : id))) ?? [];

/** The menu of the bar an own menu is in, or the menu itself. They can only change their kind together. */
function outermost(menu: OwnButton, all: OwnButton[]): OwnButton {
    const around = all.find((each) => menu.list !== null && each.menu?.includes(menu.list));
    return around ? outermost(around, all) : menu;
}

/** The ribbon with a modern menu as a classic one, or why that cannot be. */
function turned(ribbon: OwnRibbon, list: string, base: Base): Turned | Misfit {
    const { barOf, published, surroundings } = base;
    const own = ownButtons(ribbon);
    const inner = own.find(({ menu }) => menu?.includes(list));
    if (!inner || ownButtons(published).some(({ id }) => id === inner.id)) return "publishedModern";
    if (inner.modern?.app) return "forOneApp";
    const bar = barOf(ribbon);
    if (!bar || !surroundings) return "notLoaded";
    const menu = outermost(inner, own);
    if (versionsOf(menu, own).length) return "hasVersion";
    const isInOther = menu.list !== null && isMenuOfModern(ribbon, bar, menu.list) !== null;
    const classic = !isInOther && canBeClassic(ribbon, menu, published) ? asClassic(ribbon, menu, { ...base, surroundings }) : null;
    return classic ?? "holdsModern";
}

/** Tells of every button whether it fits into the menu with this list. */
export function fitsInto(ribbon: OwnRibbon, list: string, base: Base): (button: Button) => Fit {
    const own = ownButtons(ribbon);
    const menu = menuWith(list, own, null) ?? menuWith(list, [], base.barOf(ribbon));
    const forClassic = menu?.modern ? turned(ribbon, list, base) : "fits";
    return ({ id, action }) => {
        const button = own.find((each) => each.id === id && each.action === action);
        if (menu && Boolean(menu.modern) !== Boolean(button?.modern)) {
            if (button?.modern) return "classicMenu";
            return typeof forClassic === "string" ? forClassic : "turnsClassic";
        }
        const [app, ofButton] = [menu?.modern?.app, button?.modern?.app];
        if (!app || !button) return "fits";
        return (ofButton && ofButton.id !== app.id) || !fitsApp(ribbon, button, app) ? "otherApp" : "fits";
    };
}

/** The own list a place is in. Only an own menu can become another one. */
function listAt(ribbon: OwnRibbon, place: Place, location: BarLocation): string | null {
    if ("into" in place) return place.into;
    return ownButtons(ribbon).find((button) => button.id === place.beside && sameBar(button.location, location))?.list ?? null;
}

/**
 * Moves an own button, or one of Microsoft. A new modern menu becomes a classic one when it has to for that.
 * @param location The open bar. Another one may have a button with the same id.
 * @returns The same ribbon when the button cannot stand there, or does already. `turned` tells which menu has become a classic one.
 */
export function moveWithKind(
    ribbon: OwnRibbon,
    button: Button,
    place: Place,
    location: BarLocation,
    base: Base,
): { ribbon: OwnRibbon; turned: Omit<Turned, "ribbon"> | null } {
    const own = ownButtons(ribbon);
    const list = listAt(ribbon, place, location);
    const isModern = own.some(({ id, action, modern }) => modern && id === button.id && action === button.action);
    const isInModern = own.some(({ menu, modern }) => modern && list !== null && menu?.includes(list));
    const classic = list !== null && isInModern && !isModern ? turned(ribbon, list, base) : null;
    if (!classic || typeof classic === "string") return { ribbon: moveAny(ribbon, button, place, base), turned: null };
    const to = (id: string) => classic.ids.get(id) ?? id;
    const moved = moveAny(classic.ribbon, button, "into" in place ? { into: to(place.into) } : { ...place, beside: to(place.beside) }, base);
    return moved === classic.ribbon ? { ribbon, turned: null } : { ribbon: moved, turned: { ids: classic.ids, menu: classic.menu } };
}
