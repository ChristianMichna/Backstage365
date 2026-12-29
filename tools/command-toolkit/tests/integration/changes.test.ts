import { describe, expect, it } from "vitest";
import { everyControl, everyList } from "../../src/core/ribbon/appBar";
import { changesOf } from "../../src/app/ribbonStore";
import { groupChanges, type ChangeGroup } from "../../src/core/ribbon/changeGroups";
import { placesOfHides } from "../../src/core/ribbon/hiding";
import { ownButtons } from "../../src/core/ribbon/ownButtons";
import type { OwnRibbon } from "../../src/core/ribbon/ownRibbon";
import { blockOf, ribbonDiff, ribbonText } from "../../src/core/ribbon/ribbonDiff";
import { carryOver, changesBetween } from "../../src/core/ribbon/ribbonChanges";
import { edited, hiddenGroup, menu, mixedMenu, moved, overrides, ownGroup, placedIn, withParts, without } from "../support/drafts";
import { buttonOf, openLab } from "../support/openLab";
import { LAB } from "../support/publishing";

const LABEL = { attribute: "LabelText", language: "1033" } as const;

/** What a group is about, what has happened to which button, and the parts behind it. */
const inShort = ({ button, facts, changes }: ChangeGroup) => ({
    about: button?.label ?? null,
    facts: facts.map((fact) => (fact.button.id === button?.id ? fact.kind : `${fact.button.label}: ${fact.kind}`)),
    parts: changes.map(({ part }) => part.id),
});

describe("the changes of a draft by button", () => {
    it("name what has happened, with every part that belongs to it", async () => {
        const { state, own, draft } = await openLab();
        state().setText(buttonOf("R1"), LABEL, "Eins");
        state().deleteButton(buttonOf("R2"));
        state().moveButton(buttonOf("R3"), { beside: "Mscrm.Form.cmdkit_lab.Save", side: "before" });
        state().addCondition(buttonOf("R3"), { type: "display", id: "Mscrm.HideOnModern" });
        state().setAction(buttonOf("F1"), 0, { kind: "javascript", library: "cmdkit_/lab.js", functionName: "cmdkit.other", parameters: [] });
        const id = state().addButton("Neu", null)!;
        const groups = groupChanges(own(), draft());
        expect(groups.map(inShort)).toEqual(
            expect.arrayContaining([
                { about: "Eins", facts: ["text"], parts: ["cmdkit.lab.R1.CustomAction", "cmdkit.lab.R1.Label"] },
                {
                    about: "Zwei",
                    facts: ["deleted"],
                    parts: own().parts.flatMap(({ id }) => (id.startsWith("cmdkit.lab.R2.") ? [id] : [])),
                },
                { about: "Drei", facts: ["moved", "conditionAdded"], parts: ["cmdkit.lab.R3.CustomAction", "cmdkit.lab.R3.Command"] },
                expect.objectContaining({ about: "Neu", facts: ["added"] }),
            ]),
        );
        expect(groups.find(({ button }) => button?.id === "cmdkit.lab.F1.Button")?.facts.map(({ kind }) => kind)).toEqual(["function"]);
        expect(groups.find(({ button }) => button?.id === id)?.changes.length).toBeGreaterThan(1);
        expect(groups.find(({ button }) => button?.label === "Eins")?.facts).toMatchObject([
            { kind: "text", attributes: ["LabelText", "ToolTipTitle", "ToolTipDescription"], before: "Eins & <Zwei>", after: "Eins" },
        ]);
    });

    it("tell the languages of a text apart", async () => {
        const { state, own, draft } = await openLab((ribbon) =>
            edited(ribbon, "cmdkit.lab.R1.Label", "</Titles>", '<Title description="Eins" languagecode="1031" /></Titles>'),
        );
        state().setText(buttonOf("R1"), { attribute: "LabelText", language: "1031" }, "Uno");
        expect(groupChanges(own(), draft())[0]!.facts).toMatchObject([{ kind: "text", language: "1031", before: "Eins", after: "Uno" }]);
    });

    it("tell another icon for a button of Microsoft from an own version of its command", async () => {
        const { state, own, draft, shown } = await openLab();
        const { id, written } = everyControl(shown()).find((control) => control.id === "Mscrm.Form.cmdkit_lab.Save")!;
        state().setImage({ id, action: null, written }, "Add");
        const both = withParts(draft(), overrides[1]!);
        for (const groups of [groupChanges(own(), both), groupChanges(both, own())])
            expect(groups.map(inShort)).toEqual(
                expect.arrayContaining([
                    { about: null, facts: [], parts: [`cmdkit.${id}.Icon`] },
                    { about: null, facts: [], parts: ["Mscrm.SavePrimary"] },
                ]),
            );
    });

    it("tell a menu and its entries apart", async () => {
        const { state, own, draft } = await openLab((ribbon) => withParts(ribbon, menu("own.First", "A", "B", "C")));
        state().moveButton({ id: "own.First.A", action: "own.First.CustomAction" }, { beside: "own.First.B", side: "after" });
        state().moveButton(buttonOf("R3"), { into: "own.First.Controls" });
        state().moveButton({ id: "own.First.C", action: "own.First.CustomAction" }, { beside: "cmdkit.lab.R1.Button", side: "after" });
        const [first] = groupChanges(own(), draft())
            .map(inShort)
            .filter(({ about }) => about === "Menu");
        expect(first!.facts.sort()).toEqual(["C: moved", "Drei: moved", "entryOrder"]);
        // Its old place is part of the same news.
        expect(first!.parts).toEqual(expect.arrayContaining(["own.First.CustomAction", "cmdkit.lab.R3.CustomAction"]));
    });

    it("keep a moved button of Microsoft together, which is not hidden", async () => {
        const { own } = await openLab();
        const assign = "Mscrm.Form.cmdkit_lab.Assign";
        const after = withParts(own(), ...moved(assign));
        expect(groupChanges(own(), after).map(inShort)).toEqual([
            { about: "Moved", facts: ["moved"], parts: expect.arrayContaining([`${assign}.Hide`, `${assign}.CustomAction`]) as unknown },
        ]);
    });

    it("leave nothing out, also what belongs to no button", async () => {
        const { own } = await openLab();
        const before = own();
        const after = [
            (ribbon: OwnRibbon) => without(ribbon, "cmdkit.lab.V"),
            (ribbon: OwnRibbon) =>
                withParts(
                    ribbon,
                    hiddenGroup("Workflow"),
                    ...ownGroup("own.Group"),
                    '<EnableRule Id="own.Unused"><FormStateRule State="Create" /></EnableRule>',
                ),
            (ribbon: OwnRibbon) => edited(ribbon, "cmdkit.lab.R1.Enable", 'Default="false"', 'Default="true"'),
        ].reduce((ribbon, change) => change(ribbon), before);
        for (const [from, to] of [
            [before, after],
            [after, before],
        ] as const) {
            const grouped = groupChanges(from, to).flatMap(({ changes }) => changes.map(({ part }) => `${part.kind}|${part.id}`));
            expect(grouped.sort()).toEqual(
                changesBetween(from, to)
                    .map(({ part }) => `${part.kind}|${part.id}`)
                    .sort(),
            );
        }
        expect(
            groupChanges(before, after)
                .filter(({ button }) => !button)
                .map(({ changes }) => changes[0]!.part.id),
        ).toEqual(["cmdkit.lab.HideWorkflow", "own.Unused"]);
    });
});

