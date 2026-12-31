/** Menus and their entries, from the window to the app. How the real app treats menus was measured with test menus on a real environment. */
import { describe, expect, it } from "vitest";
import { createFakeDataverseClient } from "../../src/adapters/fake/fakeDataverseClient";
import { everyControl, type BarControl } from "../../src/core/ribbon/appBar";
import type { NewAction } from "../../src/core/ribbon/commandEditing";
import type { Place } from "../../src/core/ribbon/placing";
import { withAttribute } from "../../src/core/ribbon/ribbonEdits";
import type { BarLocation } from "../../src/core/ribbon/location";
import { loadBar } from "../../src/core/ribbon/modernCommands";
import { entriesOf, ownButtons } from "../../src/core/ribbon/ownButtons";
import { imageOf, textsOf } from "../../src/core/ribbon/editing";
import { ofModern } from "../../src/core/ribbon/modernParts";
import { ownChains } from "../../src/core/ribbon/ownChains";
import type { OwnRibbon } from "../../src/core/ribbon/ownRibbon";
import { previewBar } from "../../src/core/ribbon/preview";
import { asInApp } from "../support/bars";
import { element } from "../../src/core/xml/xml";
import { menu, mixedMenu, mixedOrder, placedIn, withParts } from "../support/drafts";
import { buttonOf, openLab } from "../support/openLab";
import { action, EXPORT_MENU, inExportMenu, LAB, PROVEN } from "../support/publishing";

const [R1, R2, V1] = [buttonOf("R1"), buttonOf("R2"), buttonOf("V1")];
const NEW = "cmdkit.cmdkit_lab.Menu1";
const newMenu = { id: `${NEW}.Button`, action: `${NEW}.CustomAction` };
const CLEAN = { status: "ready", value: [] };
const flyout = { id: "own.Flyout.Menu", action: "own.Flyout.CustomAction" };
const FLYOUT_LIST = "own.Flyout.Controls";
async function openMenus(prepare?: (ribbon: OwnRibbon) => OwnRibbon, location: BarLocation = "form") {
    const lab = await openLab(prepare, location);
    const nameOf = (id: string) => {
        const { action } = ownButtons(lab.draft()).find((button) => button.id === id && button.location === location)!;
        return { id, action };
    };
    const find = (id: string) => everyControl(lab.shown()).find((control) => control.id === id);
    const entriesOf = (id: string) => find(id)?.menu?.flatMap(({ controls }) => controls.map((control) => control.id));
    return {
        ...lab,
        nameOf,
        find,
        entriesOf,
        move: (id: string, place: Place) => lab.state().moveButton(nameOf(id), place),
        /** Publishes the draft; the app must then have what the preview has shown. */
        arrives: async (verdict: unknown = PROVEN) => {
            expect(lab.state().findings).toEqual(CLEAN);
            const preview = lab.shown();
            expect(await lab.run(lab.own(), lab.draft())).toEqual(verdict);
            expect(asInApp(await loadBar(createFakeDataverseClient(lab.world), LAB, location))).toEqual(asInApp(preview));
        },
    };
}
const entriesIn = (ribbon: OwnRibbon, list: string) =>
    entriesOf(
        ownButtons(ribbon).filter(({ location }) => location !== "subgrid"),
        list,
    ).map(({ id }) => id);
const listOf = (control: BarControl | undefined) => control!.menu![0]!.id;

