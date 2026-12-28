/** Editing buttons of Microsoft in the window. */
import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { bar, board, details, openWindow, undo } from "../support/openWindow";

const others = () => within(screen.getByRole("region", { name: "Andere Buttons" }));
const own = () => within(screen.getByRole("region", { name: "Eigene Buttons" }));
const press = (name: string | RegExp) => details().getByRole("button", { name });
const label = () => details().getByRole("textbox", { name: "Beschriftung" });

async function openDeactivate() {
    const { user } = await openWindow(/^Formular/);
    await user.click(others().getByRole("button", { name: "Deactivate" }));
    return user;
}

const card = (name = "Deactivate") => within(screen.getByRole("article", { name }));
const publish = () => screen.getByRole("button", { name: /^Prüfen und veröffentlichen/ });

describe("a button of Microsoft", () => {
    it("opens as a chain with a click, and nothing has changed", async () => {
        const user = await openDeactivate();
        expect(card().getByText(/Original von Microsoft/)).toBeVisible();
        expect(card().getByRole("group", { name: "Gehört hierher" })).toBeVisible();
        expect(card().getByRole("button", { name: /deactivatePrimaryRecord/ })).toBeVisible();
        expect(details().getByText(/Mit deiner ersten Änderung entsteht deine eigene Version/)).toBeVisible();
        expect(details().queryByRole("button", { name: "Zurück zum Original" })).toBeNull();
        expect(others().getByRole("button", { name: "Deactivate" })).toHaveAttribute("aria-pressed", "true");
        expect(own().queryByRole("button", { name: /^Deactivate/ })).toBeNull();
        expect(publish()).toBeDisabled();
        // It makes room for the next one.
        await user.click(others().getByRole("button", { name: "Delete" }));
        expect(board()).not.toContain("Deactivate");
        expect(board()).toContain("Delete");
    });

    it("opens from the preview, too", async () => {
        const { user } = await openWindow(/^Formular/);
        await user.click(within(screen.getByRole("group", { name: "Leiste" })).getByRole("button", { name: "Deactivate" }));
        expect(card().getByText(/Original von Microsoft/)).toBeVisible();
    });

    it("becomes an own version with the first change, and is theirs again after an undo", async () => {
        const user = await openDeactivate();
        const before = bar();
        await user.clear(label());
        await user.type(label(), "Stilllegen{Enter}");
        expect(label()).toHaveFocus();
        expect(bar()).toEqual(before.map((name) => (name === "Deactivate" ? "Stilllegen" : name)));
        expect(own().getByRole("button", { name: /^Stilllegen\s*Microsoft/ })).toHaveAttribute("aria-pressed", "true");
        expect(others().queryByRole("button", { name: "Deactivate" })).toBeNull();
        await user.click(undo());
        expect(publish()).toBeDisabled();
        expect(card().getByText(/Original von Microsoft/)).toBeVisible();
        await user.type(label(), "!{Enter}");
        await user.click(press("Zurück zum Original"));
        expect(bar()).toEqual(before);
        expect(card().getByText(/Original von Microsoft/)).toBeVisible();
    });

    it("can be hidden for everybody right away", async () => {
        const user = await openDeactivate();
        await user.keyboard("{Delete}");
        expect(bar()).not.toContain("Deactivate");
        expect(own().queryByRole("button", { name: /^Deactivate/ })).toBeNull();
        expect(press("Wieder einblenden")).toBeVisible();
    });

    it("shows only its details when the app does not tell everything about it", async () => {
        const { user } = await openWindow(/^Subgrid/);
        await user.click(others().getByRole("button", { name: /^Chart Pane/ }));
        expect(details().getByText(/^Dieser Button lässt sich weder bearbeiten noch verschieben/)).toBeVisible();
        expect(screen.queryByText(/Original von Microsoft/)).toBeNull();
        expect(details().queryByRole("textbox", { name: "Beschriftung" })).toBeNull();
    });

    it("loses a condition and calls something else, and says so before the publish", async () => {
        const user = await openDeactivate();
        const count = () => card().getAllByRole("button", { name: /erfüllt|angenommen/i }).length;
        const before = count();
        await user.click(card().getAllByRole("button", { name: /erfüllt|angenommen/i })[0]!);
        await user.click(press("Bedingung entfernen"));
        expect(count()).toBe(before - 1);
        await user.click(card().getByRole("button", { name: /deactivatePrimaryRecord/ }));
        await user.click(screen.getByRole("button", { name: "Aktion entfernen" }));
        await user.click(press("Fertig"));
        expect(card().getByText("Was soll passieren?")).toBeVisible();
        await user.click(undo());
        expect(card().getByText("deactivatePrimaryRecord")).toBeVisible();
        await user.click(screen.getByRole("button", { name: /^Prüfen und veröffentlichen/ }));
        expect(await screen.findByText("Eigene Version statt des Originals von Microsoft")).toBeVisible();
        expect(screen.getByText("Eigene Bedingungen und eigener Klick")).toBeVisible();
    });
});