describe("the diff", () => {
    it("shows a changed line beside the old one, with its place in the whole ribbon", async () => {
        const { state, own, draft } = await openLab();
        state().setText(buttonOf("R1"), LABEL, "Eins");
        const change = changesBetween(own(), draft()).find(({ part }) => part.kind === "LocLabel");
        const { rows } = blockOf(ribbonDiff(own(), draft()), change!);
        expect(rows.map(({ isChanged }) => isChanged)).toEqual([false, false, true, false, false]);
        expect(rows[2]!.before!.text).toBe('    <Title description="Eins &amp; &lt;Zwei&gt;" languagecode="1033" />');
        expect(rows[2]!.after!.text).toBe('    <Title description="Eins" languagecode="1033" />');
        expect(rows.map(({ before }) => before!.number - rows[0]!.before!.number)).toEqual([0, 1, 2, 3, 4]);
        expect(rows[0]!.before!.number).toBeGreaterThan(100);
    });

    it("moves only what stands behind a new line", async () => {
        const { own } = await openLab();
        const after = withParts(
            edited(own(), "cmdkit.lab.R1.Command", "<EnableRules>", '<EnableRules><EnableRule Id="Mscrm.Enabled" />'),
            hiddenGroup("Workflow"),
        );
        const blocks = ribbonDiff(own(), after);
        const [command, hidden] = ["cmdkit.lab.R1.Command", "cmdkit.lab.HideWorkflow"].map((id) => blocks.find(({ part }) => part?.id === id)?.rows);
        expect(hidden).toMatchObject([{ before: null, isChanged: true }]);
        const added = command!.filter(({ isChanged }) => isChanged);
        expect(added).toMatchObject([{ before: null, after: { text: '    <EnableRule Id="Mscrm.Enabled" />' } }]);
        // One line more from the hidden group above it, and another one from the new rule.
        expect(command![0]!.after!.number - command![0]!.before!.number).toBe(1);
        expect(command!.at(-1)!.after!.number - command!.at(-1)!.before!.number).toBe(2);
    });

    it("holds the whole ribbon, and marks nothing but what the change is about", async () => {
        const { own } = await openLab();
        const after = withParts(without(own(), "cmdkit.lab.V"), hiddenGroup("Workflow"));
        const blocks = ribbonDiff(own(), after);
        const written = blocks
            .filter(({ isModern }) => !isModern)
            .flatMap(({ rows, indent }) => rows.flatMap(({ after: line }) => (line ? [`${indent}${line.text}\n`] : [])));
        expect(written.join("")).toBe(ribbonText(after));
        expect(blocks.flatMap(({ part, isChanged }) => (isChanged ? [part!.id] : [])).sort()).toEqual(
            changesBetween(own(), after)
                .map(({ part }) => part.id)
                .sort(),
        );
    });

    it("does not take another order of the parts for a change, and shows a part twice that is there twice", async () => {
        const { own } = await openLab();
        const [first, ...others] = own().parts;
        const turned = { ...own(), parts: [...others, first!] };
        expect(ribbonDiff(own(), turned).filter(({ isChanged }) => isChanged)).toEqual([]);
        const twice = { ...own(), parts: [...own().parts, first!] };
        const [added, ...rest] = ribbonDiff(own(), twice).filter(({ isChanged }) => isChanged);
        expect(rest).toEqual([]);
        expect(added!.part!.id).toBe(first!.id);
        expect(added!.rows.every(({ before }) => !before)).toBe(true);
    });
});

