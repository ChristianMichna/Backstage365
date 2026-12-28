/**
 * Versions of a modern button for one app. Dataverse has no word for them: a command for one app takes the place of the one of the table that has
 * the same name, and every other app goes on with that one. Nothing else ties the two together, so a later change of one does not reach the
 * other. All of it was measured on a real environment.
 */
import type { App } from "../apps";
import { elementsOf, withDescendants, type XmlElement, type XmlNode } from "../xml/xml";
import { everyControl, type AppBar, type BarControl, type BarList } from "./appBar";
import { isModernGroup, sameBar } from "./location";
import { switchOn } from "./editing";
import { APP, ROW_NAME, rowNameOf } from "./modernParts";
import { CONTROLS, ownButtons, type OwnButton } from "./ownButtons";
import type { OwnRibbon, RibbonPart } from "./ownRibbon";
import { isActionOf, mapInside, newId, type ButtonName } from "./ribbonEdits";
import type { Surroundings } from "./surroundings";

type Versioned = Pick<BarControl, "modern">;

/**
 * Tells which buttons of a bar an app shows.
 * @param app Null for what all apps share.
 * @param all The buttons of the bar.
 */
function shownBy(app: App | null, all: Versioned[]): (button: Versioned) => boolean {
    // A version that is only hidden counts: then the app shows neither of the two.
    const versions = new Set(all.flatMap(({ modern }) => (app && modern?.app?.id === app.id && !modern.isDisabled ? [modern.nameInApp] : [])));
    return ({ modern }) => !modern || (modern.app ? modern.app.id === app?.id : !versions.has(modern.nameInApp));
}

const inBar = (own: OwnButton[], { location }: Pick<AppBar, "location">) => own.filter((button) => sameBar(button.location, location));

/**
 * The bar the way one app shows it, or with what all apps share.
 * @param own Knows also what is switched off, which the bar does not have.
 */
export function barIn(app: App | null, bar: AppBar, own: OwnButton[]): AppBar {
    const isShown = shownBy(app, [...everyControl(bar), ...inBar(own, bar)]);
    const inList = ({ controls, ...list }: BarList): BarList => ({
        ...list,
        controls: controls.filter(isShown).map((control) => (control.menu ? { ...control, menu: control.menu.map(inList) } : control)),
    });
    const groups = bar.groups.map((group) => ({ ...group, list: inList(group.list) }));
    // The app has no group without buttons.
    return { ...bar, groups: groups.filter(({ id, list }) => !isModernGroup(id) || list.controls.length) };
}

const menuAround = ({ list, location }: OwnButton, own: OwnButton[]) =>
    list === null ? undefined : own.find((each) => sameBar(each.location, location) && each.menu?.includes(list));

/** The own buttons one app shows, or those all apps share, in every bar. */
export function ownIn(app: App | null, own: OwnButton[]): OwnButton[] {
    const locations = [...new Set(own.map(({ location }) => location))];
    const shownAt = new Map(
        locations.map((location) => [
            location,
            shownBy(
                app,
                own.filter((each) => each.location === location),
            ),
        ]),
    );
    const isShown = (button: OwnButton): boolean => {
        const menu = menuAround(button, own);
        return shownAt.get(button.location)?.(button) === true && (menu === undefined || isShown(menu));
    };
    return own.filter(isShown);
}

/** Whether a button is for one app because its menu is. */
const comesWithMenu = (button: OwnButton, own: OwnButton[]) => {
    const app = button.modern?.app;
    return Boolean(app) && menuAround(button, own)?.modern?.app?.id === app?.id;
};

/**
 * The button of the table that one for a single app takes the place of. Undefined for one that only this app has, and for an entry that has come
 * along with its menu: without it, the menu of the app would have no such entry.
 */
export function originalOf(button: OwnButton, own: OwnButton[]): OwnButton | undefined {
    const { modern, location } = button;
    if (!modern?.app || comesWithMenu(button, own)) return undefined;
    return own.find((each) => each.location === location && each.modern?.app === null && each.modern.nameInApp === modern.nameInApp);
}

/** The versions single apps have of a button of the table, also those that are switched off. */
export const versionsOf = (button: OwnButton, own: OwnButton[]): OwnButton[] => own.filter((each) => originalOf(each, own) === button);

/** The button that has the place of another one among the buttons of an app: the original, or its version. */
export const counterpartOf = ({ modern, location }: OwnButton, among: OwnButton[]): OwnButton | undefined =>
    modern && among.find((each) => each.location === location && each.modern?.nameInApp === modern.nameInApp);

const appsIn = (own: OwnButton[]): App[] => [...new Map(own.flatMap(({ modern }) => (modern?.app ? [[modern.app.id, modern.app]] : []))).values()];