describe("a new menu", () => {
    it("stands beside the button the user was at, and is empty", async () => {
        const { state, changes, orderIn, entriesOf } = await openMenus();
        expect(state().addButton("Dokumente", { beside: R1.id, side: "after" }, "menu")).toBe(newMenu.id);
        expect(orderIn("Save").slice(5, 7)).toEqual(["R1", NEW]);
        expect(entriesOf(newMenu.id)).toEqual([]);
        expect(changes()).toEqual([action(NEW), { kind: "CommandDefinition", id: `${NEW}.Command` }]);
        expect(state().findings).toEqual(CLEAN);
    });

    it.each(["form", "view", "subgrid"] as const)("on the %s arrives in the app with new entries and with buttons that were in the bar", async (location) => {
        const { state, find, entriesOf, nameOf, move, xmlOf, arrives } = await openMenus(undefined, location);
        const inBar = { form: [R1.id, R2.id], view: [V1.id, buttonOf("V2").id], subgrid: [] }[location];
        state().addButton("Dokumente", null, "menu");
        const into = listOf(find(newMenu.id));
        const entry = state().addButton("Angebot", { into })!;
        for (const id of inBar) move(id, { into });
        state().setAction(nameOf(entry), 0, { kind: "javascript", library: "cmdkit_/lab.js", functionName: "cmdkit.hello", parameters: [] });
        state().setText(nameOf(entry), { attribute: "LabelText", language: null }, "Vertrag");
        expect(entriesOf(newMenu.id)).toEqual([entry, ...inBar]);
        expect(find(entry)?.label).toBe("Vertrag");
        // The menu is one piece, like the ones the Ribbon Workbench makes.
        expect(inBar.map((id) => xmlOf(id.replace(".Button", ".CustomAction")))).toEqual(inBar.map(() => undefined));
        await arrives();
    });
});

describe("a new modern menu", () => {
    const hello: NewAction = {
        kind: "javascript",
        library: "cmdkit_/lab.js",
        functionName: "cmdkit.hello",
        parameters: [{ element: "StringParameter", value: "Hallo" }],
    };

    /** Behind the first button, with an entry that has everything the user can give it. */
    async function withFullEntry() {
        const lab = await openMenus();
        const { state, find, nameOf } = lab;
        const menuId = state().addButton("Dokumente", { beside: R1.id, side: "after" }, "menu", true)!;
        const into = listOf(find(menuId));
        const entry = nameOf(state().addButton("Eintrag", { into })!);
        state().setText(entry, { attribute: "LabelText", language: "1033" }, "Contract", false, ["1033", "1031"]);
        state().setText(entry, { attribute: "LabelText", language: "1031" }, "Vertrag", false, ["1033", "1031"]);
        state().setText(entry, { attribute: "ToolTipDescription", language: null }, "Legt einen Vertrag an");
        state().setImage(entry, "Edit");
        state().setAction(entry, 0, hello);
        state().setCondition(entry, { kind: "formState", state: "Existing", inverted: false });
        return { ...lab, menuId, into, entry };
    }

    it("becomes a classic one with all that is in it when it takes a classic button in, in one step", async () => {
        const { state, draft, own, shown, move, menuId, into, arrives } = await withFullEntry();
        const before = draft();
        const idsBefore = everyControl(shown()).map(({ id }) => id);
        expect(state().fitsInto(into)(R2)).toBe("turnsClassic");
        move(R2.id, { into });

        const all = ownChains(draft(), shown());
        const menu = all.find(({ button }) => button.label === "Dokumente")!;
        const [entry, taken, ...others] = all.filter(({ button }) => button.list !== null && menu.button.menu!.includes(button.list));
        expect(others).toEqual([]);
        expect([menu, entry!, taken!].map(({ button }) => button.modern)).toEqual([undefined, undefined, undefined]);
        expect(taken!.button.id).toBe(R2.id);
        expect(textsOf(draft(), entry!.button, "LabelText")).toEqual([
            { language: "1033", text: "Contract" },
            { language: "1031", text: "Vertrag" },
        ]);
        expect(textsOf(draft(), entry!.button, "ToolTipDescription")).toEqual([{ language: null, text: "Legt einen Vertrag an" }]);
        expect(imageOf(draft(), entry!.button)).toBe("Edit");
        expect(entry!.actions).toEqual([hello]);
        expect(entry!.conditions.map(({ checks }) => checks)).toEqual([[expect.objectContaining({ kind: "formState", state: "Existing" })]]);
        // It stands where it was, and nothing modern is left of it.
        expect(everyControl(shown()).findIndex(({ id }) => id === menu.button.id)).toBe(idsBefore.indexOf(menuId));
        const known = new Set(own().parts.map(({ id }) => id));
        expect(ofModern(draft()).parts.filter(({ id }) => !known.has(id))).toEqual([]);

        const after = draft();
        state().undo();
        expect(draft()).toBe(before);
        expect(after).not.toBe(before);
        move(R2.id, { into });
        // The entry gets a new label, and the app only shows one of its two languages.
        await arrives(
            expect.objectContaining({
                proof: expect.objectContaining({ app: { missing: [], unseen: [expect.objectContaining({ kind: "LocLabel" })], isRepeat: false } }) as unknown,
            }),
        );
    });

    it("does so for a button of Microsoft, too, which goes where the user drops it", async () => {
        const { state, shown, draft, entry } = await withFullEntry();
        const save = "Mscrm.Form.cmdkit_lab.Save";
        state().moveButton({ id: save, action: null }, { beside: entry.id, side: "before" });
        const menu = everyControl(shown()).find(({ label }) => label === "Dokumente")!;
        expect(menu.modern).toBeUndefined();
        expect(menu.menu!.flatMap(({ controls }) => controls.map(({ label }) => label))).toEqual([expect.any(String), "Contract"]);
        expect(ownButtons(draft()).some(({ id, list }) => id === save && list === menu.menu![0]!.id)).toBe(true);
    });

    it("stays modern when it is for one app only", async () => {
        const { state, find, into, menuId, nameOf } = await withFullEntry();
        state().setApp(nameOf(menuId), { id: "11111111-1111-1111-1111-111111111111", name: "Sales" });
        expect(state().fitsInto(into)(R2)).toBe("forOneApp");
        state().moveButton(R2, { into });
        expect(find(menuId)?.modern?.app?.name).toBe("Sales");
        expect(find(R2.id)?.label).toBe("Zwei");
    });

    it("stays modern while only modern buttons come, or once it holds a published one", async () => {
        const { state, shown, changes, move, menuId, into } = await withFullEntry();
        const published = "cmdkit_mod.C2!cmdkit_lab!0";
        expect(state().fitsInto(into)({ id: published, action: published })).toBe("fits");
        move(published, { into });
        expect(everyControl(shown()).find(({ id }) => id === menuId)?.modern).toBeDefined();
        const before = changes();
        expect(state().fitsInto(into)(R2)).toBe("holdsModern");
        move(R2.id, { into });
        expect(changes()).toEqual(before);
    });
});

