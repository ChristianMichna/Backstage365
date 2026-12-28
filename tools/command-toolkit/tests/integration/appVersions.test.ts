/** Versions of a modern button for one app: a row with the name of the button of the table takes its place there. */
import { describe, expect, it } from "vitest";
import type { FakeWorld } from "../../src/adapters/fake/fakeDataverseClient";
import { modernMetadata } from "../../src/adapters/fake/fakeModern";
import type { App } from "../../src/core/apps";
import { appsWithOwn, ownIn, withAppVersion } from "../../src/core/ribbon/appVersions";
import { mapInside, mapParts, withAttribute } from "../../src/core/ribbon/ribbonEdits";
import type { XmlElement } from "../../src/core/xml/xml";
import { setText } from "../../src/core/ribbon/editing";
import type { RawAppAction } from "../../src/core/ribbon/modernProof";
import { ownButtons } from "../../src/core/ribbon/ownButtons";
import { openLab } from "../support/openLab";
import { proofOf } from "../support/publishing";

const idOf = (key: string) => `cmdkit_mod.${key}!cmdkit_lab!0`;
const modern = (key: string) => ({ id: idOf(key), action: idOf(key) });
const LAB_APP = { id: "a1a1a1a1-0000-4000-8000-000000000001", name: "Command Lab App" };
const SALES = { id: "a1a1a1a1-0000-4000-8000-000000000002", name: "Sales" };

const SETTINGS = { id: "ca0f1cd2-2ce0-f111-84e8-6045bdf971ce", name: "Power Platform Environment Settings" };

const label = { attribute: "LabelText", language: null } as const;

/** What the form gets in an app, each menu with its entries, by the labels and in the order of the app. */
function labelsIn(world: FakeWorld, app: { id: string }) {
    const labels = (commands: RawAppAction[]): string[] =>
        [...commands].sort((one, other) => Number(one.Sequence) - Number(other.Sequence)).flatMap((each) => [each.ButtonLabelText, ...labels(each.Children)]);
    return labels(modernMetadata(world, "cmdkit_lab", "Form", app.id).AppAction!.flatMap((tables) => Object.values(tables).flat()));
}