/**
 * The apps that show something else in the place of a button of the table: a version of it, or a version of a menu around it.
 * @returns With what they show there. Undefined where their menu has no such entry.
 */
export function replacedIn(button: OwnButton, own: OwnButton[]): Array<{ app: App; by: OwnButton | undefined }> {
    return appsIn(own).flatMap((app) => {
        const shown = ownIn(app, own);
        return shown.includes(button) ? [] : [{ app, by: counterpartOf(button, shown) }];
    });
}

/** Whether the app of a button that is gone shows the one of the table in its place now. */
export function isOfTableAgain(button: OwnButton, own: OwnButton[]): boolean {
    const app = button.modern?.app;
    return app ? counterpartOf(button, ownIn(app, own))?.modern?.app === null : false;
}

/**
 * What a button is to the open app, or to all of them while none is open:
 * - `classic`: the same in every app, always
 * - `ofTable`: one for every app, which the open one shows, too
 * - `shared`: the same, while no app is open
 * - `version`: takes the place of one of the table
 * - `withMenu`: an entry that is for one app because its menu is
 * - `onlyHere`: only this app has it
 */
export type Role = "classic" | "ofTable" | "shared" | "version" | "withMenu" | "onlyHere";
export function roleOf(button: OwnButton, app: App | null, own: OwnButton[]): Role {
    if (!button.modern) return "classic";
    if (!button.modern.app) return app ? "ofTable" : "shared";
    if (comesWithMenu(button, own)) return "withMenu";
    return originalOf(button, own) ? "version" : "onlyHere";
}

/** The entries in the version of a menu that the menu of the table does not have. Without the version they are gone. */
export function onlyInVersion(menu: OwnButton, own: OwnButton[]): OwnButton[] {
    const ofTable = own.filter((each) => each.location === menu.location && each.modern?.app === null);
    return own.filter((each) => menuAround(each, own) === menu && !counterpartOf(each, ofTable));
}

/** What single apps have of their own in a menu of the table. */
export const ofAppsIn = (menu: OwnButton, own: OwnButton[]): OwnButton[] => own.filter((each) => each.modern?.app && menuAround(each, own) === menu);

/** The buttons only one app has, without the versions of others and without what comes along with its menu. */
export const onlyInOneApp = (own: OwnButton[]): Array<{ app: App; button: OwnButton }> =>
    own.flatMap((button) => (button.modern?.app && roleOf(button, null, own) === "onlyHere" ? [{ app: button.modern.app, button }] : []));

/** How many versions an app has, and how many buttons nobody else has. */
export function countIn(app: App, own: OwnButton[]): { versions: number; onlyHere: number } {
    const roles = own.flatMap((button) => (button.modern?.app?.id === app.id ? [roleOf(button, null, own)] : []));
    const count = (role: Role) => roles.filter((each) => each === role).length;
    return { versions: count("version"), onlyHere: count("onlyHere") };
}

/** The apps the user can choose from. One that has lost the table may still have buttons for it. */
export function appsToChoose(withTable: App[], own: OwnButton[]): App[] {
    return [...withTable, ...appsIn(own).filter(({ id }) => !withTable.some((each) => each.id === id))];
}

/** The row a control or a group of a menu stands for. The one of a group has the id of its list. */
const rowOf = (element: XmlElement): string | undefined =>
    element.name === "MenuSection" ? elementsOf(element)[0]?.attributes.Id : CONTROLS.has(element.name) ? element.attributes.Id : undefined;
const nameOfRow = (element: XmlElement) => element.attributes[ROW_NAME] ?? rowNameOf(rowOf(element) ?? "");
/** The rows from here on down, without those below one of `stops`. */
const rowsIn = (element: XmlElement, stops: Set<string>): string[] => {
    const row = rowOf(element) ?? "";
    return stops.has(row) ? [] : [...(row ? [row] : []), ...elementsOf(element).flatMap((child) => rowsIn(child, stops))];
};

/** What an app has of its own in a menu of the table, by the rows, and the menu as only this app shows it. */
function menuOf(app: App, menu: XmlElement): { ofApp: Set<string>; asShown: XmlElement } {
    const isOfApp = ({ attributes }: XmlElement) => attributes[APP.id] === app.id && !attributes.isdisabled;
    const inside = elementsOf(menu).flatMap(withDescendants).filter(isOfApp);
    const replaced = new Set(inside.map(nameOfRow));
    const isShown = (each: XmlElement) =>
        rowOf(each) === undefined || isOfApp(each) || (each.attributes[APP.id] === undefined && !replaced.has(nameOfRow(each)));
    return { ofApp: new Set(inside.flatMap((each) => rowOf(each) ?? [])), asShown: mapInside(menu, (each) => (isShown(each) ? each : null)) };
}

