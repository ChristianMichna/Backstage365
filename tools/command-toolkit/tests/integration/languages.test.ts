/** Texts that differ between the languages of the environment. Whoever has none in their own language reads the one of another. */
import { describe, expect, it } from "vitest";
import { createFakeDataverseClient, demoWorld } from "../../src/adapters/fake/fakeDataverseClient";
import { loadUserLanguage } from "../../src/core/languages";
import { everyControl } from "../../src/core/ribbon/appBar";
import { groupChanges } from "../../src/core/ribbon/changeGroups";
import { textsOf } from "../../src/core/ribbon/editing";
import { loadBar } from "../../src/core/ribbon/modernCommands";
import type { OwnRibbon } from "../../src/core/ribbon/ownRibbon";
import { asInApp } from "../support/bars";
import { edited } from "../support/drafts";
import { buttonOf, openLab } from "../support/openLab";
import { LAB } from "../support/publishing";

const R1 = buttonOf("R1");
const [GERMAN, ENGLISH] = ["1031", "1033"];
const LANGUAGES = [ENGLISH, GERMAN];
const PLAIN = 'LabelText="Approve" ToolTipTitle="Approve"';
/** R1 with texts that are written into the button. */
const plain = (ribbon: OwnRibbon) => edited(ribbon, R1.action, 'LabelText="[^"]*" ToolTipTitle="[^"]*" ToolTipDescription="[^"]*"', PLAIN);

const emptyInGerman = (ribbon: OwnRibbon) => edited(ribbon, "cmdkit.lab.R1.Label", "<Titles>", '<Titles><Title description="" languagecode="1031" />');

/** @param language The one of the environment. The user has it too, unless said otherwise. */
/** Everything has arrived, as far as the app tells. */
const GERMAN_UNSEEN = { kind: "written", proof: { environment: [], app: { missing: [], unseen: [{ kind: "LocLabel" }] } } };

async function openWith(prepare?: (ribbon: OwnRibbon) => OwnRibbon, language?: number, userLanguage = language) {
    const lab = await openLab(prepare, "form", (world) => {
        if (language) world.baseLanguage = language;
        if (userLanguage !== undefined) world.userLanguage = userLanguage;
    });
    await lab.state().loadLanguages();
    const textOf = (attribute: "LabelText" | "ToolTipTitle") =>
        Object.fromEntries(textsOf(lab.draft(), R1, attribute).map((each) => [String(each.language), each.text]));
    const write = (attribute: "LabelText" | "ToolTipTitle", language: string, text: string) =>
        lab.state().setText(R1, { attribute, language }, text, false, LANGUAGES);
    return { ...lab, write, label: () => textOf("LabelText"), tooltip: () => textOf("ToolTipTitle") };
}