describe("the conditions of a button of Microsoft", () => {
    it("can be taken away, but not one that belongs to another table", async () => {
        const { user } = await openWindow(/^Formular/, ({ bars }) => {
            const form = bars.Form as { Ribbons: Array<{ DisplayRules: Record<string, Record<string, unknown>> }> };
            delete form.Ribbons[0]!.DisplayRules.cmdkit_lab!["Mscrm.CanWritePrimary"];
        });
        await user.click(others().getByRole("button", { name: "Deactivate" }));
        const removal = () => details().queryByRole("button", { name: "Bedingung entfernen" });
        await user.click(card().getByRole("button", { name: /^Tabelle hat einen Status/ }));
        expect(removal()).toBeVisible();
        await user.click(card().getByRole("button", { name: /Mscrm\.CanWritePrimary/ }));
        expect(removal()).toBeNull();
    });
});

it("shows a tooltip of Microsoft without its line breaks, and says that it is still theirs", async () => {
    const user = await openDeactivate();
    const description = () => details().getByRole("textbox", { name: "Tooltip-Beschreibung" });
    expect(description()).toHaveValue("Deactivate these Command Lab. You can reactivate these Command Lab from the Inactive Command Lab View.");
    expect(details().queryByText("Noch der Text von Microsoft.")).toBeNull();
    await user.clear(label());
    await user.type(label(), "Stilllegen{Enter}");
    expect(details().getAllByText("Noch der Text von Microsoft.")).not.toHaveLength(0);
    // Whoever only looks changes nothing.
    await user.click(description());
    await user.type(description(), "!{Backspace}{Enter}");
    await user.type(description(), "!{Escape}");
    expect(details().getAllByText("Noch der Text von Microsoft.")).not.toHaveLength(0);
    await user.clear(description());
    await user.type(description(), "Legt ihn still{Enter}");
    expect(description()).toHaveValue("Legt ihn still");
});

it("keeps its card marked when an undo takes the new condition away", async () => {
    const user = await openDeactivate();
    await user.click(card().getByRole("button", { name: "Bedingung hinzufügen" }));
    await user.click(within(details().getByRole("region", { name: "Neu" })).getByRole("button", { name: /^Recht auf die Tabelle/ }));
    await user.click(undo());
    expect(card().getByRole("button", { name: /^Deactivate.*Original von Microsoft/ })).toHaveAttribute("aria-pressed", "true");
});

describe("a menu of Microsoft", () => {
    it("opens around an entry the user has changed before", async () => {
        const { user } = await openWindow(/^Hauptansicht/);
        const menu = () => others().getAllByRole("button", { name: /^Export to Excel\s*Menü/ })[0]!;
        await user.click(menu());
        const entries = () => within(screen.getByRole("group", { name: "Einträge der App" }));
        await user.click(entries().getByRole("button", { name: "Static Worksheet" }));
        await user.type(label(), "!{Enter}");
        await user.click(menu());
        expect(card("Export to Excel").getByText(/Original von Microsoft/)).toBeVisible();
        expect(card("Static Worksheet!").queryByText(/Original von Microsoft/)).toBeNull();
        expect(entries().queryByRole("button", { name: /^Static Worksheet!/ })).toBeNull();
        expect(screen.getAllByRole("article", { name: "Export to Excel" })).toHaveLength(1);
    });

    it("opens with the entries of the app, and keeps them when it changes", async () => {
        const { user } = await openWindow(/^Hauptansicht/);
        await user.click(others().getAllByRole("button", { name: /^Export to Excel\s*Menü/ })[0]!);
        expect(card("Export to Excel").getByText(/Original von Microsoft/)).toBeVisible();
        const entries = () => within(screen.getByRole("group", { name: "Einträge der App" }));
        await user.click(entries().getByRole("button", { name: "Static Worksheet" }));
        expect(card("Static Worksheet").getByText(/Original von Microsoft/)).toBeVisible();
        expect(entries().getByRole("button", { name: "Static Worksheet" })).toHaveAttribute("aria-pressed", "true");
        await user.click(card("Export to Excel").getAllByRole("button")[0]!);
        expect(publish()).toBeDisabled();
        await user.type(label(), "!{Enter}");
        expect(own().getByRole("button", { name: /^Static Worksheet\s*Microsoft$/ })).toBeVisible();
    });
});