describe("a draft with several changes", () => {
    /** Without those that only make room for another button. */
    const real = (state: Parameters<typeof changesOf>[0]) => {
        const { groups, pushedAside } = changesOf(state);
        return groups.filter((group) => !pushedAside.has(group));
    };
    const about = (all: ChangeGroup[], label: string) => all.find(({ button }) => button?.label === label)!;

    it("goes on without one of them, and every button stays where the user sees it", async () => {
        const { state, shown, orderIn } = await openLab();
        const before = orderIn("Save");
        state().setText(buttonOf("R1"), LABEL, "Eins");
        state().deleteButton(buttonOf("R3"));
        const id = state().addButton("Neu", { beside: buttonOf("R1").id, side: "after" })!;
        const withNew = () => everyControl(shown()).some((control) => control.id === id);
        await state().takeBack(about(changesOf(state()).groups, "Drei"));
        expect(withNew()).toBe(true);
        await state().takeBack(about(changesOf(state()).groups, "Neu"));
        expect(withNew()).toBe(false);
        expect(orderIn("Save")).toEqual(before);
        expect(real(state()).map(inShort)).toMatchObject([{ about: "Eins", facts: ["text"] }]);
        await state().takeBack(about(real(state()), "Eins"));
        expect(changesOf(state()).groups).toEqual([]);
        state().undo();
        expect(real(state()).map(inShort)).toMatchObject([{ about: "Eins", facts: ["text"] }]);
    });

    it("counts a new or moved button once, and not those that make room for it, in every bar the user has seen", async () => {
        const { state, own } = await openLab();
        const id = state().addButton("Neu", { beside: buttonOf("F1").id, side: "after" })!;
        expect(changesOf(state()).groups.length).toBeGreaterThan(1);
        expect(real(state()).map(({ button }) => button?.id)).toEqual([id]);
        await state().selectLocation("view");
        expect(real(state()).map(({ button }) => button?.id)).toEqual([id]);
        await state().takeBack(real(state())[0]!);
        expect(changesBetween(own(), state().edits!.draft)).toEqual([]);
        state().undo();
        expect(real(state()).map(({ button }) => button?.id)).toEqual([id]);
        state().undo();
        state().moveButton(buttonOf("R1"), { beside: buttonOf("F7").id, side: "after" });
        expect(real(state()).map(({ button }) => button?.id)).toEqual([buttonOf("R1").id]);
    });

    it("leaves nothing behind when a button of Microsoft goes back between own ones", async () => {
        const { state, own } = await openLab();
        const remove = "Mscrm.Form.cmdkit_lab.Delete";
        state().moveButton({ id: remove, action: null }, { beside: buttonOf("R1").id, side: "before" });
        expect(real(state()).map(({ button }) => button?.id)).toEqual([remove]);
        await state().takeBack(real(state())[0]!);
        expect(changesBetween(own(), state().edits!.draft)).toEqual([]);
    });

    it("does not follow a neighbour the user has moved", async () => {
        const { state } = await openLab();
        const [stage, save] = ["Mscrm.Form.cmdkit_lab.OpenActiveStage", "Mscrm.Form.cmdkit_lab.Save"];
        // It stands right behind R3.
        state().moveButton(buttonOf("R3"), { beside: save, side: "after" });
        const { draft } = state().edits!;
        state().moveButton({ id: stage, action: null }, { beside: save, side: "before" });
        await state().takeBack(real(state()).find(({ button }) => button?.id === stage)!);
        expect(changesBetween(draft, state().edits!.draft)).toEqual([]);
    });

    it("leaves a button before the one behind it when one without a number comes back there", async () => {
        const { state, shown } = await openLab();
        const [numberless, behind] = ["Mscrm.Form.cmdkit_lab.PDFButtonId", "AccessChecker.OpenDialog.cmdkit_lab.Button"];
        const group = () =>
            everyList(shown())
                .find(({ controls }) => controls.some(({ id }) => id === behind))!
                .controls.map(({ id }) => id);
        state().moveButton(buttonOf("R1"), { beside: numberless, side: "before" });
        state().moveButton({ id: numberless, action: null }, { beside: "Mscrm.Form.cmdkit_lab.Flows.RefreshCommandBar", side: "after" });
        const before = group();
        expect(before.indexOf(buttonOf("R1").id)).toBeLessThan(before.indexOf(behind));
        await state().takeBack(real(state()).find(({ button }) => button?.id === numberless)!);
        expect(group()).toContain(numberless);
        expect(group().filter((id) => id !== numberless)).toEqual(before);
    });

    it("does not send buttons after a hidden one when a button goes back", async () => {
        // With numbers of their own, the modern commands get new ones when room is made.
        const { state, shown, draft } = await openLab(undefined, "form", ({ tables }) =>
            tables.appactions!.forEach((row, index) => row.ParentAppActionId === null && (row.sequence = Number(row.sequence) + index)),
        );
        const seen = () => everyControl(shown()).flatMap(({ id, isHidden }) => (isHidden ? [] : [id]));
        const [stage, remove] = ["Mscrm.Form.cmdkit_lab.OpenActiveStage", "Mscrm.Form.cmdkit_lab.Delete"];
        const actionOf = (id: string) => ownButtons(draft()).find((button) => button.id === id)!.action;
        state().moveButton({ id: stage, action: null }, { beside: "AccessChecker.OpenDialog.cmdkit_lab.Button", side: "before" });
        state().moveButton({ id: remove, action: null }, { beside: buttonOf("F4").id, side: "after" });
        const moved = seen();
        state().leaveOwnVersion({ id: stage, action: actionOf(stage) }, false);
        const before = moved.filter((id) => id !== stage);
        await state().takeBack(real(state()).find(({ button }) => button?.id === remove)!);
        expect(seen().filter((id) => id !== remove)).toEqual(before.filter((id) => id !== remove));
    });

    it("keeps the entries of a menu that has moved behind the menu, or Dataverse would drop them", async () => {
        const { state, shown } = await openLab((ribbon) =>
            withParts(ribbon, menu("own.First", "A"), placedIn("own.First.Controls", "own.First.D", 15), menu("own.Other", "X").replaceAll('"90"', '"96"')),
        );
        state().setText(buttonOf("R1"), LABEL, "Eins");
        state().moveButton({ id: "own.First.Menu", action: "own.First.CustomAction" }, { into: "own.Other.Controls" });
        await state().takeBack(about(changesOf(state()).groups, "Eins"));
        const { parts } = state().edits!.draft;
        const timeOf = (id: string) => Number(parts.find((part) => part.id === `${id}.CustomAction`)!.xml.attributes.Sequence);
        expect(timeOf("own.First.D")).toBeGreaterThan(timeOf("own.Other"));
        expect(everyControl(shown()).map(({ id }) => id)).toContain("own.First.D");
    });

    it("keeps the order in a menu that has moved when another change is taken back", async () => {
        const inView = (xml: string) => xml.replace("Mscrm.Form.cmdkit_lab.MainTab.Save", "Mscrm.HomepageGrid.cmdkit_lab.MainTab.Management");
        const { state, shown } = await openLab((ribbon) => withParts(ribbon, ...mixedMenu("own.First").map(inView)), "view");
        // A menu of Microsoft whose name does not tell the bar.
        const builder = "AIBuilder.cmdkit_lab.Flyout.Dummy";
        const list = everyControl(shown()).find(({ id }) => id === builder)!.menu![0]!.id;
        const entries = () =>
            everyList(shown())
                .find(({ id }) => id === "own.First.Controls")!
                .controls.map(({ id }) => id);
        const before = entries();
        // The menu now comes after the own version of the one it stands in, and so do the actions of its entries.
        state().replaceDraft(state().withCustomized(builder)!);
        state().moveButton({ id: "own.First.Menu", action: "own.First.CustomAction" }, { into: list });
        state().setText(buttonOf("V1"), LABEL, "Eins");
        await state().takeBack(about(real(state()), "Eins"));
        expect(entries()).toEqual(before);
    });

    it("does not call it making room when more than a number has changed", async () => {
        const { state, own } = await openLab(undefined, "view");
        state().replaceDraft(
            edited(
                edited(own(), "cmdkit.lab.V1.CustomAction", 'TemplateAlias="o1"', 'TemplateAlias="isv"'),
                "cmdkit.lab.V1.CustomAction",
                '(<Button [^>]*)Sequence="(\\d)',
                '$1Sequence="1$2',
            ),
        );
        expect(real(state())).toHaveLength(1);
        state().undo();
        const queue = "Mscrm.HomepageGrid.cmdkit_lab.AddToQueue";
        const send = "Mscrm.HomepageGrid.cmdkit_lab.Send";
        state().moveButton({ id: queue, action: null }, { beside: send, side: "before" });
        const { action } = ownButtons(state().edits!.draft).find(({ id }) => id === queue)!;
        state().moveButton({ id: queue, action }, { beside: send, side: "after" });
        expect(real(state()).map(({ button }) => button?.id)).toEqual([queue]);
    });

    it("never loses an entry of Microsoft that has left a menu with an own version", async () => {
        const { state, shown, customize } = await openLab(undefined, "view");
        const [send, entry] = ["Mscrm.HomepageGrid.cmdkit_lab.Send", "Mscrm.HomepageGrid.cmdkit_lab.Send.Selected"];
        state().moveButton({ id: entry, action: null }, { beside: send, side: "before" });
        customize(send);
        await state().takeBack(real(state()).find(({ button }) => button?.id === entry)!);
        expect(everyControl(shown()).filter(({ id, isHidden }) => id === entry && !isHidden)).toHaveLength(1);
    });

    it("leaves the buttons of other bars alone, even with the same id", async () => {
        const button = (bar: string, id: string, sequence: number) =>
            placedIn(`Mscrm.${bar}.cmdkit_lab.MainTab.Management.Controls`, id, sequence).replace(`${id}.CustomAction`, `${id}.${bar}`);
        const { state, own, draft } = await openLab(
            (ribbon) =>
                withParts(
                    ribbon,
                    button("SubGrid", "own.X", 200),
                    button("HomepageGrid", "own.X", 210),
                    button("SubGrid", "own.Y", 220),
                    button("HomepageGrid", "own.Y", 220),
                ),
            "view",
        );
        state().setText(buttonOf("V1"), LABEL, "Eins");
        state().setText(buttonOf("V2"), LABEL, "Zwei");
        await state().takeBack(real(state())[0]!);
        expect(groupChanges(own(), draft())).toHaveLength(1);
        await state().selectLocation("subgrid");
        state().moveButton({ id: "own.X", action: "own.X.SubGrid" }, { beside: "own.Y", side: "after" });
        const isMove = ({ button }: ChangeGroup) => button?.id === "own.X";
        await state().selectLocation("view");
        expect(real(state()).filter(isMove)).toHaveLength(1);
        await state().takeBack(real(state()).find(isMove)!);
        expect(groupChanges(own(), draft())).toHaveLength(1);
    });

    it("keeps a new condition that another button has got, too", async () => {
        const { state, own, draft } = await openLab();
        const name = state().setCondition(buttonOf("R1"), { kind: "formState", state: "Create", inverted: false })!;
        state().addCondition(buttonOf("R2"), name);
        const { groups } = changesOf(state());
        await state().takeBack(groups.find(({ changes }) => changes.some(({ part }) => part.id === name.id))!);
        expect(draft().parts.map(({ id }) => id)).toContain(name.id);
        expect(groupChanges(own(), draft())).toHaveLength(1);
    });

    it("never has a button twice or not at all that has left a menu", async () => {
        const { state, draft } = await openLab((ribbon) => withParts(ribbon, menu("own.First", "A", "B")));
        state().moveButton({ id: "own.First.A", action: "own.First.CustomAction" }, { beside: buttonOf("R1").id, side: "after" });
        const moved = draft();
        for (const label of ["A", "Menu"]) {
            state().replaceDraft(moved);
            await state().takeBack(about(changesOf(state()).groups, label));
            expect(ownButtons(draft()).filter(({ id }) => id === "own.First.A")).toHaveLength(1);
        }
    });

    it("says what else has to go before it takes anything back", async () => {
        const { state, own, draft } = await openLab((ribbon) => withParts(ribbon, menu("own.First", "A", "B")));
        state().setText({ id: "own.First.B", action: "own.First.CustomAction" }, LABEL, "Prüfen");
        state().moveButton({ id: "own.First.A", action: "own.First.CustomAction" }, { beside: buttonOf("R1").id, side: "after" });
        const before = draft();
        const others = await state().takeBack(about(real(state()), "A"));
        expect(others.map(({ button }) => button?.label)).toEqual(["Menu"]);
        expect(draft()).toBe(before);
        expect(await state().takeBack(about(real(state()), "A"), true)).toEqual([]);
        expect(groupChanges(own(), draft())).toEqual([]);
        // The menu has only lost the entry.
        state().moveButton({ id: "own.First.A", action: "own.First.CustomAction" }, { beside: buttonOf("R1").id, side: "after" });
        expect(real(state())).toHaveLength(2);
        expect(await state().takeBack(about(real(state()), "A"))).toEqual([]);
        expect(groupChanges(own(), draft())).toEqual([]);
    });

    it("leaves an action alone that comes at the same time as its menu, as it was published", async () => {
        const { state, own, draft } = await openLab((ribbon) =>
            withParts(ribbon, menu("own.First", "A"), placedIn("own.First.Controls", "own.First.D", 15).replace('Sequence="95"', 'Sequence="90"')),
        );
        state().setText(buttonOf("R1"), LABEL, "Eins");
        state().setText(buttonOf("R2"), LABEL, "Zwei!");
        await state().takeBack(about(real(state()), "Eins"));
        expect(changesBetween(own(), draft()).map(({ part }) => part.id.slice(0, 14))).toEqual(["cmdkit.lab.R2.", "cmdkit.lab.R2."]);
    });

    it("also names a menu when only the XML tells what else has changed in it", async () => {
        const { state, draft } = await openLab((ribbon) => withParts(ribbon, menu("own.First", "A", "B")));
        state().replaceDraft(edited(draft(), "own.First.CustomAction", 'Id="own.First.B"', 'Id="own.First.B" CommandValueId="1"'));
        state().moveButton({ id: "own.First.A", action: "own.First.CustomAction" }, { beside: buttonOf("R1").id, side: "after" });
        expect((await state().takeBack(about(real(state()), "A"))).map(({ button }) => button?.label)).toEqual(["Menu"]);
    });

    it("asks before it moves a menu back that the user has moved, but not when it only got another number", async () => {
        const list = "Mscrm.Form.cmdkit_lab.MainTab.Save.Controls";
        const { state, own } = await openLab((ribbon) => withParts(ribbon, menu("own.First", "A", "B"), placedIn(list, "own.X", 89)));
        const [first, entry] = [
            { id: "own.First.Menu", action: "own.First.CustomAction" },
            { id: "own.First.A", action: "own.First.CustomAction" },
        ];
        state().moveButton(entry, { beside: first.id, side: "before" });
        const { button } = groupChanges(own(), state().edits!.draft).find((group) => group.button?.id === first.id)!;
        expect(button?.sequence).not.toBe(ownButtons(own()).find(({ id }) => id === first.id)!.sequence);
        expect(await state().takeBack(about(real(state()), "A"))).toEqual([]);
        expect(changesOf(state()).groups).toEqual([]);
        state().moveButton(first, { beside: buttonOf("R1").id, side: "before" });
        state().moveButton(entry, { beside: buttonOf("R3").id, side: "after" });
        expect((await state().takeBack(about(real(state()), "A"))).map((group) => group.button?.label)).toEqual(["Menu"]);
        expect(real(state())).toHaveLength(2);
    });

    it.each([
        ["F5", "F4", "before"],
        ["F2", "F1", "before"],
        ["R3", "R1", "before"],
        ["F1", "F6", "after"],
        ["V1", "V5", "after"],
    ] as const)("tells the move of %s from the new name of its neighbour %s, and keeps it when the name goes", async (movedKey, renamedKey, side) => {
        const { state, shown } = await openLab(undefined, movedKey === "V1" ? "view" : "form");
        const [moved, renamed] = [buttonOf(movedKey), buttonOf(renamedKey)];
        const orderNow = () => everyControl(shown()).map(({ id }) => id);
        state().moveButton(moved, { beside: renamed.id, side });
        const order = orderNow();
        state().setText(renamed, LABEL, "Neuer Name");
        const kindsOf = (id: string) =>
            real(state())
                .find(({ button }) => button?.id === id)
                ?.facts.map(({ kind }) => kind);
        expect(real(state())).toHaveLength(2);
        expect(kindsOf(moved.id)).toEqual(["moved"]);
        expect(kindsOf(renamed.id)).toEqual(["text"]);
        expect(await state().takeBack(about(real(state()), "Neuer Name"))).toEqual([]);
        expect(orderNow()).toEqual(order);
        // Of two that have only changed places, either may be called the moved one.
        expect(real(state()).flatMap(({ facts }) => facts.map(({ kind }) => kind))).toEqual(["moved"]);
    });

    it.each(["form", "view"] as const)(
        "calls the button moved that the user has dragged, wherever it goes in the %s",
        { timeout: 30_000 },
        async (location) => {
            const { state, own, shown } = await openLab(undefined, location);
            const inList = everyList(shown()).find(({ controls }) => controls.some(({ id }) => id === buttonOf(location === "form" ? "R1" : "V1").id))!;
            const ids = inList.controls.flatMap(({ id, isHidden }) => (isHidden ? [] : [id]));
            for (const [index, id] of ids.entries()) {
                const action = ownButtons(own()).find((button) => button.id === id && button.location === location)?.action ?? null;
                // All of them take 10 seconds.
                for (const beside of ids.filter((_, at) => (at + index) % 9 === 0)) {
                    state().moveButton({ id, action }, { beside, side: "after" });
                    const order = everyList(shown())
                        .find((list) => list.id === inList.id)!
                        .controls.map((control) => control.id);
                    const steps = Math.abs(order.indexOf(id) - inList.controls.findIndex((control) => control.id === id));
                    const facts = real(state()).map((group) => group.facts.map(({ kind, button }) => [kind, button.id]));
                    // Of two that have only changed places, either may be called the moved one.
                    if (steps === 1) expect(facts).toEqual([[["moved", expect.any(String)]]]);
                    else expect(facts).toEqual(steps ? [[["moved", id]]] : []);
                    if (state().edits) state().undo();
                }
            }
        },
    );

    it.each([
        ["form", "FA", ["F3"], ["F2", "F5"]],
        ["view", "V1", ["V9", "V5"], ["V3"]],
    ] as const)(
        "keeps apart what was moved and what was renamed in the %s, whatever number the moved one gets",
        async (location, movedKey, stops, renamedKeys) => {
            const { state, shown } = await openLab(undefined, location);
            const orderNow = () => everyControl(shown()).map(({ id }) => id);
            const moved = buttonOf(movedKey);
            for (const stop of stops) state().moveButton(moved, { beside: buttonOf(stop).id, side: "after" });
            const order = orderNow();
            for (const key of renamedKeys) state().setText(buttonOf(key), LABEL, `Neu ${key}`);
            const movedNow = () => real(state()).flatMap(({ facts }) => facts.flatMap(({ kind, button }) => (kind === "moved" ? [button.id] : [])));
            expect(movedNow()).toEqual([moved.id]);
            for (const key of renamedKeys) {
                expect(await state().takeBack(about(real(state()), `Neu ${key}`))).toEqual([]);
                expect(orderNow()).toEqual(order);
                expect(movedNow()).toEqual([moved.id]);
            }
        },
    );

    it("calls a button moved whose new place does not tell the bar, and brings it back", async () => {
        const { state, own } = await openLab(undefined, "view");
        const button = buttonOf("V3");
        state().moveButton(button, { into: "AIBuilder.cmdkit_lab.Flyout.Menu.MenuSection.Controls.Dummy" });
        expect(real(state()).map(inShort)).toMatchObject([{ about: "V3", facts: ["moved"] }]);
        expect(await state().takeBack(real(state())[0]!)).toEqual([]);
        expect(changesBetween(own(), state().edits!.draft)).toEqual([]);
    });

    it("leaves the others alone when a button is that of Microsoft again whose name does not tell the bar", async () => {
        const { state, orderIn, customize } = await openLab(undefined, "view");
        const [before, dummy] = ["Mscrm.HomepageGrid.cmdkit_lab.Flows.RefreshCommandBar.Flows", "AIBuilder.cmdkit_lab.Flyout.Dummy"];
        state().moveButton(buttonOf("V3"), { beside: before, side: "after" });
        customize(dummy);
        const order = orderIn("Workflow");
        const changed = real(state()).find(({ facts }) => facts.some(({ button }) => button.id === dummy))!;
        expect(await state().takeBack(changed)).toEqual([]);
        expect(orderIn("Workflow")).toEqual(order);
        expect(real(state()).map(({ button }) => button?.id)).toEqual([buttonOf("V3").id]);
    });

    it("calls a button of Microsoft moved that has an own copy now, wherever it stands", async () => {
        const { state } = await openLab();
        const remove = "Mscrm.Form.cmdkit_lab.Delete";
        const factsNow = () => real(state()).map(({ button, facts }) => [button?.id, facts.map(({ kind }) => kind)]);
        const added = state().addButton("Neu", { beside: remove, side: "after" })!;
        state().moveButton({ id: remove, action: null }, { beside: added, side: "after" });
        expect(factsNow()).toEqual(
            expect.arrayContaining([
                [remove, ["moved"]],
                [added, ["added"]],
            ]),
        );
        state().undo();
        state().undo();
        const next = buttonOf("R3").id;
        state().moveButton({ id: remove, action: null }, { beside: next, side: "after" });
        const { action } = ownButtons(state().edits!.draft).find(({ id }) => id === remove)!;
        state().moveButton({ id: remove, action }, { beside: next, side: "before" });
        expect(factsNow()).toEqual([[remove, ["moved"]]]);
    });

    it("calls a button of Microsoft moved, and not the own one it has passed", async () => {
        const { state } = await openLab();
        const remove = "Mscrm.Form.cmdkit_lab.Delete";
        state().moveButton({ id: remove, action: null }, { beside: buttonOf("R2").id, side: "before" });
        expect(real(state()).map(({ button, facts }) => [button?.id, facts.map(({ kind }) => kind)])).toEqual([[remove, ["moved"]]]);
    });

    it("asks before it moves a modern menu back that the user has moved", async () => {
        const { state, draft } = await openLab();
        const [menuId, entryId, beside] = ["D1", "K2", "S1"].map((key) => `cmdkit_mod.${key}!cmdkit_lab!0`);
        const now = (id = "") => ownButtons(draft()).find((button) => button.id === id)!;
        state().moveButton(now(menuId), { beside: buttonOf("R1").id, side: "before" });
        state().moveButton(now(entryId), { beside: beside!, side: "before" });
        const asked = draft();
        const change = real(state()).find(({ button }) => button?.id === entryId)!;
        expect((await state().takeBack(change)).map(({ button }) => button?.id)).toEqual([menuId]);
        expect(draft()).toBe(asked);
    });

    it("never calls it making room when a group or a part of a menu has got another place", async () => {
        const { state, own, draft } = await openLab((ribbon) => withParts(ribbon, ...ownGroup("Mscrm.Form.cmdkit_lab.MainTab.Own"), menu("own.First", "A")));
        const id = "Mscrm.Form.cmdkit_lab.MainTab.Own.CustomAction";
        const group = edited(own(), id, 'Template="Mscrm.Templates.Flexible2" Sequence="110"', 'Template="Mscrm.Templates.Flexible2" Sequence="5"');
        state().replaceDraft(edited(group, "own.First.CustomAction", 'Id="own.First.Section" Sequence="10"', 'Id="own.First.Section" Sequence="20"'));
        expect(real(state())).toHaveLength(2);
        const reordered = draft();
        state().setText(buttonOf("R1"), LABEL, "Eins");
        await state().takeBack(about(real(state()), "Eins"));
        expect(changesBetween(reordered, draft())).toEqual([]);
    });

    it("takes a button back in the bar it comes from, whichever is open", async () => {
        const { state } = await openLab(undefined, "view");
        const { id } = buttonOf("V3");
        state().moveButton(buttonOf("V3"), { into: "AIBuilder.cmdkit_lab.Flyout.Menu.MenuSection.Controls.Dummy" });
        const added = state().addButton("Neu", { beside: buttonOf("V1").id, side: "after" })!;
        await state().selectLocation("form");
        await state().takeBack(real(state()).find(({ button }) => button?.id === id)!);
        expect(real(state()).map(({ button }) => button?.id)).toEqual([added]);
    });

    it("names an entry that has passed others of its menu, also when it is written into it", async () => {
        const { state } = await openLab((ribbon) => withParts(ribbon, ...mixedMenu("own.First")));
        state().moveButton({ id: "own.First.A", action: "own.First.CustomAction" }, { beside: "own.First.G", side: "before" });
        expect(real(state()).map(({ facts }) => facts.map(({ kind, button }) => [kind, button.id]))).toEqual([[["moved", "own.First.A"]]]);
    });

    it("puts the entries of a menu back in order, also those that are written into it", async () => {
        const { state, own, draft } = await openLab((ribbon) => withParts(ribbon, ...mixedMenu("own.First")));
        state().moveButton({ id: "own.First.E", action: "own.First.E.CustomAction" }, { beside: "own.First.C", side: "before" });
        await state().takeBack(real(state())[0]!, true);
        expect(changesBetween(own(), draft())).toEqual([]);
    });

    it("takes a state from the history as it is, even when only numbers differ", async () => {
        const { state, own, draft } = await openLab();
        const id = state().addButton("Neu", { beside: buttonOf("F1").id, side: "after" })!;
        const onlyNumbers = { ...draft(), parts: draft().parts.filter((part) => own().parts.some((each) => each.id === part.id)) };
        expect(onlyNumbers.parts.some((part) => part.id.includes(id))).toBe(false);
        state().replaceDraft(onlyNumbers);
        expect(changesBetween(onlyNumbers, draft())).toEqual([]);
        expect(changesBetween(own(), draft()).length).toBeGreaterThan(0);
        // Another edit that leaves nothing else does not keep them.
        state().setText(buttonOf("R1"), LABEL, "Eins");
        state().setText(buttonOf("R1"), LABEL, "Eins & <Zwei>");
        expect(changesBetween(own(), draft())).toEqual([]);
    });

    it("leaves nothing behind when a new button that needed room is deleted again", async () => {
        const { state, own, draft } = await openLab();
        const id = state().addButton("Neu", { beside: buttonOf("F1").id, side: "after" })!;
        const { action } = ownButtons(draft()).find((button) => button.id === id)!;
        state().deleteButton({ id, action });
        expect(changesBetween(own(), draft())).toEqual([]);
    });

    it("counts right when a publish of another table ends while the bar is on its way", async () => {
        const { state, own, hold } = await openLab();
        const published = { ...own(), table: "account" };
        const release = hold("GetClientMetadata");
        const opening = state().selectLocation("view");
        state().settle({ ...LAB, name: "account" }, published);
        release();
        await opening;
        state().addButton("Neu", { beside: buttonOf("V1").id, side: "after" });
        expect(real(state())).toHaveLength(1);
    });

    it("leaves a menu of Microsoft hidden that a button goes back from", async () => {
        const { state, own, draft } = await openLab(
            (ribbon) =>
                withParts(
                    ribbon,
                    menu("own.First", "A", "B").replace("Mscrm.Form.cmdkit_lab.MainTab.Save", "Mscrm.HomepageGrid.cmdkit_lab.MainTab.Management"),
                ),
            "view",
        );
        const send = "Mscrm.HomepageGrid.cmdkit_lab.Send";
        state().moveButton({ id: "own.First.A", action: "own.First.CustomAction" }, { beside: `${send}.Selected`, side: "after" });
        state().hide(send);
        const after = draft();
        expect(await state().takeBack(about(real(state()), "A"))).toEqual([]);
        expect(placesOfHides(draft())).toEqual(placesOfHides(after));
        expect(groupChanges(own(), draft())).toHaveLength(1);
    });

    it("takes back one at a time, and only with the bar it belongs to", async () => {
        const { state, hold, orderIn } = await openLab();
        const before = orderIn("Save");
        state().deleteButton(buttonOf("F5"));
        state().addButton("Neu", { beside: buttonOf("F1").id, side: "after" });
        await state().selectLocation("view");
        state().setText(buttonOf("V1"), LABEL, "Eins");
        const release = hold("GetClientMetadata");
        const [deleted, renamed] = ["F5", "Eins"].map((label) => about(real(state()), label));
        const first = state().takeBack(deleted!);
        await state().takeBack(renamed!);
        release();
        await first;
        expect(real(state()).map(({ button }) => button?.label)).toEqual(expect.arrayContaining(["Neu", "Eins"]));
        expect(real(state())).toHaveLength(2);
        expect(orderIn("Save").filter((id) => before.includes(id))).toEqual(before);
        // The user has gone on to another bar in the meantime.
        const again = hold("GetClientMetadata");
        const { draft } = state().edits!;
        const second = state().takeBack(about(real(state()), "Eins"));
        const third = state().selectLocation("form");
        again();
        await Promise.all([second, third]);
        expect(state().edits!.draft).toBe(draft);
        expect(state().isTakingBack).toBe(false);
    });

    it("takes a change of another bar back, too", async () => {
        const { state } = await openLab();
        state().deleteButton(buttonOf("R2"));
        await state().selectLocation("view");
        await state().takeBack(about(changesOf(state()).groups, "Zwei"));
        expect(changesOf(state()).groups).toEqual([]);
        expect(state().location).toBe("form");
    });
});

describe("somebody else has published in the meantime", () => {
    it("and the own changes go on top when both have changed different parts", async () => {
        const { own } = await openLab();
        const base = own();
        const draft = withParts(edited(without(base, "cmdkit.lab.R2."), "cmdkit.lab.R1.Label", "Eins", "Uno"), hiddenGroup("Workflow"));
        const current = edited(without(base, "cmdkit.lab.F1."), "cmdkit.lab.R3.Label", "Drei", "Tre");
        const both = carryOver(base, draft, current)!;
        expect(changesBetween(current, both)).toEqual(changesBetween(base, draft));
        expect(changesBetween(draft, both)).toEqual(changesBetween(base, current));
    });

    it("but not when both have changed the same part", async () => {
        const { own } = await openLab();
        const base = own();
        const other = edited(base, "cmdkit.lab.R1.Label", "Eins", "Uno");
        expect(carryOver(base, edited(base, "cmdkit.lab.R1.Label", "Eins", "One"), other)).toBeNull();
        expect(carryOver(base, without(base, "cmdkit.lab.R1."), other)).toBeNull();
    });
});
