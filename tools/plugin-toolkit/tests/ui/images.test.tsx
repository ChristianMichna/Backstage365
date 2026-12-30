/** What a class gets that is registered nowhere, as its step will later give it: images and the unsecure configuration. */
import { screen, waitFor, within } from "@testing-library/react";
import { expect, test } from "vitest";
import type { FakeWorld } from "../../src/adapters/fake/demoWorld";
import { bar, inputs, openProject } from "../support/openWindow";

/** CleanPhone as if it also read these images. */
const reading = (lines: string) => (world: FakeWorld) => {
    const [path, file] = [...world.files].find(([name]) => name.endsWith("CleanPhone.cs"))!;
    world.files.set(path, { ...file, text: file.text.replace("var entered", `${lines}\n            var entered`) });
};

async function openClass(change?: (world: FakeWorld) => void) {
    const opened = await openProject(change);
    await opened.choose(/^CleanPhone/);
    const pickTable = async (name: string) => {
        await opened.click(/^Tabelle: /);
        await opened.user.type(screen.getByRole("searchbox", { name: /^Tabelle/ }), name);
        await opened.click(new RegExp(`^${name}`));
    };
    await pickTable("Account");
    const pickRecord = () => opened.pickRecord("Datensatz", "Contoso ?6f");
    const name = (moment: string) => inputs().getByRole("textbox", { name: `Name des ${moment}` });
    const column = async (of: string) => opened.user.click(await screen.findByRole("checkbox", { name: new RegExp(`\\(${of}\\)$|^${of}$`) }));
    const when = async (stage: string) => opened.user.selectOptions(bar().getByRole("combobox", { name: "Zeitpunkt" }), stage);
    const on = async (message: string) => opened.user.selectOptions(bar().getByRole("combobox", { name: "Bei" }), message);
    return { ...opened, pickTable, pickRecord, name, column, when, on };
}

const offered = (label: string) => screen.queryByRole("button", { name: label });

test("runs the class with the images and the configuration the user gives it", async () => {
    const { click, user, run, world, pickRecord, name, column, change } = await openClass();
    await pickRecord();
    await change("telephone1", "040 7 7");
    await click("PreImage hinzufügen");
    // Before saving there is nothing from after the change.
    expect(offered("PostImage hinzufügen")).toBeNull();
    expect(name("PreImage")).toHaveValue("PreImage");
    // Typing replaces the proposed name.
    await user.keyboard("before");
    await click("Spalten des PreImage: Alle Spalten");
    await column("telephone1");
    await column("name");
    await user.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: "Spalten des PreImage: name, telephone1" })).toBeVisible();
    // Back to all of them with one click.
    await click("Spalten des PreImage: name, telephone1");
    await user.click(screen.getByRole("checkbox", { name: "Alle Spalten" }));
    expect(screen.getByRole("button", { name: "Spalten des PreImage: Alle Spalten" })).toBeVisible();
    await column("telephone1");
    await column("name");
    await user.keyboard("{Escape}");
    await user.type(inputs().getByRole("textbox", { name: "Unsecure-Konfiguration" }), "+43");

    await run();
    expect(world.asked).toMatchObject([{ step: { stage: 20, configuration: "+43", images: [{ alias: "before", type: 0, columns: ["name", "telephone1"] }] } }]);
});

test("offers only the images Dataverse has for the message and the stage", async () => {
    const { click, user, run, world, change, when, on, pickTable, column } = await openClass();
    await when("PostOperation");
    await click("PreImage hinzufügen");
    await click("PostImage hinzufügen");
    await click("Spalten des PostImage: Alle Spalten");
    await column("name");

    await on("Delete");
    expect(screen.queryByRole("textbox", { name: "Name des PostImage" })).toBeNull();
    expect(screen.getByRole("textbox", { name: "Name des PreImage" })).toBeVisible();

    // Nothing is there before a record is new.
    await on("Create");
    expect(screen.queryByRole("textbox", { name: "Name des PreImage" })).toBeNull();
    await change("telephone1", "040 7 7");
    await run();
    expect(world.asked[0]).toMatchObject({ step: { images: [{ alias: "PostImage", type: 1, columns: ["name"] }] } });
    expect((world.asked[0] as { step: { images: unknown[] } }).step.images).toHaveLength(1);

    await user.clear(screen.getByRole("textbox", { name: "Name des PostImage" }));
    expect(screen.getByText("Ohne Namen bekommt der Lauf dieses Image nicht.")).toBeVisible();
    await run();
    expect(world.asked[1]).toMatchObject({ step: { images: [] } });
    await user.type(screen.getByRole("textbox", { name: "Name des PostImage" }), "PostImage");

    // Another table has other columns.
    await on("Update");
    await when("PostOperation");
    await pickTable("Contact");
    expect(screen.getByRole("button", { name: "Spalten des PostImage: Alle Spalten" })).toBeVisible();

    await click("PostImage „PostImage“ entfernen");
    expect(screen.queryByRole("textbox", { name: "Name des PostImage" })).toBeNull();
    expect(offered("PostImage hinzufügen")).toBeVisible();
});