describe("a modern menu that takes a classic button in", () => {
    it.each<[string, Record<string, string | null>]>([
        ["has an entry that is switched off", { isdisabled: "true" }],
        ["has an entry without a label", { LabelText: null }],
    ])("stays as it is when it comes from the history and %s", async (_, says) => {
        const { state, find, draft, nameOf } = await openMenus();
        const into = listOf(find(state().addButton("Dokumente", null, "menu", true)!));
        const entry = nameOf(state().addButton("Vertrag", { into })!);
        expect(state().fitsInto(into)(R2)).toBe("turnsClassic");
        state().replaceDraft(Object.entries(says).reduce((ribbon, [name, value]) => withAttribute(ribbon, entry, name, value), draft()));
        expect(state().fitsInto(into)(R2)).toBe("holdsModern");
        const before = draft();
        state().moveButton(R2, { into });
        expect(draft()).toBe(before);
        expect(find(R2.id)?.label).toBe("Zwei");
    });

    it("stays as it is when it has a rule the ribbon cannot have in that place", async () => {
        const { state, find, own, draft, nameOf } = await openMenus();
        const id = state().addButton("Dokumente", null, "menu", true)!;
        state().setCondition(nameOf(id), { kind: "value", column: "cmdkit_kind", value: "3", orUnknown: false, inverted: false });
        const into = listOf(find(id));
        expect(state().fitsInto(into)(R2)).toBe("turnsClassic");
        const forDisplay = element("OrganizationSettingRule", { Setting: "IsSharepointEnabled" });
        const parts = draft().parts.map((part) =>
            part.xml.name === "EnableRule" && !own().parts.some(({ id: old }) => old === part.id)
                ? { ...part, xml: { ...part.xml, children: [forDisplay] } }
                : part,
        );
        state().replaceDraft({ ...draft(), parts });
        expect(state().fitsInto(into)(R2)).toBe("holdsModern");
    });

    it.each([
        ["form", R1],
        ["view", V1],
    ] as const)("keeps its place wherever a classic one can stand, on the %s", async (location, button) => {
        const { state, find, shown } = await openMenus(undefined, location);
        const order = () => {
            const inBar = shown().groups.flatMap(({ list }) => list.controls);
            return inBar.flatMap(({ id, label, isHidden }) => (isHidden || id === button.id ? [] : label === "Dokumente" ? [label] : [id]));
        };
        const moved: string[] = [];
        for (const beside of order()) {
            const place = { beside, side: "after" } as const;
            const id = state().addButton("Dokumente", place, "menu", true)!;
            const before = String(order());
            state().moveButton(button, { into: listOf(find(id)) });
            const isRight = String(order()) === before;
            state().undo();
            state().undo();
            if (isRight) continue;
            state().addButton("Dokumente", place, "menu");
            if (String(order()) === before) moved.push(beside);
            state().undo();
        }
        expect(moved).toEqual([]);
    });

    it("goes to the nearest group for classic ones from one only modern ones can stand in", async () => {
        const { state, find, shown } = await openMenus();
        const isLast = (id: string) => everyControl(shown()).at(-1)?.id === id;
        const menuId = state().addButton("Dokumente", { beside: "cmdkit_mod.X2!cmdkit_lab!0", side: "after" }, "menu", true)!;
        expect(isLast(menuId)).toBe(true);
        const { groups } = shown();
        const nearest = groups.filter(({ list }) => !list.modern || /^Mscrm\./.test(list.id)).at(-1);
        const { id, isElsewhere } = state().moveButton(R2, { into: listOf(find(menuId)) })!;
        expect(isElsewhere).toBe(true);
        expect(shown().groups.find(({ list }) => list.controls.some((control) => control.id === id))?.id).toBe(nearest?.id);
    });

    it("waits for the bar, because nobody knows before where it stands", async () => {
        const { state, hold, draft } = await openMenus();
        const release = hold("GetClientMetadata");
        const opening = state().selectLocation("view");
        await Promise.resolve();
        const menuId = state().addButton("Dokumente", null, "menu", true)!;
        const into = ownButtons(draft()).find(({ id }) => id === menuId)!.menu![0]!;
        expect(state().fitsInto(into)(V1)).toBe("notLoaded");
        const before = draft();
        state().moveButton(V1, { into });
        expect(draft()).toBe(before);
        release();
        await opening;
        expect(state().fitsInto(into)(V1)).toBe("turnsClassic");
    });

    it("stays as it is while an app has its own version of it, or that app would show both", async () => {
        const { state, find, draft } = await openMenus();
        const id = state().addButton("Dokumente", null, "menu", true)!;
        const into = listOf(find(id));
        state().selectApp({ id: "a1a1a1a1-0000-4000-8000-000000000002", name: "Sales" });
        expect(state().addVersion({ id, action: id })).not.toBeNull();
        state().selectApp(null);
        expect(state().fitsInto(into)(R2)).toBe("hasVersion");
        const before = draft();
        state().moveButton(R2, { into });
        expect(draft()).toBe(before);
    });

    it("takes the new menu around it along", async () => {
        const { state, find, draft } = await openMenus();
        const outer = state().addButton("Aussen", null, "menu", true)!;
        const inner = state().addButton("Innen", { into: listOf(find(outer)) }, "menu")!;
        const into = listOf(find(inner));
        expect(state().fitsInto(into)(R2)).toBe("turnsClassic");
        state().moveButton(R2, { into });
        const [aussen, innen] = ["Aussen", "Innen"].map((label) => ownButtons(draft()).find((button) => button.label === label)!);
        expect([aussen!.modern, innen!.modern]).toEqual([undefined, undefined]);
        expect(aussen!.menu).toContain(innen!.list);
        expect(ownButtons(draft()).find(({ id }) => id === R2.id)?.list).toBe(innen!.menu![0]);
    });
});