describe("a text in several languages", () => {
    it("has the old one everywhere until somebody translates it", async () => {
        const { write, label, tooltip, draft, own, run, shown, world, state } = await openWith(plain);
        expect(state().languages).toEqual({ status: "ready", value: LANGUAGES });
        write("LabelText", GERMAN, "Genehmigen");
        const both = { [ENGLISH]: "Approve", [GERMAN]: "Genehmigen" };
        expect([label(), tooltip()]).toEqual([both, both]);
        expect(groupChanges(own(), draft()).map(({ facts }) => facts)).toMatchObject([
            [{ kind: "text", attributes: ["LabelText", "ToolTipTitle"], language: GERMAN, before: "Approve", after: "Genehmigen" }],
        ]);
        const preview = shown();
        expect(everyControl(preview).find(({ id }) => id === R1.id)!.label).toBe("Approve");
        // The app tells nobody who reads English what German users see.
        expect(await run(own(), draft())).toMatchObject(GERMAN_UNSEEN);
        expect(asInApp(await loadBar(createFakeDataverseClient(world), LAB, "form"))).toEqual(asInApp(preview));
    });

    it("does not count as seen when it first gets a title the user does not read", async () => {
        const { write, own, run, draft } = await openWith(plain, 1031, 1033);
        write("LabelText", GERMAN, "Genehmigen");
        expect(await run(own(), draft())).toMatchObject(GERMAN_UNSEEN);
    });

    it.each([
        ["differs from the others for the first time", plain, "Approve"],
        ["was missing", undefined, "Eins & <Zwei>"],
        ["was empty", emptyInGerman, "Eins & <Zwei>"],
    ])("shows in the preview the way the user will read it when it %s", async (_, prepare, before) => {
        const { write, shown, own, run, draft, world } = await openWith(prepare, 1031);
        const label = () => everyControl(shown()).find(({ id }) => id === R1.id)!.label;
        expect(label()).toBe(before);
        write("LabelText", GERMAN, "Genehmigen");
        expect(label()).toBe("Genehmigen");
        const preview = shown();
        expect((await run(own(), draft())).kind).toBe("written");
        expect(asInApp(await loadBar(createFakeDataverseClient(world), LAB, "form"))).toEqual(asInApp(preview));
    });

    it.each([
        ["is missing", undefined],
        ["is empty", emptyInGerman],
    ])("shows in the preview the way the user will read it when another language changes and their own %s", async (_, prepare) => {
        const { write, shown, own, run, draft, world } = await openWith(prepare, 1031);
        write("LabelText", ENGLISH, "Uno");
        const preview = shown();
        expect(everyControl(preview).find(({ id }) => id === R1.id)!.label).toBe("Uno");
        expect((await run(own(), draft())).kind).toBe("written");
        expect(asInApp(await loadBar(createFakeDataverseClient(world), LAB, "form"))).toEqual(asInApp(preview));
    });

    it.each([
        ["the languages are not known", plain, []],
        [
            "it only points to a text of Microsoft",
            (ribbon: OwnRibbon) => edited(plain(ribbon), R1.action, 'LabelText="[^"]*"', 'LabelText="$$Resources:Save"'),
            LANGUAGES,
        ],
    ])("changes for everybody when %s", async (_, prepare, languages) => {
        const { state, label, xmlOf } = await openWith(prepare);
        state().setText(R1, { attribute: "LabelText", language: GERMAN }, "Genehmigen", false, languages);
        expect(label()).toEqual({ null: "Genehmigen" });
        expect(xmlOf(R1.action)).toContain('LabelText="Genehmigen"');
    });

    it("shows in the preview in the language of the environment, whatever the user has the app in", async () => {
        const german = '<Title description="Eins" languagecode="1031" /></Titles>';
        const { shown } = await openWith((ribbon) => edited(ribbon, "cmdkit.lab.R1.Label", "</Titles>", german), 1033, 1031);
        expect(everyControl(shown()).find(({ id }) => id === R1.id)!.label).toBe("Eins & <Zwei>");
    });

    it("takes a user who has never chosen a language for one of the environment's", async () => {
        const world = Object.assign(demoWorld(), { userLanguage: 0, baseLanguage: 1031 });
        expect(await loadUserLanguage(createFakeDataverseClient(world))).toBe(GERMAN);
    });

    it("stays the same for all while it says the same", async () => {
        const { write, xmlOf, changes, label, tooltip } = await openWith(plain);
        write("LabelText", GERMAN, "Approve");
        expect(changes()).toEqual([]);
        write("ToolTipTitle", GERMAN, "");
        expect(xmlOf(R1.action)).not.toContain("ToolTipTitle");
        // The first tooltip has to be there for everybody.
        write("ToolTipTitle", GERMAN, "Gibt frei");
        expect(tooltip()).toEqual({ null: "Gibt frei" });
        write("ToolTipTitle", ENGLISH, "Approves");
        expect(tooltip()).toEqual({ [ENGLISH]: "Approves", [GERMAN]: "Gibt frei" });
        expect(label()).toEqual({ null: "Approve" });
    });

    it("gets the one that is missing, also in a tooltip that is the same text", async () => {
        const shared = 'ToolTipTitle="$$LocLabels:cmdkit.lab.R1.Label"';
        const { write, label, tooltip } = await openWith((ribbon) => edited(ribbon, R1.action, 'ToolTipTitle="[^"]*"', shared));
        write("LabelText", GERMAN, "Eins");
        const both = { [ENGLISH]: "Eins & <Zwei>", [GERMAN]: "Eins" };
        expect([label(), tooltip()]).toEqual([both, both]);
    });

    it("takes a tooltip that says the same along in its own language only", async () => {
        // The label has one language here, and the tooltip is written into the button.
        const { write, label, tooltip, own, run, draft } = await openWith();
        write("LabelText", ENGLISH, "One");
        expect(label()).toEqual({ [ENGLISH]: "One" });
        expect(tooltip()).toEqual({ [ENGLISH]: "One", [GERMAN]: "Eins & <Zwei>" });
        expect(groupChanges(own(), draft()).map(({ facts }) => facts)).toMatchObject([
            [{ kind: "text", attributes: ["LabelText", "ToolTipTitle", "ToolTipDescription"], language: ENGLISH, after: "One" }],
        ]);
        // The tooltip has a label of its own now, with a German title the app does not show to this user.
        expect(await run(own(), draft())).toMatchObject(GERMAN_UNSEEN);
        // Emptying a text that is not there takes nothing away from the others.
        const before = draft();
        write("ToolTipTitle", "1036", "");
        expect(draft()).toBe(before);
    });

    it("goes away as a whole when a tooltip becomes empty, but a label never does", async () => {
        const { write, label, tooltip, changes } = await openWith(plain);
        write("LabelText", GERMAN, "Genehmigen");
        write("ToolTipTitle", GERMAN, " ");
        expect(tooltip()).toEqual({ null: "" });
        write("LabelText", GERMAN, " ");
        expect(label()).toEqual({ [ENGLISH]: "Approve", [GERMAN]: "Genehmigen" });
        expect(changes().filter(({ kind }) => kind === "LocLabel")).toHaveLength(1);
    });
});
