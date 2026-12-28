/** What the window says and offers so that nobody needs a manual. */
import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { board, details, openWindow, undo } from "../support/openWindow";

const chain = (label: string) => within(screen.getByRole("article", { name: label }));
const list = () => within(screen.getByRole("region", { name: "Eigene Buttons" }));

describe("the next step", () => {
    it("is offered in the details of a new button until a click does something", async () => {
        const { user } = await openWindow(/^Formular/);
        await user.click(screen.getByRole("button", { name: "Neuer Button" }));
        await user.keyboard("Freigeben{Enter}");
        await user.click(details().getByRole("button", { name: /^Was soll passieren\?/ }));
        await user.click(await details().findByRole("button", { name: "cmdkit_/lab.js" }));
        await user.click(await details().findByRole("button", { name: "cmdkit.hello" }));
        await user.click(details().getByRole("button", { name: "Fertig" }));
        expect(details().getByRole("heading", { name: "Freigeben" })).toBeVisible();
        expect(details().queryByRole("button", { name: /^Was soll passieren\?/ })).toBeNull();
    });

    it("is a button of its own where there are none yet", async () => {
        const { user } = await openWindow(/^Subgrid/);
        const empty = within(screen.getByRole("region", { name: "An diesem Ort gibt es noch keine eigenen Buttons." }));
        expect(empty.getByText(/klick in der Liste oder in der Vorschau auf einen Button von Microsoft/)).toBeVisible();
        expect(screen.queryByRole("button", { name: "Nur ausgewählten Button" })).toBeNull();
        await user.click(empty.getByRole("button", { name: "Neuer Button" }));
        expect(board()).toEqual(["Neuer Button"]);
        expect(screen.queryByText("An diesem Ort gibt es noch keine eigenen Buttons.")).toBeNull();
    });

    it("leads out of the history", async () => {
        const { user } = await openWindow(/^Formular/);
        await user.click(await screen.findByRole("button", { name: "Verlauf" }));
        await user.click(await screen.findByRole("button", { name: "Zurück zu den Buttons" }));
        expect(board()).toContain("Zwei");
    });
});

describe("what has just happened", () => {
    it("is said after a button is deleted, until something else changes", async () => {
        const { user } = await openWindow(/^Formular/);
        const gone = () => screen.queryByText("„Zwei“ ist in deinem Entwurf gelöscht.");
        await user.click(chain("Zwei").getAllByRole("button")[0]!);
        await user.keyboard("{Delete}");
        expect(gone()).toBeVisible();
        await user.click(undo());
        expect(gone()).toBeNull();
        expect(board()).toContain("Zwei");
        await user.click(screen.getByRole("button", { name: "Neuer Button" }));
        expect(gone()).toBeNull();
        const lack = () => screen.queryByText("„Neuer Button“: noch keine Aktion");
        expect(lack()).toBeVisible();
        await user.click(chain("Zwei").getAllByRole("button")[0]!);
        await user.keyboard("{Delete}");
        expect(gone()).toBeVisible();
        await user.click(chain("Neuer Button").getAllByRole("button")[0]!);
        expect(lack()).toBeVisible();
    });

    it("can be undone with the usual key, except while the user is typing", async () => {
        const { user } = await openWindow(/^Formular/);
        await user.click(chain("Zwei").getAllByRole("button")[0]!);
        await user.keyboard("{Delete}");
        expect(board()).not.toContain("Zwei");
        await user.click(details().getByRole("textbox", { name: "Beschriftung" }));
        await user.keyboard("{Control>}z{/Control}");
        expect(board()).not.toContain("Zwei");
        await user.click(chain("Eins & <Zwei>").getAllByRole("button")[0]!);
        await user.keyboard("{Control>}z{/Control}");
        expect(board()).toContain("Zwei");
    });

    it("is undone once while the key is held down", async () => {
        const { user } = await openWindow(/^Formular/);
        for (const label of ["Zwei", "Drei"]) {
            await user.click(chain(label).getAllByRole("button")[0]!);
            await user.keyboard("{Delete}");
        }
        await user.keyboard("{Control>}{z>3/}{/Control}");
        expect(board()).toContain("Drei");
        expect(board()).not.toContain("Zwei");
    });
});

describe("what is wrong", () => {
    it("stands on the card of the button, too", async () => {
        const { user } = await openWindow(/^Formular/);
        await user.click(chain("Eins & <Zwei>").getByRole("button", { name: /^hello/ }));
        const name = await details().findByRole("textbox", { name: "Name der Funktion" });
        await user.clear(name);
        await user.type(name, "cmdkit.missing{Enter}");
        expect(await chain("Eins & <Zwei>").findByText("1 Problem")).toBeVisible();
        expect(list().getByText("1 Problem")).toBeVisible();
    });

    it("is not said before a publish about buttons the user has only pushed aside", async () => {
        const { user } = await openWindow(/^Hauptansicht/);
        await user.click(await screen.findByRole("button", { name: "Neuer Button" }));
        await user.keyboard("Freigeben{Enter}");
        await user.click(screen.getByRole("button", { name: /^Prüfen und veröffentlichen/ }));
        const checks = within(await screen.findByRole("region", { name: "Geprüft" }));
        expect(checks.getByText("„Freigeben“: noch keine Aktion")).toBeVisible();
        expect(checks.queryByText(/„V2“/)).toBeNull();
    });
});