/** A control of the table as one of an app, with everything in it. What the app already has in there stays as it is. */
function copyFor(app: App, control: XmlElement, ids: Map<string, string>, ofApp: Set<string>): XmlElement {
    // A menu and a group name their lists after themselves.
    const named = (value: string) => {
        const id = [...ids.keys()].find((each) => [each, `${each}.Menu`, `${each}.Section`].includes(value));
        return id === undefined ? value : value.replace(id, ids.get(id) ?? id);
    };
    const copied = (element: XmlElement): XmlElement => {
        const row = rowOf(element);
        if (row !== undefined && ofApp.has(row)) return element;
        const { Id, Command, [ROW_NAME]: given, ...others } = element.attributes;
        const name = given ?? rowNameOf(row ?? "");
        const attributes = {
            ...(Id !== undefined && { Id: named(Id) }),
            ...(Command !== undefined && { Command: named(Command) }),
            ...others,
            ...(row !== undefined && { [APP.name]: app.name, [APP.id]: app.id }),
            ...(row !== undefined && name !== rowNameOf(ids.get(row) ?? "") && { [ROW_NAME]: name }),
        };
        return { ...element, attributes, children: element.children.map((child) => (child.kind === "element" ? copied(child) : child)) };
    };
    return copied(control);
}

/**
 * Puts the copy of a control beside it. An entry stands in the action of its menu, and so does the copy. A button of the bar gets an action.
 * @param part The action of the control.
 * @param ofApp The rows that have gone into the copy.
 */
function placed(part: RibbonPart, control: XmlElement, copy: XmlElement, ofApp: Set<string>): { left: RibbonPart; action: RibbonPart | null } {
    const definitions = elementsOf(part.xml);
    const isAlone = definitions.some((definition) => elementsOf(definition).includes(control));
    const isOriginal = (child: XmlNode) => child.kind === "element" && child.attributes.Id === control.attributes.Id;
    const xml = mapInside(part.xml, (each) => {
        if (ofApp.has(rowOf(each) ?? "")) return null;
        if (isAlone || each.name !== "Controls") return each;
        return { ...each, children: each.children.flatMap((child) => (isOriginal(child) ? [child, copy] : [child])) };
    });
    const left = { ...part, xml };
    if (!isAlone) return { left, action: null };
    const id = copy.attributes.Id ?? "";
    const children = definitions.map((definition) => ({ ...definition, children: [copy] }));
    return { left, action: { id, xml: { ...part.xml, attributes: { ...part.xml.attributes, Id: id }, children } } };
}

/**
 * Gives one app its own version of a button of the table: a copy that does the same until the user changes it. A menu comes with its groups
 * and entries; those the app already has of its own move there. The conditions and the texts are the same parts; whoever changes one for a
 * single button gets a copy of that part then. A version that is switched off only comes back.
 * @returns Null for a button that is not of the table, or not part of this ribbon.
 */
export function withAppVersion(ribbon: OwnRibbon, name: ButtonName, app: App, surroundings: Surroundings): { ribbon: OwnRibbon; button: ButtonName } | null {
    const all = ownButtons(ribbon);
    const button = all.find(({ id, action }) => id === name.id && action === name.action);
    const part = ribbon.parts.find(isActionOf(name));
    const control = part && withDescendants(part.xml).find((each) => CONTROLS.has(each.name) && each.attributes.Id === name.id);
    if (!control || button?.modern?.app !== null) return null;
    const old = versionsOf(button, all).find(({ modern }) => modern?.app?.id === app.id);
    if (old) return { ribbon: switchOn(ribbon, old), button: old };

    const { ofApp, asShown } = menuOf(app, control);
    // Microsoft puts the app into the same place of the name.
    const ids = new Map(rowsIn(asShown, ofApp).map((id) => [id, newId(ribbon, id.replace(/^[^!]*/, `$&!${app.id}`), surroundings)]));
    const copy = copyFor(app, asShown, ids, ofApp);
    const id = ids.get(name.id) ?? name.id;
    const commands = ribbon.parts.flatMap(({ id: old, xml }): RibbonPart[] => {
        const copied = xml.name === "CommandDefinition" ? ids.get(old) : undefined;
        return copied === undefined ? [] : [{ id: copied, xml: { ...xml, attributes: { ...xml.attributes, Id: copied } } }];
    });

    const { left, action } = placed(part, control, copy, ofApp);
    const parts = [...ribbon.parts.map((each) => (each === part ? left : each)), ...commands, ...(action ? [action] : [])];
    return { ribbon: { ...ribbon, parts }, button: { id, action: action?.id ?? name.action } };
}