it("says why a button does not fit into a menu", async () => {
    const { state, find } = await openMenus((ribbon) => withParts(ribbon, menu("own.Flyout", "A")));
    const modern = { id: "cmdkit_mod.C2!cmdkit_lab!0", action: "cmdkit_mod.C2!cmdkit_lab!0" };
    expect(state().fitsInto(FLYOUT_LIST)(R1)).toBe("fits");
    expect(state().fitsInto(FLYOUT_LIST)(modern)).toBe("classicMenu");
    expect(state().fitsInto(listOf(find("cmdkit_mod.D1!cmdkit_lab!0")))(R1)).toBe("publishedModern");
});

describe("the entries of an own menu", () => {
    const flat = (ribbon: OwnRibbon) => withParts(ribbon, menu("own.Flyout", "A", "B", "C"));

    it("change their order, and nothing else changes", async () => {
        const { state, move, changes, entriesOf, arrives } = await openMenus(flat);
        move("own.Flyout.C", { beside: "own.Flyout.A", side: "before" });
        expect(entriesOf(flyout.id)).toEqual(["own.Flyout.C", "own.Flyout.A", "own.Flyout.B"]);
        move("own.Flyout.A", { beside: "own.Flyout.B", side: "after" });
        expect(entriesOf(flyout.id)).toEqual(["own.Flyout.C", "own.Flyout.B", "own.Flyout.A"]);
        expect(changes()).toEqual([action("own.Flyout")]);
        expect(ownChains(state().edits!.draft, null).map(({ button }) => button.id)).toContain("own.Flyout.A");
        await arrives();
    });

    const mixed = (ribbon: OwnRibbon) => withParts(ribbon, ...mixedMenu("own.Flyout"));
    const MIXED = mixedOrder("own.Flyout");

    it("stand the way the app has them, whatever their numbers", async () => {
        const { state, entriesOf, draft } = await openMenus(mixed);
        expect(entriesOf(flyout.id)).toEqual(MIXED);
        state().setText(R1, { attribute: "LabelText", language: "1033" }, "Uno");
        expect(entriesOf(flyout.id)).toEqual(MIXED);
        const chains = ownChains(draft(), null).map(({ button }) => button.id);
        expect(chains.slice(chains.indexOf(flyout.id) + 1, chains.indexOf(flyout.id) + 8)).toEqual(MIXED);
    });

    it("change their order also when others have put some there", async () => {
        const { move, entriesOf, arrives } = await openMenus(mixed);
        move("own.Flyout.B", { beside: "own.Flyout.F", side: "before" });
        move("own.Flyout.E", { beside: "own.Flyout.A", side: "before" });
        expect(entriesOf(flyout.id)).toEqual(["G", "B", "F", "D", "E", "A", "C"].map((key) => `own.Flyout.${key}`));
        await arrives();
    });

    it("become buttons of the bar and entries again", async () => {
        const { move, orderIn, entriesOf, xmlOf, nameOf, arrives } = await openMenus(flat);
        move("own.Flyout.B", { beside: R1.id, side: "after" });
        expect(orderIn("Save").slice(5, 7)).toEqual(["R1", "own.Flyout.B"]);
        expect(entriesOf(flyout.id)).toEqual(["own.Flyout.A", "own.Flyout.C"]);
        expect(xmlOf(nameOf("own.Flyout.B").action)).toContain('Location="Mscrm.Form.cmdkit_lab.MainTab.Save.Controls._children"');
        move("own.Flyout.C", { beside: "own.Flyout.B", side: "before" });
        move("own.Flyout.B", { into: FLYOUT_LIST });
        expect(entriesOf(flyout.id)).toEqual(["own.Flyout.A", "own.Flyout.B"]);
        await arrives();
    });

    it("go with their menu, also into another one, but never into themselves", async () => {
        const { move, orderIn, entriesOf, find, changes, arrives } = await openMenus((ribbon) =>
            withParts(flat(ribbon), menu("own.Other", "X").replaceAll('"90"', '"91"'), placedIn("own.Other.Controls", "own.D", 15)),
        );
        for (const into of [FLYOUT_LIST, "own.None"]) move(flyout.id, { into });
        expect(changes()).toEqual([]);
        move("own.Other.Menu", { into: FLYOUT_LIST });
        expect(orderIn("Save")).not.toContain("own.Other.Menu");
        expect(entriesOf(flyout.id)).toEqual(["own.Flyout.A", "own.Flyout.B", "own.Flyout.C", "own.Other.Menu"]);
        expect(entriesOf("own.Other.Menu")).toEqual(["own.Other.X", "own.D"]);
        move(flyout.id, { into: "own.Other.Controls" });
        expect(find(flyout.id)).toBeDefined();
        move(flyout.id, { beside: "Mscrm.Form.cmdkit_lab.Close", side: "before" });
        expect(entriesOf(flyout.id)).toHaveLength(4);
        await arrives();
    });

    it("keep their order in a menu that moves, also those with the same number", async () => {
        const late = (id: string, sequence: number) => placedIn(FLYOUT_LIST, id, 5).replace('Sequence="95"', `Sequence="${sequence}"`);
        const { move, entriesOf, arrives } = await openMenus((ribbon) =>
            withParts(flat(ribbon), late("own.Second", 95), late("own.First", 91), menu("own.Other", "X").replaceAll('"90"', '"96"')),
        );
        const before = entriesOf(flyout.id)!;
        expect(before.indexOf("own.First")).toBeLessThan(before.indexOf("own.Second"));
        move(flyout.id, { into: "own.Other.Controls" });
        expect(entriesOf(flyout.id)).toEqual(before);
        // Nothing in the app tells the number of an action.
        await arrives(expect.objectContaining({ kind: "written" }));
    });

    it("can go up beside their menu when that is in a menu itself", async () => {
        const { move, entriesOf, arrives } = await openMenus((ribbon) => withParts(flat(ribbon), menu("own.Other", "X").replaceAll('"90"', '"91"')));
        move("own.Other.Menu", { into: FLYOUT_LIST });
        move("own.Other.X", { beside: "own.Other.Menu", side: "before" });
        expect(entriesOf(flyout.id)?.slice(3)).toEqual(["own.Other.X", "own.Other.Menu"]);
        expect(entriesOf("own.Other.Menu")).toEqual([]);
        await arrives();
    });

    it("are deleted one by one, or all with their menu", async () => {
        const { state, entriesOf, nameOf, draft, arrives } = await openMenus((ribbon) => withParts(flat(ribbon), placedIn(FLYOUT_LIST, "own.D", 15)));
        state().deleteButton(nameOf("own.Flyout.B"));
        expect(entriesOf(flyout.id)).toEqual(["own.Flyout.A", "own.Flyout.C", "own.D"]);
        state().deleteButton(flyout);
        expect(draft().parts.filter(({ id }) => id.startsWith("own."))).toEqual([]);
        await arrives();
    });
});

