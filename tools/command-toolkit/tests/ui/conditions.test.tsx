import { cleanup, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { FakeWorld } from "../../src/adapters/fake/fakeDataverseClient";
import { choice, bar, details, field, openWindow, situation, type, undo } from "../support/openWindow";

type User = Awaited<ReturnType<typeof openWindow>>["user"];
const chain = (name: string) => within(screen.getByRole("article", { name }));
const conditions = (name: string) => within(chain(name).getByRole("group", { name: "Erscheint, wenn" }));
const click = (user: User, name: string | RegExp) => user.click(details().getByRole("button", { name }));

async function addCondition(user: User, button: string, kind: RegExp) {
    await user.click(conditions(button).getByRole("button", { name: "Bedingung hinzufügen" }));
    await user.click(within(details().getByRole("region", { name: "Neu" })).getByRole("button", { name: kind }));
}

const pickRow = async (user: User, list: string, name: RegExp) => {
    const shown = details().queryByRole("region", { name: list }) ?? details().getByRole("group", { name: list });
    await user.click(await within(shown).findByRole("button", { name }));
};
const asked = (button: string) =>
    conditions(button)
        .getAllByRole("button", { name: /Spaltenwert/ })
        .map((each) => each.textContent.replace(/(Angenommen.*)?Spaltenwert.*/, ""));
/** What the function gets, in its order. */
const passed = () =>
    within(details().getByRole("region", { name: "Parameter" }))
        .queryAllByRole("listitem")
        .map((each) => each.textContent);
const openButton = (user: User, name: RegExp) => user.click(within(screen.getByRole("region", { name: "Eigene Buttons" })).getByRole("button", { name }));

describe("a new condition", () => {
    it("is not mixed up with those of other buttons, which only wait to be taken over", async () => {
        const { user } = await openWindow(/^Hauptansicht/);
        const offers = conditions("V1").getByRole("group", { name: "Eine nehmen, die andere Buttons haben:" });
        await user.click(within(offers).getByRole("button", { name: /^canRun/ }));
        expect(conditions("V1").queryByRole("group", { name: "Eine nehmen, die andere Buttons haben:" })).toBeNull();
        expect(within(conditions("V1").getByRole("group", { name: "Gerade möglich" })).getByRole("button", { name: /^canRun/ })).toBeVisible();
    });

    it("on a form asks for the state of the record, and the preview goes by it at once", async () => {
        const { user } = await openWindow(/^Formular/);
        await addCondition(user, "Eins & <Zwei>", /^Formularstatus/);
        // Nothing comes before the user has said which one.
        expect(conditions("Eins & <Zwei>").queryByRole("button", { name: /^Datensatz ist/ })).toBeNull();
        await user.click(choice("Formularstatus", "Datensatz ist gespeichert"));
        expect(screen.getByRole("complementary", { name: "Details" })).toHaveFocus();
        // Also an inactive record is saved.
        expect(choice("Formularstatus", "Datensatz ist gespeichert")).toHaveAttribute("aria-pressed", "true");
        await user.click(situation("Inaktiv"));
        expect(bar()).toContain("Eins & <Zwei>");
        await user.click(choice("Formularstatus", "Datensatz ist neu"));
        expect(details().getByRole("heading", { name: "Datensatz ist neu" })).toBeVisible();
        expect(conditions("Eins & <Zwei>").getByRole("button", { name: /^Datensatz ist neu/ })).toHaveAttribute("aria-pressed", "true");
        expect(bar()).not.toContain("Eins & <Zwei>");
        await user.click(situation("Neu"));
        expect(bar()).toContain("Eins & <Zwei>");
        // Another one about the same thing would only contradict it.
        await addCondition(user, "Eins & <Zwei>", /^Formularstatus/);
        await user.click(choice("Formularstatus", "Datensatz ist inaktiv"));
        expect(conditions("Eins & <Zwei>").getAllByRole("button", { name: /^Datensatz ist/ })).toHaveLength(1);
        expect(choice("Formularstatus", "Datensatz ist inaktiv")).toHaveAttribute("aria-pressed", "true");
        await user.click(undo());
        await user.click(undo());
        await user.click(undo());
        expect(conditions("Eins & <Zwei>").queryByRole("button", { name: /^Datensatz ist/ })).toBeNull();
    });

    it("in a view asks how many rows are selected, also in numbers of the user's own", async () => {
        const { user } = await openWindow(/^Hauptansicht/);
        await user.click(within(screen.getByRole("region", { name: "Eigene Buttons" })).getByRole("button", { name: /^V1/ }));
        await addCondition(user, "V1", /^Auswahl/);
        expect(details().getByRole("heading", { name: "Genau 1 Zeile ausgewählt" })).toBeVisible();
        await user.click(choice("Ausgewählte Zeilen", "Mindestens 1 Zeile ausgewählt"));
        expect(field("Höchstens")).toHaveValue("");
        await type(user, "Höchstens", "3{Enter}");
        expect(details().getByRole("heading", { name: "1 bis 3 Zeilen ausgewählt" })).toBeVisible();
        // The least never stands above the most, and what is no number is not taken over.
        await type(user, "Mindestens", "5{Enter}");
        expect(details().getByRole("heading", { name: "Genau 5 Zeilen ausgewählt" })).toBeVisible();
        await type(user, "Höchstens", "2{Enter}");
        expect(details().getByRole("heading", { name: "Genau 2 Zeilen ausgewählt" })).toBeVisible();
        await user.click(situation("2"));
        expect(bar()).toContain("V1");
        await user.click(situation("3+"));
        expect(bar()).not.toContain("V1");
        await type(user, "Höchstens", "viele{Enter}");
        expect(field("Höchstens")).toHaveValue("2");
    });

    it("can ask for the value of a column, by the names of the environment", async () => {
        const { user } = await openWindow(/^Formular/);
        await addCondition(user, "Eins & <Zwei>", /^Spaltenwert/);
        // Nothing is there before the user has chosen both.
        await pickRow(user, "Spalte", /^Kind/);
        expect(conditions("Eins & <Zwei>").queryByRole("button", { name: /^Kind/ })).toBeNull();
        await pickRow(user, "Wert", /^Big/);
        expect(screen.getByRole("complementary", { name: "Details" })).toHaveFocus();
        expect(details().getByRole("heading", { name: "Kind ist „Big“" })).toBeVisible();
        expect(conditions("Eins & <Zwei>").getByRole("button", { name: /^Kind ist „Big“.*Spaltenwert/ })).toBeVisible();
        await pickRow(user, "Wert", /^Small/);
        expect(details().getByRole("heading", { name: "Kind ist „Small“" })).toBeVisible();

        // Another value of the same column would contradict it, another column adds up.
        await addCondition(user, "Eins & <Zwei>", /^Spaltenwert/);
        await pickRow(user, "Spalte", /^Kind/);
        await pickRow(user, "Wert", /^Big/);
        await addCondition(user, "Eins & <Zwei>", /^Spaltenwert/);
        await pickRow(user, "Spalte", /^Name/);
        await type(user, "Wert", "Conto");
        // Nothing is there before the text is complete.
        expect(asked("Eins & <Zwei>")).toEqual(["Kind ist „Big“"]);
        await user.keyboard("so{Enter}");
        expect(screen.getByRole("complementary", { name: "Details" })).toHaveFocus();
        expect(asked("Eins & <Zwei>")).toEqual(["Kind ist „Big“", "Name ist „Contoso“"]);
        await type(user, "Wert", "Fabrikam{Enter}");
        expect(asked("Eins & <Zwei>")).toEqual(["Kind ist „Big“", "Name ist „Fabrikam“"]);
    });

    it("goes to another column, and back with an undo", async () => {
        const { user } = await openWindow(/^Formular/);
        await addCondition(user, "Eins & <Zwei>", /^Spaltenwert/);
        await pickRow(user, "Spalte", /^Kind/);
        await pickRow(user, "Wert", /^Big/);
        await click(user, "Andere Spalte");
        await pickRow(user, "Spalte", /^Status\s*statecode/);
        await pickRow(user, "Wert", /^Active/);
        expect(details().getByRole("heading", { name: "Status ist „Active“" })).toBeVisible();
        await user.click(undo());
        expect(details().getByRole("heading", { name: "Kind ist „Big“" })).toBeVisible();
        expect(choice("Wert", "Big")).toHaveAttribute("aria-pressed", "true");
        // Also when the list of columns is open, and only the value goes back.
        await pickRow(user, "Wert", /^Small/);
        await click(user, "Andere Spalte");
        await user.click(undo());
        expect(choice("Wert", "Big")).toHaveAttribute("aria-pressed", "true");
        // What has been typed goes away, the keyboard stays.
        await click(user, "Andere Spalte");
        await pickRow(user, "Spalte", /^Name/);
        await user.type(details().getByRole("textbox", { name: "Wert" }), "Contoso{Enter}");
        expect(details().getByRole("heading", { name: "Name ist „Contoso“" })).toBeVisible();
        expect(screen.getByRole("complementary", { name: "Details" })).toHaveFocus();
    });

    it("tells what happens while the app does not know the value, which a rule of another tool may have different", async () => {
        const { user } = await openWindow(/^Formular/);
        await openButton(user, /^F4/);
        // The names come without asking for them.
        await user.click(await conditions("F4").findByRole("button", { name: /^Name ist „Vorschau 1“/ }));
        expect(details().getByText(/trifft die Bedingung auch zu/)).toBeVisible();
        await addCondition(user, "F4", /^Spaltenwert/);
        await pickRow(user, "Spalte", /^Name/);
        expect(details().getByText(/Sonst trifft die Bedingung nie zu/)).toBeVisible();
        await type(user, "Wert", "Contoso{Enter}");
        expect(asked("F4")).toEqual(["Name ist „Contoso“"]);
        expect(details().getByText(/Sonst trifft die Bedingung nie zu/)).toBeVisible();
    });

    /** Leaves only the value rules that `stays` wants, so that nothing else asks for the columns. */
    const onlyValueRules = (stays: (definition: string) => boolean) => (world: FakeWorld) => {
        world.tables.appactions = [];
        for (const rule of world.tables.ribbonrules!) {
            const definition = String(rule.ruledefinition);
            if (!stays(definition)) rule.ruledefinition = definition.replace(/<ValueRule[^>]*>/, '<FormStateRule State="Create" />');
        }
    };

    it("names the columns also inside an either-or, and only reads them when a button asks for one", async () => {
        const reads = (urls: string[]) => urls.filter((url) => url.includes("AttributeMetadata")).length;
        const without = await openWindow(
            /^Formular/,
            onlyValueRules(() => false),
        );
        expect(reads(without.requests)).toBe(0);
        cleanup();
        await openWindow(
            /^Formular/,
            onlyValueRules((definition) => definition.includes("<OrRule>")),
        );
        await openButton(without.user, /^F6/);
        expect(await conditions("F6").findByRole("button", { name: /Name ist „Vorschau 2“/ })).toBeVisible();
    });

    it("never lets the user type a value while it is not known whether there are some to choose from", async () => {
        const { user, hold, openTable } = await openWindow(/^Formular/, ({ tables }) => {
            for (const rule of tables.ribbonrules!) rule.ruledefinition = String(rule.ruledefinition).replaceAll("cmdkit_name", "cmdkit_kind");
        });
        const release = hold("AttributeMetadata");
        await user.click(screen.getByTitle(/Tabelle wechseln$/));
        await openTable();
        await openButton(user, /^F4/);
        await user.click(await conditions("F4").findByRole("button", { name: /^cmdkit_kind ist „Vorschau 1“/ }));
        expect(details().queryByRole("textbox")).toBeNull();
        release();
        expect(await details().findByRole("button", { name: "Big" })).toBeVisible();
    });

    it("says when the columns do not load, and tries again", async () => {
        const PATH = "EntityDefinitions(LogicalName='cmdkit_lab')/Attributes/Microsoft.Dynamics.CRM.PicklistAttributeMetadata";
        let rows: Array<Record<string, unknown>> = [];
        const { user, world } = await openWindow(/^Formular/, ({ tables }) => {
            rows = tables[PATH] ?? [];
            Reflect.deleteProperty(tables, PATH);
        });
        await addCondition(user, "Eins & <Zwei>", /^Spaltenwert/);
        const retry = within(await details().findByRole("alert")).getByRole("button", { name: "Nochmal versuchen" });
        world.tables[PATH] = rows;
        await user.click(retry);
        await pickRow(user, "Spalte", /^Kind/);
        expect(choice("Wert", "Big")).toBeVisible();
    });

    it("can ask a function of the user, which gets the form", async () => {
        const { user } = await openWindow(/^Formular/);
        await openButton(user, /^Zwei/);
        await addCondition(user, "Zwei", /^Eigenes JavaScript/);
        await pickRow(user, "Bibliothek", /^cmdkit_\/lab\.js/);
        expect(details().getByText(/^Die Bedingung trifft nur zu, wenn die Funktion wahr liefert/)).toBeVisible();
        // The button asks this one already. It can ask it again, because it may get something else.
        await pickRow(user, "Funktion", /^cmdkit\.canRun/);
        expect(conditions("Zwei").getAllByRole("button", { name: /^canRun/ })).toHaveLength(2);
        expect(screen.getByRole("complementary", { name: "Details" })).toHaveFocus();
        expect(details().getByRole("heading", { name: "canRun" })).toBeVisible();
        expect(passed()).toEqual(["primaryformContext"]);
        await click(user, "Parameter 1 entfernen: formContext");
        await pickRow(user, "Funktion", /^cmdkit\.hello/);
        expect(passed()).toEqual([expect.stringMatching(/^primaryKann leer bleiben/)]);
        expect(
            conditions("Zwei")
                .getAllByRole("button", { name: /JavaScript/ })
                .map((each) => each.textContent),
        ).toEqual([expect.stringMatching(/^canRun/), expect.stringMatching(/^hello/)]);
        await user.click(undo());
        expect(choice("Funktion", "cmdkit.canRun")).toHaveAttribute("aria-pressed", "true");
        await pickRow(user, "Funktion", /^cmdkit\.hello/);
        await click(user, "Andere Bibliothek");
        await user.click(undo());
        expect(choice("Funktion", "cmdkit.canRun")).toHaveAttribute("aria-pressed", "true");
        // What the function gets has nothing to do with the file.
        await click(user, "Andere Bibliothek");
        await click(user, "Auswählen");
        await pickRow(user, "Was bekommt „primary“?", /^formContext/);
        expect(details().getByRole("region", { name: "Bibliothek" })).toBeVisible();

        // One the tool does not find is there once the name is complete.
        await addCondition(user, "Zwei", /^Eigenes JavaScript/);
        await pickRow(user, "Bibliothek", /^cmdkit_\/lab\.js/);
        await user.type(details().getByRole("textbox", { name: "Name der Funktion" }), " {Enter}");
        expect(details().getByRole("textbox", { name: "Name der Funktion" })).toHaveFocus();
        await type(user, "Name der Funktion", "cmdkit.secret");
        expect(conditions("Zwei").queryByRole("button", { name: /^secret/ })).toBeNull();
        await click(user, "Hinzufügen");
        expect(conditions("Zwei").getByRole("button", { name: /^secret/ })).toBeVisible();
        expect(await details().findByText(/Die Funktion „cmdkit\.secret“ gibt es in keinem Skript/)).toBeVisible();
    });

    it("can ask for a privilege of the user, for each one once", async () => {
        const { user } = await openWindow(/^Formular/);
        await user.click(within(screen.getByRole("region", { name: "Eigene Buttons" })).getByRole("button", { name: /^Zwei/ }));
        await addCondition(user, "Zwei", /^Recht auf die Tabelle/);
        await user.click(choice("Benutzer darf", "löschen"));
        await addCondition(user, "Zwei", /^Recht auf die Tabelle/);
        expect(conditions("Zwei").getByRole("button", { name: /^Benutzer darf löschen.*Recht auf cmdkit_lab/ })).toBeVisible();
        await addCondition(user, "Zwei", /^Recht auf die Tabelle/);
        expect(conditions("Zwei").getAllByRole("button", { name: /^Benutzer darf ändern.*Recht auf cmdkit_lab/ })).toHaveLength(1);
    });

    it("can ask for a privilege on the record of the form", async () => {
        const { user } = await openWindow(/^Formular/);
        await addCondition(user, "Eins & <Zwei>", /^Recht auf den Datensatz/);
        await user.click(choice("Benutzer darf", "den Datensatz löschen"));
        const both = conditions("Eins & <Zwei>");
        expect(both.getByRole("button", { name: /^Benutzer darf den Datensatz löschen.*Recht auf den Datensatz/ })).toBeVisible();
        expect(both.getByRole("button", { name: /^Benutzer darf ändern.*Recht auf cmdkit_lab/ })).toBeVisible();
    });
});

describe("a condition other buttons have too", () => {
    const share = async (user: User) => {
        await addCondition(user, "Eins & <Zwei>", /^Formularstatus/);
        await user.click(choice("Formularstatus", "Datensatz ist gespeichert"));
        await user.click(within(screen.getByRole("region", { name: "Eigene Buttons" })).getByRole("button", { name: /^Zwei/ }));
        await user.click(conditions("Zwei").getByRole("button", { name: "Bedingung hinzufügen" }));
        await user.click(
            within(details().getByRole("region", { name: "Von deinen Buttons" })).getByRole("button", { name: /^Datensatz ist gespeichert\s*Formularstatus/ }),
        );
        await user.click(conditions("Zwei").getByRole("button", { name: /^Datensatz ist gespeichert\s*Formularstatus/ }));
        expect(details().getByText("Wird auch von Eins & <Zwei> benutzt.")).toBeVisible();
    };
    const openFirst = async (user: User) => {
        await user.click(within(screen.getByRole("region", { name: "Eigene Buttons" })).getByRole("button", { name: /^Eins/ }));
        return conditions("Eins & <Zwei>");
    };

    it("only changes for this one", async () => {
        const { user } = await openWindow(/^Formular/);
        await share(user);
        expect(choice("Änderung gilt für", "Nur diesen Button")).toHaveAttribute("aria-pressed", "true");
        // What is chosen already changes nothing, so the buttons go on sharing it.
        await click(user, "Datensatz ist gespeichert");
        expect(choice("Änderung gilt für", "Nur diesen Button")).toBeVisible();
        await click(user, "Datensatz ist neu");
        expect(details().getByRole("heading", { name: "Datensatz ist neu" })).toBeVisible();
        expect(choice("Formularstatus", "Datensatz ist neu")).toHaveFocus();
        expect(details().queryByRole("group", { name: "Änderung gilt für" })).toBeNull();
        expect((await openFirst(user)).getByRole("button", { name: /^Datensatz ist gespeichert\s*Formularstatus/ })).toBeVisible();
    });

    it("waits with a number until the user has said for whom", async () => {
        const { user } = await openWindow(/^Hauptansicht/);
        const open = (name: string) =>
            user.click(within(screen.getByRole("region", { name: "Eigene Buttons" })).getByRole("button", { name: new RegExp(`^${name}`) }));
        await open("V1");
        await addCondition(user, "V1", /^Auswahl/);
        await type(user, "Höchstens", "7{Enter}");
        await open("V2");
        await user.click(conditions("V2").getByRole("button", { name: "Bedingung hinzufügen" }));
        await user.click(within(details().getByRole("region", { name: "Von deinen Buttons" })).getByRole("button", { name: /^1 bis 7 Zeilen/ }));
        await user.click(conditions("V2").getByRole("button", { name: /^1 bis 7 Zeilen/ }));
        await type(user, "Höchstens", "4");
        await click(user, /^Alle \d+ Buttons/);
        await user.keyboard("{Enter}");
        await open("V1");
        expect(conditions("V1").getByRole("button", { name: /^1 bis 4 Zeilen/ })).toBeVisible();
    });

    it("goes on changing for all when an alternative moves the condition elsewhere", async () => {
        const { user } = await openWindow(/^Formular/);
        await share(user);
        await click(user, "Alle 2 Buttons");
        await click(user, "„Oder“ und „Nicht“ einblenden");
        await click(user, "Oder eine andere Bedingung");
        await click(user, /^Eigenes JavaScript/);
        await pickRow(user, "Bibliothek", /lab\.js/);
        await pickRow(user, "Funktion", /^cmdkit\.canRun/);
        expect(choice("Änderung gilt für", "Alle 2 Buttons")).toHaveAttribute("aria-pressed", "true");
        await click(user, "darf nicht zutreffen");
        expect((await openFirst(user)).getByRole("button", { name: /^Datensatz ist gespeichert oder \(Nicht: canRun\)/ })).toBeVisible();
    });

    it("changes for all when the user says so", async () => {
        const { user } = await openWindow(/^Formular/);
        await share(user);
        await click(user, "Alle 2 Buttons");
        await click(user, "Datensatz ist neu");
        await click(user, "Datensatz ist inaktiv");
        expect((await openFirst(user)).getByRole("button", { name: /^Datensatz ist inaktiv/ })).toBeVisible();
    });
});

describe("for experts", () => {
    const alternatives = () =>
        within(details().getByRole("region", { name: "Eine davon genügt" }))
            .getAllByRole("listitem")
            .map((each) => each.textContent);
    const reasons = (name: string) => within(screen.getByRole("article", { name })).queryByText("gerade zu sehen");

    it("one of several conditions is enough, whatever they ask for", async () => {
        const { user } = await openWindow(/^Formular/);
        await openButton(user, /^F1/);
        await user.click(situation("Vorhanden"));
        await user.click(conditions("F1").getByRole("button", { name: /^Datensatz ist neu/ }));
        expect(details().queryByRole("button", { name: "Oder eine andere Bedingung" })).toBeNull();
        expect(reasons("F1")).toBeNull();
        // Whoever adds one more learns that all of them count, and what else there is.
        await user.click(conditions("F1").getByRole("button", { name: "Bedingung hinzufügen" }));
        expect(details().getByText(/^Der Button erscheint nur, wenn alle/)).toBeVisible();
        await click(user, "„Oder“ und „Nicht“ einblenden");
        expect(details().getByText(/Soll eine davon genügen, wähl die vorhandene aus/)).toBeVisible();
        await user.click(conditions("F1").getByRole("button", { name: /^Datensatz ist neu/ }));

        await click(user, "Oder eine andere Bedingung");
        await click(user, /^Eigenes JavaScript/);
        await pickRow(user, "Bibliothek", /lab\.js/);
        await pickRow(user, "Funktion", /^cmdkit\.canRun/);
        expect(details().getByRole("heading", { name: "Datensatz ist neu oder canRun" })).toBeVisible();
        expect(alternatives()).toEqual(["Datensatz ist neu", "canRun"]);
        // A script may say yes.
        expect(within(screen.getByRole("article", { name: "F1" })).getByText("wahrscheinlich zu sehen")).toBeVisible();
        // The new one is open, and the other one a click away.
        expect(details().getByRole("region", { name: "Parameter" })).toBeVisible();
        await click(user, "Datensatz ist neu");
        await user.click(choice("Formularstatus", "Datensatz ist inaktiv"));
        expect(alternatives()).toEqual(["Datensatz ist inaktiv", "canRun"]);

        await user.click(choice("Diese Bedingung", "darf nicht zutreffen"));
        await user.click(choice("Formularstatus", "Datensatz ist schreibgeschützt"));
        expect(alternatives()).toEqual(["Nicht: Datensatz ist schreibgeschützt", "canRun"]);
        await user.click(undo());
        await user.click(undo());

        // A privilege and a script do not fit into one rule.
        await click(user, "Oder eine andere Bedingung");
        expect(details().queryByRole("button", { name: /^Recht auf die Tabelle/ })).toBeNull();
        expect(details().getByText(/Ein Recht auf die Tabelle lässt sich im Ribbon nicht mit JavaScript/)).toBeVisible();
        await click(user, "Oder eine andere Bedingung");

        // The one the user looks at stays open when another one goes.
        await click(user, "Oder eine andere Bedingung");
        await click(user, /^Formularstatus/);
        await user.click(choice("Formularstatus", "Datensatz ist gespeichert"));
        await click(user, "canRun");
        await click(user, "„Datensatz ist inaktiv“ entfernen");
        expect(alternatives()).toEqual(["canRun", "Datensatz ist gespeichert"]);
        expect(details().getByRole("region", { name: "Parameter" })).toBeVisible();
        await click(user, "„Datensatz ist gespeichert“ entfernen");
        expect(details().getByRole("heading", { name: "canRun" })).toBeVisible();
        expect(details().queryByRole("region", { name: "Eine davon genügt" })).toBeNull();
        await user.click(undo());
        await user.click(undo());
        expect(alternatives()).toEqual(["Datensatz ist inaktiv", "canRun", "Datensatz ist gespeichert"]);
    });

    it("a second privilege starts like the first and can become another one", async () => {
        const { user } = await openWindow(/^Formular/);
        await addCondition(user, "Eins & <Zwei>", /^Recht auf die Tabelle/);
        await click(user, "„Oder“ und „Nicht“ einblenden");
        await click(user, "Oder eine andere Bedingung");
        await click(user, /^Recht auf die Tabelle/);
        // Others may be about another table.
        const mayWrite = "Benutzer darf ändern (Recht auf cmdkit_lab)";
        expect(alternatives()).toEqual([mayWrite, mayWrite]);
        await user.click(choice("Benutzer darf", "löschen"));
        expect(alternatives()).toEqual([mayWrite, "Benutzer darf löschen (Recht auf cmdkit_lab)"]);
    });
});

describe("a value that must not be there", () => {
    const add = async (user: User, comparison: string, value: RegExp) => {
        await addCondition(user, "Eins & <Zwei>", /^Spaltenwert/);
        await pickRow(user, "Spalte", /^Kind/);
        if (comparison === "ist nicht gleich") await user.click(choice("Vergleich", comparison));
        await pickRow(user, "Wert", value);
    };

    it("takes no settings for experts, and an empty column is another value too", async () => {
        const { user } = await openWindow(/^Formular/);
        await add(user, "ist nicht gleich", /^Big/);
        expect(details().getByRole("heading", { name: "Kind ist nicht „Big“" })).toBeVisible();
        expect(choice("Vergleich", "ist nicht gleich")).toHaveAttribute("aria-pressed", "true");
        expect(details().getByText(/^Ist die Spalte leer/)).toBeVisible();
        await user.click(choice("Vergleich", "ist gleich"));
        expect(details().getByRole("heading", { name: "Kind ist „Big“" })).toBeVisible();
        expect(details().getByText(/Sonst trifft die Bedingung nie zu/)).toBeVisible();
        await user.click(choice("Vergleich", "ist nicht gleich"));
        expect(details().getByText(/^Ist die Spalte leer/)).toBeVisible();
    });

    it("does not say that an empty column meets the condition that it is not empty", async () => {
        const { user } = await openWindow(/^Formular/);
        await addCondition(user, "Eins & <Zwei>", /^Spaltenwert/);
        await pickRow(user, "Spalte", /^Name/);
        await user.click(choice("Vergleich", "ist nicht gleich"));
        // Before there is a value, the hint must be true for whatever the user adds, also for none.
        expect(details().queryByText(/^Ist die Spalte leer/)).toBeNull();
        await click(user, "Hinzufügen");
        expect(details().getByRole("heading", { name: /ist nicht leer$/ })).toBeVisible();
        expect(details().getByText("Ist die Spalte nicht auf dem Formular oder in der Ansicht, trifft die Bedingung auch zu.")).toBeVisible();
        expect(details().queryByText(/^Ist die Spalte leer/)).toBeNull();
    });

    it("goes out with the value after the user has picked another column", async () => {
        const { user } = await openWindow(/^Formular/);
        await add(user, "ist gleich", /^Big/);
        await click(user, "Andere Spalte");
        await pickRow(user, "Spalte", /^Status\s*statecode/);
        await user.click(choice("Vergleich", "ist nicht gleich"));
        expect(asked("Eins & <Zwei>")).toEqual(["Kind ist „Big“"]);
        await pickRow(user, "Wert", /^Active/);
        expect(asked("Eins & <Zwei>")).toEqual(["Status ist nicht „Active“"]);
    });

    it("is forgotten when the user goes back to the first column without a value", async () => {
        const { user } = await openWindow(/^Formular/);
        await add(user, "ist gleich", /^Big/);
        await click(user, "Andere Spalte");
        await pickRow(user, "Spalte", /^Status\s*statecode/);
        await user.click(choice("Vergleich", "ist nicht gleich"));
        await click(user, "Andere Spalte");
        await pickRow(user, "Spalte", /^Kind/);
        expect(choice("Vergleich", "ist gleich")).toHaveAttribute("aria-pressed", "true");
        await pickRow(user, "Wert", /^Small/);
        expect(asked("Eins & <Zwei>")).toEqual(["Kind ist „Small“"]);
    });

    it("adds up with others", async () => {
        const { user } = await openWindow(/^Formular/);
        await add(user, "ist nicht gleich", /^Big/);
        await add(user, "ist nicht gleich", /^Small/);
        const both = ["Kind ist nicht „Big“", "Kind ist nicht „Small“"];
        expect(asked("Eins & <Zwei>")).toEqual(both);
        await add(user, "ist nicht gleich", /^Big/);
        expect(asked("Eins & <Zwei>")).toEqual(both);
    });
});

describe("a condition about a column the user does not see", () => {
    const openCondition = async (user: User, button: string, text: RegExp) => {
        await openButton(user, new RegExp(`^${button}`));
        await user.click(await conditions(button).findByRole("button", { name: text }));
    };

    it("says that the app never knows the value when no form has the column", async () => {
        const { user } = await openWindow(/^Formular/);
        await openCondition(user, "FB", /^createdon ist „x“.*auf keinem Formular$/);
        expect(details().getByText(/^„createdon“ steht auf keinem Formular dieser Tabelle/)).toBeVisible();
        // There is nothing left to assume.
        expect(details().queryByRole("group", { name: "In der Vorschau annehmen" })).toBeNull();
    });

    it("names the forms that lack the column, and says nothing when all have it", async () => {
        const { user } = await openWindow(/^Formular/, ({ tables }) => {
            const [form] = tables.systemforms!.filter(({ type }) => type === 2);
            const without = String(form!.formxml).replace(/<control id="cmdkit_name"[^>]*>/, "");
            tables.systemforms!.push({ ...form, name: "Kurzform", formxml: without });
        });
        await openCondition(user, "F4", /^Name ist „Vorschau 1“/);
        expect(details().getByText(/^„Name“ fehlt auf diesen Formularen.*: Kurzform$/)).toBeVisible();
        await openCondition(user, "FE", /^Status ist „Active“/);
        expect(details().queryByText(/Formularen/)).toBeNull();
    });

    it("speaks of views in a view", async () => {
        const { user } = await openWindow(/^Hauptansicht/, ({ tables }) => {
            const rule = tables.ribbonrules!.find(({ ruleid }) => ruleid === "cmdkit.lab.V7.Enable");
            rule!.ruledefinition = String(rule!.ruledefinition).replace("cmdkit_name", "cmdkit_kind");
        });
        await openCondition(user, "V7", /Kind ist .*in keiner Ansicht/);
        expect(details().getByText(/^„Kind“ steht in keiner Ansicht dieser Tabelle/)).toBeVisible();
    });

    it("warns of nothing while the forms did not load", async () => {
        const { user } = await openWindow(/^Formular/, ({ tables }) => {
            Reflect.deleteProperty(tables, "systemforms");
        });
        await openCondition(user, "FB", /^createdon ist „x“/);
        expect(details().queryByText(/Formular dieser Tabelle/)).toBeNull();
        expect(details().getByRole("group", { name: "In der Vorschau annehmen" })).toBeVisible();
    });
});

describe("a condition about a right that has to go far", () => {
    it("says how far", async () => {
        await openWindow(/^Formular/, ({ tables }) => {
            const rule = tables.ribbonrules!.find(({ ruleid }) => ruleid === "cmdkit.lab.NurAdmin");
            rule!.ruledefinition = String(rule!.ruledefinition).replace("Basic", "Global");
        });
        expect(conditions("Eins & <Zwei>").getByRole("button", { name: /^Benutzer darf ändern \(in der ganzen Organisation\)/ })).toBeVisible();
    });
});
