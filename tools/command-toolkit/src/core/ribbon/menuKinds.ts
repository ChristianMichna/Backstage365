/**
 * A menu and its entries are of one kind: buttons of the ribbon, or modern commands. A menu Dataverse does not have yet can still become one of
 * the ribbon, with everything in it. Whoever wants to know whether a button fits into a menu asks here.
 */
import { addButton, setAction } from "./commandEditing";
import { addCondition, canHaveCopy } from "./conditionEditing";
import { imageOf, setImage, setText, textsOf, type TextAttribute } from "./editing";
import { sameBar, type BarLocation } from "./location";
import { moveAny, type Base, type Movable } from "./movingOriginals";
import { ownCommands } from "./ownChains";
import { entriesOf, ownButtons, type OwnButton } from "./ownButtons";
import type { OwnRibbon } from "./ownRibbon";
import { deleteButton, isMenuOfModern, menuWith, moveButton, type Place } from "./placing";
import type { ButtonName } from "./ribbonEdits";
import type { Surroundings } from "./surroundings";

/** Whether a button can go into a menu, or why not. */
export type Fit =
    | "fits"
    /** It does once the menu has become a classic one, which it can. */
    | "turnsClassic"
    /** Each of them is for another app, so nobody would see the button. */
    | "otherApp"
    | Misfit;
/** A button and a menu that are not of the same kind. */
export type Misfit =
    /** The button is classic, and Dataverse has the menu as a modern one already. */
    | "publishedModern"
    /** The button is classic, and the menu is for one app only, which no classic one can be. */
    | "forOneApp"
    /** The button is classic, and something in the menu has to stay modern, or the menu around it. */
    | "holdsModern"
    /** The button is modern. */
    | "classicMenu";

export const isMisfit = (fit: Fit): fit is Misfit => fit !== "fits" && fit !== "turnsClassic" && fit !== "otherApp";

type Button = Omit<Movable, "canBeEntry">;

const entriesWithin = (menu: OwnButton, all: OwnButton[]): OwnButton[] =>
    (menu.menu ?? []).flatMap((list) => entriesOf(all, list)).flatMap((entry) => [entry, ...entriesWithin(entry, all)]);

/** Whether nothing gets lost when a menu is written as one of the ribbon. */
function canTurn(ribbon: OwnRibbon, menu: OwnButton, { barOf, published }: Pick<Base, "barOf" | "published">): boolean {
    const old = new Set(ownButtons(published).map(({ id }) => id));
    const commands = ownCommands(ribbon);
    const canBeClassic = ({ id, command, modern }: OwnButton) => {
        const { conditions = [], actions = [] } = commands.get(command ?? "") ?? {};
        const isReadable = actions.every((action) => action.kind === "javascript" && action.unread === undefined);
        return !old.has(id) && !modern?.app && isReadable && conditions.every((condition) => canHaveCopy(ribbon, condition, false));
    };
    const isInMenu = menu.list !== null && isMenuOfModern(ribbon, barOf(ribbon), menu.list) !== null;
    return !isInMenu && [menu, ...entriesWithin(menu, ownButtons(ribbon))].every(canBeClassic);
}

/** Tells of every button whether it fits into the menu with this list. */
export function fitsInto(ribbon: OwnRibbon, list: string, base: Pick<Base, "barOf" | "published">): (button: Button) => Fit {
    const own = ownButtons(ribbon);
    const ownMenu = own.find((each) => each.menu?.includes(list));
    const menu = ownMenu ?? menuWith(list, [], base.barOf(ribbon));
    const isPublished = !ownMenu || ownButtons(base.published).some(({ id }) => id === ownMenu.id);
    const forNew = () => (menu?.modern?.app ? "forOneApp" : ownMenu && canTurn(ribbon, ownMenu, base) ? "turnsClassic" : "holdsModern");
    const forClassic = isPublished ? "publishedModern" : forNew();
    return ({ id, action }) => {
        const button = own.find((each) => each.id === id && each.action === action);
        if (menu && Boolean(menu.modern) !== Boolean(button?.modern)) return menu.modern ? forClassic : "classicMenu";
        const apps = [menu?.modern?.app, button?.modern?.app].flatMap((app) => app?.id ?? []);
        return new Set(apps).size > 1 ? "otherApp" : "fits";
    };
}

const TEXTS: TextAttribute[] = ["LabelText", "ToolTipTitle", "ToolTipDescription"];

interface Turned {
    ribbon: OwnRibbon;
    /** The new ids of the menu, of its entries and of their lists, by the old ones. */
    ids: Map<string, string>;
    /** The menu, by its new id and by its old one. */
    menu: { id: string; was: string };
}

/** Writes a new modern menu as one of the ribbon, in the same place and with the same entries. */
function asClassic(ribbon: OwnRibbon, menu: OwnButton, base: Base & { surroundings: Surroundings }): Turned {
    const { barOf, published, prefix, surroundings } = base;
    const all = ownButtons(ribbon);
    const commands = ownCommands(ribbon);
    const ids = new Map<string, string>();

    function write(draft: OwnRibbon, old: OwnButton, location: BarLocation, place: Place): { ribbon: OwnRibbon; button: ButtonName } {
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
        const placed = moveButton(whole, barOf(whole), button, place, surroundings, published);
        const into = ownButtons(placed).find(({ id }) => id === button.id)?.menu?.[0];
        ids.set(old.id, button.id);
        if (!old.menu || into === undefined) return { ribbon: placed, button };
        old.menu.forEach((list) => ids.set(list, into));
        const entries = old.menu.flatMap((list) => entriesOf(all, list));
        return { ribbon: entries.reduce((result, entry) => write(result, entry, location, { into }).ribbon, placed), button };
    }
    const written = write(ribbon, menu, menu.location ?? "form", { beside: menu.id, side: "after" });
    return { ribbon: deleteButton(written.ribbon, menu, surroundings), ids, menu: { id: written.button.id, was: menu.id } };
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
    const { surroundings } = base;
    const list = listAt(ribbon, place, location);
    const menu = list === null ? undefined : ownButtons(ribbon).find((each) => each.menu?.includes(list));
    if (!surroundings || list === null || !menu || fitsInto(ribbon, list, base)(button) !== "turnsClassic")
        return { ribbon: moveAny(ribbon, button, place, base), turned: null };
    const { ribbon: classic, ...turned } = asClassic(ribbon, menu, { ...base, surroundings });
    const to = (id: string) => turned.ids.get(id) ?? id;
    const moved = moveAny(classic, button, "into" in place ? { into: to(place.into) } : { ...place, beside: to(place.beside) }, base);
    return moved === classic ? { ribbon, turned: null } : { ribbon: moved, turned };
}