describe("a menu the bar does not have", () => {
    it("takes in buttons and new entries all the same", async () => {
        const kept = menu("own.Flyout", "A").replace('Id="own.Flyout.Menu" Command="cmdkit.lab.R1.Command"', 'Id="own.Flyout.Menu"');
        const { state, move, find, draft } = await openMenus((ribbon) => withParts(ribbon, kept));
        expect(find(flyout.id)).toBeUndefined();
        const entry = state().addButton("Vertrag", { into: FLYOUT_LIST })!;
        move(R1.id, { into: FLYOUT_LIST });
        move("own.Flyout.A", { beside: entry, side: "after" });
        expect(entriesIn(draft(), FLYOUT_LIST)).toEqual([entry, "own.Flyout.A", R1.id]);
        expect(state().findings).toEqual(CLEAN);
    });

    it("does so while the bar is loading, and shows it once it is there", async () => {
        const { state, hold, draft, entriesOf } = await openMenus();
        const release = hold("GetClientMetadata");
        const bar = state().selectLocation("view");
        state().addButton("Dokumente", null, "menu");
        const entry = state().addButton("Vertrag", { into: `${NEW}.Controls` })!;
        state().moveButton(V1, { into: `${NEW}.Controls` });
        expect(entriesIn(draft(), `${NEW}.Controls`)).toEqual([entry, V1.id]);
        release();
        await bar;
        expect(entriesOf(newMenu.id)).toEqual([entry, V1.id]);
    });

    it("gets no entry that would end up somewhere else", async () => {
        const { state, changes } = await openMenus();
        expect(state().addButton("Vertrag", { into: "own.None" })).toBeNull();
        expect(changes()).toEqual([]);
    });
});

