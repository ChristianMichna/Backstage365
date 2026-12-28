/** The switch in the preview that shows the buttons nobody sees at the moment, in their place. */
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { bar, details, openWindow, situation } from "../support/openWindow";

const preview = () => within(screen.getByRole("region", { name: "Vorschau" }));
const toggle = () => preview().getByRole("switch", { name: /^Verborgene zeigen/ });
const inBar = (name: string) => within(screen.getByRole("group", { name: "Leiste" })).getByRole("button", { name });
const menuOf = (name: string) => within(screen.getByRole("group", { name: `Menü „${name}“` }));

describe("the hidden buttons in the preview", () => {
    it("stand in their place and say why nobody sees them", async () => {
        const { user } = await openWindow(/^Hauptansicht/);
        const seen = bar();
        expect(seen).not.toContain("V4");
        expect(toggle()).not.toBeChecked();
        await user.click(toggle());

        expect(bar().slice(bar().indexOf("V3"), bar().indexOf("V5") + 1)).toEqual(["V3", "V4", "V5"]);
        expect(toggle()).toHaveAccessibleName(`Verborgene zeigen ${bar().length - seen.length}`);
        expect(inBar("V4")).toHaveAccessibleDescription("Nicht zu sehen, weil diese Bedingung nicht zutrifft: Genau 1 Zeile ausgewählt");
        expect(inBar("V3")).not.toHaveAccessibleDescription();
        // All of them are in the bar now, so nothing has to be said below it.
        expect(preview().queryByText(/^Nicht zu sehen:/)).toBeNull();

        await user.click(situation("1"));
        expect(inBar("V4")).not.toHaveAccessibleDescription();
        expect(inBar("V1")).toHaveAccessibleDescription("Nicht zu sehen: keine Regel zur Auswahl");

        await user.click(inBar("V8"));
        expect(details().getByRole("heading", { name: "V8" })).toBeVisible();
        await user.click(toggle());
        expect(bar()).not.toContain("V1");
        expect(preview().getByRole("button", { name: "V1 keine Regel zur Auswahl" })).toBeVisible();
    });

    it("include the entries of a menu, also when the menu itself is hidden", async () => {
        const { user } = await openWindow(/^Hauptansicht/);
        await user.click(toggle());
        await user.click(inBar("Email a Link"));
        expect(menuOf("Email a Link").getByRole("button", { name: "Of Selected Items" })).toHaveAccessibleDescription(/^Nicht zu sehen/);
        await user.click(situation("1"));
        // Another button of the same name opens no menu.
        await user.click(within(screen.getByRole("group", { name: "Leiste" })).getByRole("button", { name: "Export to Excel", expanded: false }));
        for (const entry of menuOf("Export to Excel").getAllByRole("button")) expect(entry).toHaveAccessibleDescription(/^Nicht zu sehen/);
    });

    it("leave the button of an open menu in sight, until the user scrolls", async () => {
        const { user } = await openWindow(/^Hauptansicht/);
        await user.click(toggle());
        const scroll = vi.spyOn(Element.prototype, "scrollIntoView");
        const opener = inBar("Email a Link");
        const scrolled = () => scroll.mock.contexts.filter((each) => each === opener).length;
        await user.click(opener);
        expect(scrolled()).toBe(1);
        // Everything is drawn anew, and the menu stays open.
        await user.click(situation("1"));
        expect(opener).toHaveAttribute("aria-expanded", "true");
        expect(scrolled()).toBe(1);
        scroll.mockRestore();
    });

    it("leave a button the app does not have where it was, below the bar", async () => {
        const { user } = await openWindow(/^Formular/, ({ tables }) => {
            const action = tables.ribbondiffs!.find((row) => row.diffid === "cmdkit.lab.R2.CustomAction")!;
            action.rdx = String(action.rdx).replace("cmdkit.lab.R2.Button", "cmdkit.lab.Late.Button");
        });
        await user.click(toggle());
        expect(preview().getByText("Nicht zu sehen:")).toBeVisible();
        expect(preview().getByRole("button", { name: "Zwei fehlt in der App" })).toBeVisible();
        expect(preview().queryByRole("button", { name: /^F1 trifft nicht zu/ })).toBeNull();
    });

    it("are a place to drag a button to", async () => {
        const { user } = await openWindow(/^Hauptansicht/);
        await user.click(toggle());
        const send = (element: HTMLElement, type: string) =>
            fireEvent(element, Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: 1 }), { dataTransfer: {} }));
        send(inBar("V1"), "dragstart");
        for (const type of ["dragover", "dragover", "drop"]) send(inBar("V4"), type);
        expect(bar().indexOf("V1")).toBe(bar().indexOf("V4") + 1);
    });

    it("stay in sight in the next bar, and the next time the tool opens", async () => {
        const { user, fake, openAgain } = await openWindow(/^Hauptansicht/);
        await user.click(toggle());
        await user.click(screen.getByRole("button", { name: /^Formular/ }));
        await screen.findByRole("group", { name: "Leiste" });
        expect(toggle()).toBeChecked();
        await waitFor(async () => expect(await fake.localStore.get("layout")).toMatchObject({ showsHidden: true }));
        await openAgain();
        await screen.findByRole("group", { name: "Leiste" });
        expect(toggle()).toBeChecked();
    });
});