describe("a version of a button for one app", () => {
    async function openWithVersion(key = "M1") {
        const lab = await openLab();
        const { state, draft } = lab;
        state().selectApp(LAB_APP);
        const id = state().addVersion(modern(key))!;
        const button = () => ownButtons(draft()).find((each) => each.id === id)!;
        const publish = async () => proofOf({ result: await lab.run(lab.own(), draft()) }).verdict;
        return { ...lab, id, button, publish };
    }
    it("starts as a copy and changes alone, in that app only", async () => {
        const { state, button, draft, world, publish } = await openWithVersion();
        expect(button().label).toBe("Modern M1 drei");
        state().setText(button(), label, "Nur hier");
        state().setAction(button(), 0, { kind: "javascript", library: "cmdkit_/lab.js", functionName: "cmdkit.hello" });
        expect(ownButtons(draft()).find(({ id }) => id === idOf("M1"))!.label).toBe("Modern M1 drei");
        expect(await publish()).toBe("proven");
        expect(labelsIn(world, LAB_APP)).toContain("Nur hier");
        expect(labelsIn(world, LAB_APP)).not.toContain("Modern M1 drei");
        expect(labelsIn(world, SALES)).toContain("Modern M1 drei");
        expect(labelsIn(world, SALES)).not.toContain("Nur hier");
    });

    it("keeps its conditions when the one of the table changes", async () => {
        const { state, button, draft } = await openWithVersion("C1");
        const rulesOf = (command: string) => JSON.stringify(draft().parts.find(({ id, xml }) => id === command && xml.name === "CommandDefinition")!.xml);
        const before = rulesOf(button().command!);
        const [rule] = [...rulesOf(idOf("C1")).matchAll(/"name":"(Enable|Display)Rule","attributes":\{"Id":"([^"]+)"/g)];
        state().removeCondition(modern("C1"), { type: rule![1] === "Enable" ? "enable" : "display", id: rule![2]! });
        expect(rulesOf(idOf("C1"))).not.toContain(rule![2]);
        expect(rulesOf(button().command!)).toBe(before);
        expect(draft().parts.some(({ id }) => id === rule![2])).toBe(true);
    });

    it("of a menu has all of its entries, and later ones of the table do not arrive", async () => {
        const { state, button, draft, world, publish } = await openWithVersion("D1");
        const entries = () => ownButtons(draft()).filter(({ list }) => list !== null && button().menu!.includes(list));
        expect(entries().map((each) => [each.label, each.modern!.app])).toEqual([
            ["Modern K1", LAB_APP],
            ["Modern K2", LAB_APP],
        ]);
        state().setText(entries()[0]!, label, "Nur hier");
        state().selectApp(null);
        const added = state().addButton("Später", { into: idOf("G1") })!;
        expect(ownButtons(draft()).find(({ id }) => id === added)!.modern!.app).toBeNull();
        expect(await publish()).toBe("proven");
        expect(labelsIn(world, LAB_APP)).toEqual(expect.arrayContaining(["Modern D1", "Nur hier", "Modern K2"]));
        expect(labelsIn(world, LAB_APP)).not.toContain("Später");
        expect(labelsIn(world, SALES)).toEqual(expect.arrayContaining(["Modern D1", "Modern K1", "Modern K2", "Später"]));
    });

    it("of a menu goes on with what its app has in there, and without what others have", async () => {
        const { state, own, draft, run, world } = await openLab((ribbon) =>
            [LAB_APP, SALES].reduce((sofar, app) => {
                const { ribbon: next, button } = withAppVersion(sofar, { id: idOf("K1"), action: idOf("D1") }, app, new Set())!;
                return setText(next, button, label, `K1 in ${app.name}`, new Set());
            }, ribbon),
        );
        state().selectApp(LAB_APP);
        const id = state().addVersion(modern("D1"))!;
        const all = ownButtons(draft());
        const entriesOf = (menu: string) => all.filter(({ list }) => list !== null && all.find((each) => each.id === menu)!.menu!.includes(list));
        expect(entriesOf(id).map((each) => each.label)).toEqual([`K1 in ${LAB_APP.name}`, "Modern K2"]);
        expect(entriesOf(idOf("D1")).map((each) => each.label)).toEqual(["Modern K1", `K1 in ${SALES.name}`, "Modern K2"]);
        const before = labelsIn(world, LAB_APP);
        expect(proofOf({ result: await run(own(), draft()) }).verdict).toBe("proven");
        expect(labelsIn(world, LAB_APP).sort()).toEqual(before.sort());
        expect(labelsIn(world, SALES)).toContain(`K1 in ${SALES.name}`);
    });

    it("of a menu leaves no command behind for the entries of a group that only its app has", async () => {
        const { state, draft } = await openLab((ribbon) => {
            const ofApp = { app: LAB_APP.name, appid: LAB_APP.id };
            const isGroup = ({ name }: XmlElement) => name === "MenuSection";
            const change = (each: XmlElement) => (isGroup(each) ? { ...each, attributes: { ...each.attributes, ...ofApp } } : each);
            return mapParts(ribbon, ({ id, xml }) => (id === idOf("D1") ? mapInside(xml, change) : xml));
        });
        const before = new Set(draft().parts.map(({ id }) => id));
        state().selectApp(LAB_APP);
        const id = state().addVersion(modern("D1"));
        expect(new Set(draft().parts.flatMap((part) => (before.has(part.id) ? [] : [part.id])))).toEqual(new Set([id]));
    });

    it("of a single entry stands in the menu of the table", async () => {
        const lab = await openLab();
        const { state, draft, world } = lab;
        state().selectApp(LAB_APP);
        const id = state().addVersion({ id: idOf("K1"), action: idOf("D1") })!;
        const { list, action } = ownButtons(draft()).find((each) => each.id === id)!;
        expect(list).toBe(idOf("G1"));
        state().setText({ id, action }, label, "Nur hier");
        expect(proofOf({ result: await lab.run(lab.own(), draft()) }).verdict).toBe("proven");
        expect(labelsIn(world, LAB_APP)).toEqual(expect.arrayContaining(["Modern D1", "Nur hier", "Modern K2"]));
        expect(labelsIn(world, LAB_APP)).not.toContain("Modern K1");
        expect(labelsIn(world, SALES)).toEqual(expect.arrayContaining(["Modern K1", "Modern K2"]));
    });

    /** The apps have had their own version for a while. */
    const openPublished = (...apps: App[]) =>
        openLab((ribbon) => apps.reduce((draft, app) => withAppVersion(draft, modern("M1"), app, new Set())!.ribbon, ribbon));

    it("goes without a trace, and the app has the button of the table again", async () => {
        const { state, own, draft, changes, run, world } = await openPublished(LAB_APP);
        expect(labelsIn(world, LAB_APP).filter((each) => each === "Modern M1 drei")).toHaveLength(1);
        const version = ownButtons(own()).find(({ modern: facts }) => facts?.app?.id === LAB_APP.id)!;
        state().deleteButton(version);
        expect(new Set(changes().map(({ id }) => id))).toEqual(new Set([version.id]));
        expect(proofOf({ result: await run(own(), draft()) }).verdict).toBe("proven");
        expect(labelsIn(world, LAB_APP)).toContain("Modern M1 drei");
        expect(world.tables.appactions!.some(({ uniquename }) => uniquename === version.id)).toBe(false);
    });

    it("does not stand in the way of the proof that a change of the table has arrived", async () => {
        const { state, own, draft, run } = await openPublished(LAB_APP);
        state().setText(modern("M1"), label, "Überall");
        expect(proofOf({ result: await run(own(), draft()) }).verdict).toBe("proven");
    });

    it("in every app leaves none that could show the button of the table", async () => {
        const { state, own, draft, run } = await openPublished(LAB_APP, SALES, SETTINGS);
        state().setText(modern("M1"), label, "Nirgends");
        expect(proofOf({ result: await run(own(), draft()) })).toMatchObject({ verdict: "notVisible", app: { missing: [], unseen: [{ id: idOf("M1") }] } });
    });

    it("keeps its name for itself after the button of the table is gone", async () => {
        const { state } = await openLab();
        const first = state().addButton("Eins", null, "button", true)!;
        state().selectApp(LAB_APP);
        state().addVersion({ id: first, action: first });
        state().selectApp(null);
        state().deleteButton({ id: first, action: first });
        const second = state().addButton("Zwei", null, "button", true)!;
        expect(second).not.toBe(first);
    });

    it("keeps the order of its app when somebody adds a button in another one", async () => {
        const { state, own, draft, run, world } = await openPublished(SALES);
        const before = labelsIn(world, SALES);
        state().selectApp(LAB_APP);
        state().addButton("Neu", { beside: idOf("C2"), side: "before" }, "button", true);
        expect(proofOf({ result: await run(own(), draft()) }).verdict).toBe("proven");
        expect(labelsIn(world, SALES)).toEqual(before);
        const inLab = labelsIn(world, LAB_APP);
        expect(inLab[inLab.indexOf("Modern C2") - 1]).toBe("Neu");
    });

    it("belongs to its app also when another one has the same name", async () => {
        const twin = { ...SALES, name: LAB_APP.name };
        const { state, draft } = await openLab((ribbon) => {
            const { ribbon: next, button } = withAppVersion(ribbon, { id: idOf("K1"), action: idOf("D1") }, LAB_APP, new Set())!;
            return setText(next, button, label, "Nur im Lab", new Set());
        });
        const shown = (app: App) => ownIn(app, ownButtons(draft())).map((each) => each.label);
        expect(shown(LAB_APP)).toContain("Nur im Lab");
        expect(shown(twin)).not.toContain("Nur im Lab");
        state().selectApp(twin);
        state().addVersion(modern("D1"));
        expect(shown(LAB_APP)).toEqual(expect.arrayContaining(["Modern D1", "Nur im Lab", "Modern K2"]));
        expect(shown(twin)).toEqual(expect.arrayContaining(["Modern D1", "Modern K1", "Modern K2"]));
        expect(appsWithOwn(draft()).map(({ app, buttons }) => [app.id, buttons.length])).toEqual(
            expect.arrayContaining([
                [LAB_APP.id, 1],
                [twin.id, 1],
            ]),
        );
    });

    it("comes back when it was switched off, instead of a second one", async () => {
        const { state, draft } = await openLab((ribbon) => {
            const { ribbon: next, button } = withAppVersion(ribbon, modern("M1"), LAB_APP, new Set())!;
            return withAttribute(next, button, "isdisabled", "true");
        });
        const versions = () => ownButtons(draft()).filter(({ modern: facts }) => facts?.app?.id === LAB_APP.id);
        const [off] = versions();
        expect(off!.isOff).toBe(true);
        state().selectApp(LAB_APP);
        expect(state().addVersion(modern("M1"))).toBe(off!.id);
        expect(versions().map(({ id, isOff }) => [id, isOff])).toEqual([[off!.id, undefined]]);
    });
});