describe("a menu of Microsoft", () => {
    const EXPORT = "Mscrm.HomepageGrid.cmdkit_lab.ExportToExcel";

    it("takes own entries in, at the place the user wants, and gives them back", async () => {
        const { state, move, entriesOf, orderIn, nameOf, xmlOf, arrives } = await openMenus(undefined, "view");
        const microsofts = entriesOf(EXPORT)!;
        const entry = state().addButton("Buchhaltung", { into: EXPORT_MENU.controlid })!;
        move(V1.id, { beside: microsofts[1]!, side: "after" });
        expect(entriesOf(EXPORT)).toEqual([...microsofts.slice(0, 2), V1.id, ...microsofts.slice(2), entry]);
        expect(xmlOf(nameOf(entry).action)).toContain(`Location="${EXPORT_MENU.controlid}._children"`);
        move(entry, { beside: buttonOf("V2").id, side: "before" });
        expect(entriesOf(EXPORT)).toHaveLength(microsofts.length + 1);
        expect(orderIn("Management")).toContain(entry.replace(/\.Button$/, ""));
        await arrives();
    });

    it("shows the draft of an entry it has already", async () => {
        const { state, find, arrives } = await openMenus((ribbon) => withParts(ribbon, inExportMenu), "view");
        state().setText({ id: "own.Export.Button", action: "own.Export.CustomAction" }, { attribute: "LabelText", language: null }, "Neu");
        expect(find("own.Export.Button")?.label).toBe("Neu");
        await arrives();
    });
});