test("says which image the code reads and the run lacks, and adds it with one click", async () => {
    const { click, when, name } = await openClass(
        reading(`var before = context.PreEntityImages["before"];
            context.PreEntityImages.TryGetValue("old", out var old);
            // context.PreEntityImages["gone"]
            var text = "context.PreEntityImages[\\"text\\"]";
            var after = context.PostEntityImages["after"];`),
    );
    const images = () => within(inputs().getByRole("group", { name: "Images" }));
    const warning = (read: RegExp) => images().queryByText(read, { selector: "code" });
    expect(await screen.findByText('PreEntityImages["before"]')).toBeVisible();
    expect(warning(/"old"/)).toBeVisible();
    expect(warning(/"gone"|"text"|"after"/)).toBeNull();

    await click("PreImage „before“ hinzufügen");
    expect(name("PreImage")).toHaveValue("before");
    expect(warning(/"before"/)).toBeNull();

    await when("PostOperation");
    expect(warning(/PostEntityImages\["after"\]/)).toBeVisible();
    await click("PostImage „after“ hinzufügen");
    expect(name("PostImage")).toHaveValue("after");
});

test("saves images and configuration with the inputs, and runs them with them again", async () => {
    const { click, user, run, world, pickRecord, change } = await openClass();
    await pickRecord();
    await change("telephone1", "040 7 7");
    await click("PreImage hinzufügen");
    await user.type(inputs().getByRole("textbox", { name: "Unsecure-Konfiguration" }), "+43");
    await run();
    await click("Diese merken");
    await user.type(screen.getByRole("textbox", { name: "Name" }), "Mit PreImage");
    await click("Merken");
    await screen.findByRole("group", { name: "Diese Eingaben" });

    await click("PreImage „PreImage“ entfernen");
    await user.clear(inputs().getByRole("textbox", { name: "Unsecure-Konfiguration" }));
    await click("Alle prüfen");
    await waitFor(() => expect(world.asked).toHaveLength(2));
    expect(world.asked[1]).toMatchObject({ step: { configuration: "+43", images: [{ alias: "PreImage", type: 0 }] } });
});

test("offers every column a record has for an image, but none that only repeats another", async () => {
    const { click, pickTable } = await openClass();
    const column = (name: string) => screen.queryByRole("checkbox", { name: new RegExp(`${name}\\)$|^${name}$`) });
    await click("PreImage hinzufügen");
    await click("Spalten des PreImage: Alle Spalten");
    // Nobody can set when a record was made, an image holds it all the same.
    expect(await screen.findByRole("checkbox", { name: /createdon/ })).toBeVisible();
    expect(column("ownerid")).toBeVisible();
    expect(column("owneridname")).toBeNull();
    // A column that names a table is one like any other.
    await pickTable("Task");
    await click("Spalten des PreImage: Alle Spalten");
    expect(await screen.findByRole("checkbox", { name: /activitytypecode/ })).toBeVisible();
});

test("starts no run when Enter is pressed on a column, and takes a name without the blanks around it", async () => {
    const { click, user, run, world, pickRecord, change, column } = await openClass();
    await pickRecord();
    await change("telephone1", "040 7 7");
    await click("PreImage hinzufügen");
    await user.keyboard(" before ");
    await click("Spalten des PreImage: Alle Spalten");
    await column("name");
    await user.keyboard("{Enter}");
    expect(world.asked).toEqual([]);
    await user.keyboard("{Escape}");
    await run();
    expect(world.asked).toMatchObject([{ step: { images: [{ alias: "before", columns: ["name"] }] } }]);
});

test("says when two images of a kind have the same name, and sends the first", async () => {
    const { click, user, run, world, pickRecord, change } = await openClass(
        reading(`var one = context.PreEntityImages?["one"];
            context.PreEntityImages.GetValueOrDefault("two");`),
    );
    await pickRecord();
    await change("telephone1", "040 7 7");
    await click("PreImage „one“ hinzufügen");
    await click("PreImage „two“ hinzufügen");
    const second = within(inputs().getByRole("group", { name: "PreImage „two“" })).getByRole("textbox", { name: "Name des PreImage" });
    await user.clear(second);
    await user.type(second, "one");
    expect(screen.getByText("Ein anderes PreImage heißt schon so, der Lauf bekommt nur das erste.")).toBeVisible();
    await run();
    expect(world.asked).toMatchObject([{ step: { images: [{ alias: "one", type: 0 }] } }]);
});

test("asks for neither images nor configuration where the step is registered", async () => {
    const { choose } = await openProject();
    await choose(/^WatchAccount\s*Update/);
    expect(offered("PreImage hinzufügen")).toBeNull();
    expect(inputs().queryByRole("textbox", { name: "Unsecure-Konfiguration" })).toBeNull();
});
