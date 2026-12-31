/** Texts in the languages of the environment. */
import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { FakeWorld } from "../../src/adapters/fake/fakeDataverseClient";
import { addClassic, bar, board, choice, details, field, openWindow, type, undo } from "../support/openWindow";

type User = Awaited<ReturnType<typeof openWindow>>["user"];
const open = (user: User, name: RegExp) => user.click(within(screen.getByRole("region", { name: "Eigene Buttons" })).getByRole("button", { name }));

/** With modern commands, the languages come with the ribbon. */
const withoutModern = ({ tables }: FakeWorld) => void (tables.appactions = []);

describe("the languages of a button", () => {
    it("are offered where the environment has several, and stay chosen from button to button", async () => {
        const { user } = await openWindow(/^Formular/);
        expect(await details().findByText("In dieser Umgebung gibt es auch: Deutsch.")).toBeVisible();
        expect(details().queryByRole("group", { name: "Sprache" })).toBeNull();
        await user.click(details().getByRole("button", { name: "Sprachen einblenden" }));
        expect(choice("Sprache", "Englisch")).toHaveAttribute("aria-pressed", "true");

        await user.click(choice("Sprache", "Deutsch"));
        expect(field("Beschriftung")).toHaveValue("");
        expect(details().getByText("Hier fehlt der Text. Wer Deutsch eingestellt hat, liest in der App „Eins & <Zwei>“.")).toBeVisible();
        await type(user, "Beschriftung", "Eins auf Deutsch");
        // The field stays while the text gets its languages.
        expect(field("Beschriftung")).toHaveFocus();
        await user.keyboard("{Enter}");
        expect(details().queryByText(/Hier fehlt der Text/)).toBeNull();
        await user.click(choice("Sprache", "Englisch"));
        expect(field("Beschriftung")).toHaveValue("Eins & <Zwei>");

        await user.click(choice("Sprache", "Deutsch"));
        await open(user, /^Zwei/);
        expect(choice("Sprache", "Deutsch")).toHaveAttribute("aria-pressed", "true");
        // The name of a new one is for the user first.
        await user.click(screen.getByRole("button", { name: "Neuer Button" }));
        expect(choice("Sprache", "Englisch")).toHaveAttribute("aria-pressed", "true");
    });

    it("start in the default language of the environment, not in the one of the user", async () => {
        const { user } = await openWindow(/^Formular/, (each) => {
            // French has no text here, so the window offers to show the languages.
            Object.assign(each, { baseLanguage: 1031, languages: [1033, 1031, 1036], userLanguage: 1033 });
            const label = each.tables.ribbondiffs!.find(({ diffid }) => diffid === "cmdkit.lab.R1.Label")!;
            label.rdx = String(label.rdx).replace("</Titles>", '<Title description="Eins" languagecode="1031" /></Titles>');
        });
        expect(board()).toContain("Eins");
        expect(bar()).toContain("Eins");
        expect(field("Beschriftung")).toHaveValue("Eins");
        await type(user, "Beschriftung", "Freigeben{Enter}");
        expect(bar()).toContain("Freigeben");
        await user.click(details().getByRole("button", { name: "Sprachen einblenden" }));
        expect(choice("Sprache", "Deutsch")).toHaveAttribute("aria-pressed", "true");
        await user.click(choice("Sprache", "Englisch"));
        expect(field("Beschriftung")).toHaveValue("Eins & <Zwei>");
    });

    it.each([
        [1031, "Neuer Button"],
        [1033, "New button"],
    ])("name a new button in the default language of the environment (%i)", async (baseLanguage, name) => {
        const { user } = await openWindow(/^Formular/, (world) => Object.assign(world, { baseLanguage, languages: [1033, 1031] }));
        await addClassic(user, "Neuer Button");
        expect(field("Beschriftung")).toHaveValue(name);
    });

    /** A German environment, and a user who reads it in English. */
    const germanEnvironment = (world: FakeWorld) => {
        Object.assign(world, { baseLanguage: 1031, languages: [1033, 1031], userLanguage: 1033 });
        const label = world.tables.ribbondiffs!.find(({ diffid }) => diffid === "cmdkit.lab.R1.Label")!;
        label.rdx = String(label.rdx).replace("</Titles>", '<Title description="Eins" languagecode="1031" /></Titles>');
    };

    it("do not wait for the bar to show and name buttons in the default language", async () => {
        const { hold, openAgain } = await openWindow(/^Formular/, germanEnvironment);
        hold("GetClientMetadata");
        await openAgain();
        await waitFor(() => expect(board()).toContain("Eins"));
    });

    it("name a new button in the default language also while the bar is missing", async () => {
        const { user, hold, openAgain } = await openWindow(/^Formular/);
        hold("GetClientMetadata");
        await openAgain();
        await waitFor(() => expect(board()).toContain("Eins & <Zwei>"));
        await addClassic(user, "Neuer Button");
        expect(field("Beschriftung")).toHaveValue("New button");
    });

    it("name buttons in the default language before publishing and in the history", async () => {
        const { user } = await openWindow(/^Formular/, germanEnvironment);
        await type(user, "Beschriftung", "Freigeben{Enter}");
        await user.click(screen.getByRole("button", { name: "Prüfen und veröffentlichen 1" }));
        expect(await screen.findByRole("heading", { level: 2, name: "Freigeben" })).toBeVisible();
        await user.click(screen.getByRole("button", { name: "In Contoso veröffentlichen" }));
        await user.click(await screen.findByRole("button", { name: "Weiterarbeiten" }));
        await user.click(screen.getByRole("button", { name: "Verlauf" }));
        expect(await screen.findByRole("button", { name: /^2.*Freigeben: Beschriftung/ })).toBeVisible();
    });

    it("tell which of them still say the old label", async () => {
        const { user } = await openWindow(/^Formular/, ({ tables }) => {
            const label = tables.ribbondiffs!.find(({ diffid }) => diffid === "cmdkit.lab.R1.Label")!;
            label.rdx = String(label.rdx).replace("</Titles>", '<Title description="Eins" languagecode="1031" /></Titles>');
        });
        const hint = () => details().queryByText(/^In anderen Sprachen steht noch/);
        expect(hint()).toBeNull();
        await type(user, "Beschriftung", "One{Enter}");
        expect(hint()).toHaveTextContent("In anderen Sprachen steht noch: Deutsch „Eins“.");
        await user.click(choice("Sprache", "Deutsch"));
        expect(hint()).toBeNull();
        await type(user, "Beschriftung", "Uno{Enter}");
        await user.click(choice("Sprache", "Englisch"));
        expect(hint()).toBeNull();
    });

    it("of a new button say the same until the user translates them", async () => {
        const { user } = await openWindow(/^Formular/);
        await user.click(await details().findByRole("button", { name: "Sprachen einblenden" }));
        await addClassic(user, "Neuer Button");
        await user.keyboard("Approve{Enter}");
        await user.click(choice("Sprache", "Deutsch"));
        expect(field("Beschriftung")).toHaveValue("Approve");
        expect(details().getAllByText("Steht gerade in allen Sprachen.")).not.toHaveLength(0);
        await type(user, "Beschriftung", "Genehmigen{Enter}");
        await user.click(choice("Sprache", "Englisch"));
        expect(field("Beschriftung")).toHaveValue("Approve");
        // The user of the demo reads the app in English.
        expect(bar()).toContain("Approve");
        expect(board()).toContain("Approve");
    });

    it("cost nobody a tooltip while the user has not asked for them", async () => {
        const { user } = await openWindow(/^Formular/, (each) => {
            each.languages = [1033, 1031, 1036];
            const label = each.tables.ribbondiffs!.find(({ diffid }) => diffid === "cmdkit.lab.R1.Label")!;
            label.rdx = String(label.rdx).replace("</Titles>", '<Title description="Eins" languagecode="1031" /></Titles>');
        });
        // The label has two of the three languages, the tooltip is one for all.
        expect(await details().findByText("In dieser Umgebung gibt es auch: Französisch.")).toBeVisible();
        expect(details().getAllByText("Steht in allen Sprachen, auch nach einer Änderung.")).toHaveLength(2);
        await type(user, "Tooltip-Titel", "Hilfe{Enter}");
        await user.click(choice("Sprache", "Deutsch"));
        expect(field("Tooltip-Titel")).toHaveValue("Hilfe");
        expect(details().getAllByText("Steht in allen Sprachen, auch nach einer Änderung.")).toHaveLength(2);
    });

    it("come before the texts, so that no word ends up in two of them", async () => {
        let release = () => {};
        const { user } = await openWindow(/^Formular/, (world, hold) => {
            withoutModern(world);
            release = hold("RetrieveProvisionedLanguages");
        });
        expect(field("Beschriftung")).toBeVisible();
        await user.click(screen.getByRole("button", { name: "Einstellungen" }));
        await user.click(screen.getByRole("button", { name: /^Experte/ }));
        await user.click(screen.getByRole("button", { name: "Fertig" }));
        expect(details().queryByRole("textbox", { name: "Beschriftung" })).toBeNull();
        release();
        expect(await details().findByRole("textbox", { name: "Beschriftung" })).toHaveValue("Eins & <Zwei>");
        expect(choice("Sprache", "Englisch")).toHaveAttribute("aria-pressed", "true");
    });

    it("do not wait for the bar, so that no word ends up in two of them", async () => {
        const { user, hold, openAgain } = await openWindow(/^Formular/, (world) => {
            Object.assign(world, { languages: [1033, 1031], userLanguage: 1031 });
            const label = world.tables.ribbondiffs!.find(({ diffid }) => diffid === "cmdkit.lab.R1.Label")!;
            label.rdx = String(label.rdx).replace("</Titles>", '<Title description="Eins" languagecode="1031" /></Titles>');
        });
        const release = hold("GetClientMetadata");
        await openAgain();
        await open(user, /^Eins/);
        expect(await details().findByRole("textbox", { name: "Beschriftung" })).toHaveValue("Eins & <Zwei>");
        await type(user, "Beschriftung", "Appro");
        release();
        await screen.findByRole("group", { name: "Leiste" });
        await user.type(field("Beschriftung"), "ve{Enter}");
        expect(field("Beschriftung")).toHaveValue("Approve");
        await user.click(choice("Sprache", "Deutsch"));
        expect(field("Beschriftung")).toHaveValue("Eins");
    });

    it("say whether the tooltip goes along with the label", async () => {
        const hint = () => details().queryByText("Der Tooltip sagt dasselbe und ändert sich mit.");
        const { user } = await openWindow(/^Formular/, (world) => {
            const label = world.tables.ribbondiffs!.find(({ diffid }) => diffid === "cmdkit.lab.R2.Label")!;
            label.rdx = String(label.rdx).replace("</Titles>", '<Title description="Zwei" languagecode="1031" /></Titles>');
        });
        expect(hint()).toBeVisible();
        // Somebody else still reads the same word here, so the tooltip for everybody stays.
        await open(user, /^Zwei/);
        expect(hint()).toBeNull();
        await type(user, "Beschriftung", "Two{Enter}");
        expect(field("Tooltip-Titel")).toHaveValue("Zwei");
    });

    it("keep their tooltips while the user begins one with a space", async () => {
        const { user } = await openWindow(/^Formular/, (world) => {
            const rows = world.tables.ribbondiffs!;
            const button = rows.find(({ diffid }) => diffid === "cmdkit.lab.R1.CustomAction")!;
            button.rdx = String(button.rdx).replace(/ToolTipTitle="[^"]*"/, 'ToolTipTitle="$LocLabels:cmdkit.lab.R2.Label"');
            const label = rows.find(({ diffid }) => diffid === "cmdkit.lab.R2.Label")!;
            label.rdx = String(label.rdx).replace("</Titles>", '<Title description="Alt" languagecode="1031" /></Titles>');
        });
        await user.click(choice("Sprache", "Deutsch"));
        await type(user, "Tooltip-Titel", " Hilfe{Enter}");
        expect(field("Tooltip-Titel")).toHaveValue(" Hilfe");
        await user.click(choice("Sprache", "Englisch"));
        expect(field("Tooltip-Titel")).toHaveValue("Zwei");
        await user.click(undo());
        await user.click(choice("Sprache", "Deutsch"));
        expect(field("Tooltip-Titel")).toHaveValue("Alt");
    });

    it("can be loaded again, and until then a change is for everybody", async () => {
        const { user, world } = await openWindow(/^Formular/, (each) => {
            withoutModern(each);
            Reflect.deleteProperty(each, "languages");
        });
        await user.click(screen.getByRole("button", { name: "Einstellungen" }));
        await user.click(screen.getByRole("button", { name: /^Experte/ }));
        await user.click(screen.getByRole("button", { name: "Fertig" }));
        const problem = within(details().getByRole("alert"));
        await type(user, "Tooltip-Titel", "Hilfe{Enter}");
        world.languages = [1033, 1031];
        await user.click(problem.getByRole("button", { name: "Nochmal versuchen" }));
        await user.click(await details().findByRole("button", { name: "Deutsch" }));
        expect(field("Tooltip-Titel")).toHaveValue("Hilfe");
    });

    it("are no topic where there is only one", async () => {
        const { user } = await openWindow(/^Formular/, (world) => void (world.languages = [1033]));
        expect(field("Beschriftung")).toHaveValue("Eins & <Zwei>");
        expect(details().queryByRole("button", { name: "Sprachen einblenden" })).toBeNull();
        await user.click(screen.getByRole("button", { name: "Einstellungen" }));
        await user.click(screen.getByRole("button", { name: /^Experte/ }));
        await user.click(screen.getByRole("button", { name: "Fertig" }));
        expect(details().getByText("In dieser Umgebung ist nur eine Sprache installiert.")).toBeVisible();
        expect(details().queryByRole("group", { name: "Sprache" })).toBeNull();
    });
});