describe("a menu that Dataverse has kept from the app", () => {
    it("is in the preview with its entries once nothing keeps it back any more", async () => {
        const rule = { type: "display", id: "Mscrm.HideOnModern" } as const;
        const command =
            '<CommandDefinition Id="own.Menu.Command"><EnableRules /><DisplayRules><DisplayRule Id="Mscrm.HideOnModern" /></DisplayRules><Actions /></CommandDefinition>';
        const { state, find, entriesOf, arrives } = await openMenus((ribbon) =>
            withParts(ribbon, menu("own.Flyout", "A", "B").replace("cmdkit.lab.R1.Command", "own.Menu.Command"), command),
        );
        expect(find(flyout.id)).toBeUndefined();
        state().removeCondition(flyout, rule);
        expect(entriesOf(flyout.id)).toEqual(["own.Flyout.A", "own.Flyout.B"]);
        await arrives();
    });
});

describe("when a menu is to be seen", () => {
    const COMMANDS = [
        '<CommandDefinition Id="own.Plain"><EnableRules /><DisplayRules /><Actions /></CommandDefinition>',
        '<CommandDefinition Id="own.One"><EnableRules><EnableRule Id="own.One.Rule" /></EnableRules><DisplayRules /><Actions /></CommandDefinition>',
        '<EnableRule Id="own.One.Rule"><SelectionCountRule AppliesTo="SelectedEntity" Minimum="1" Maximum="1" /></EnableRule>',
        '<CommandDefinition Id="own.Never"><EnableRules><EnableRule Id="own.Never.Rule" /></EnableRules><DisplayRules /><Actions /></CommandDefinition>',
        '<EnableRule Id="own.Never.Rule"><SelectionCountRule AppliesTo="SelectedEntity" Minimum="7" Maximum="8" /></EnableRule>',
    ];
    /** What the real app showed with no row selected and with one. */
    it.each([
        ["without entries", "own.Plain", [], "emptyMenu", "emptyMenu"],
        ["with entries that do not mind the selection", "own.Plain", ["own.Plain"], "visible", "ignoresSelection"],
        ["with an entry for one row", "own.Plain", ["own.Plain", "own.One"], "visible", "visible"],
        ["with nothing but an entry for more rows", "own.Plain", ["own.Never"], "visible", "visible"],
        ["that asks for a row itself", "own.One", ["own.Plain"], "condition", "visible"],
    ])("%s", async (_name, command, entries, none, one) => {
        const keys = entries.map((_, index) => `E${index}`);
        const xml = entries.reduce(
            (result, entry, index) =>
                result.replace(`Id="own.Flyout.E${index}" Command="cmdkit.lab.R1.Command"`, `Id="own.Flyout.E${index}" Command="${entry}"`),
            menu("own.Flyout", ...keys)
                .replace("cmdkit.lab.R1.Command", command)
                .replace("Mscrm.Form.cmdkit_lab.MainTab.Save", "Mscrm.HomepageGrid.cmdkit_lab.MainTab.Management"),
        );
        const { shown } = await openMenus((ribbon) => withParts(ribbon, xml, ...COMMANDS), "view");
        const stateWith = (selectedRows: number) => {
            const { visibility } = previewBar(shown(), LAB, { location: "view", selectedRows }, new Set()).find(({ control }) => control.id === flyout.id)!;
            return visibility.visible ? "visible" : visibility.reason.kind;
        };
        expect([stateWith(0), stateWith(1)]).toEqual([none, one]);
    });
});
