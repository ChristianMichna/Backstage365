import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { menu, withParts } from "../support/drafts";
import { publish } from "../support/publishing";
import { addClassic, bar, details, openWindow, type, undo } from "../support/openWindow";

const group = (name: string) => within(screen.getByRole("group", { name }));
const inBar = (name: string) => group("Leiste").getByRole("button", { name });
const inMenu = (menu: string, name: string) => group(`Menü „${menu}“`).getByRole("button", { name });
const entries = (menu: string) =>
    group(`Menü „${menu}“`)
        .getAllByRole("button")
        .map((entry) => entry.textContent);

/** Nothing has a size here, so everything right of or below zero is the second half of a button. */
function drag(button: HTMLElement, target: HTMLElement, side: "before" | "after") {
    const at = side === "before" ? -1 : 1;
    const send = (element: HTMLElement, type: string) =>
        fireEvent(element, Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: at, clientY: at }), { dataTransfer: {} }));
    send(button, "dragstart");
    // The browser only lets go where the page has said that it may.
    const isRefused = send(target, "dragover") && send(target, "dragover");
    if (!isRefused) send(target, "drop");
    send(button, "dragend");
    return !isRefused;
}

describe("dragging in the preview", () => {
    it("puts an own button beside any other one, and undo takes it back", async () => {
        const { user } = await openWindow(/^Formular/);
        const before = bar();
        expect(drag(inBar("Drei"), inBar("Eins & <Zwei>"), "before")).toBe(true);
        expect(bar().indexOf("Drei")).toBe(bar().indexOf("Eins & <Zwei>") - 1);
        expect(details().getByRole("heading", { name: "Drei" })).toBeVisible();
        expect(drag(inBar("Drei"), inBar("Save"), "after")).toBe(true);
        expect(bar().slice(0, 2)).toEqual(["Save", "Drei"]);
        await user.click(undo());
        await user.click(undo());
        expect(bar()).toEqual(before);
    });

    it("puts buttons into an open menu and takes them out again", async () => {
        const { user } = await openWindow(/^Hauptansicht/);
        await user.click(inBar("Export to Excel"));
        const [first, ...others] = entries("Export to Excel");
        expect(drag(inBar("V1"), inMenu("Export to Excel", first!), "after")).toBe(true);
        expect(entries("Export to Excel")).toEqual([first, "V1", ...others]);
        expect(bar()).not.toContain("V1");
        expect(drag(inMenu("Export to Excel", "V1"), inBar("V2"), "before")).toBe(true);
        expect(bar().indexOf("V1")).toBe(bar().indexOf("V2") - 1);
    });

    it("moves buttons and menus of Microsoft as well", async () => {
        const { user } = await openWindow(/^Hauptansicht/);
        const before = bar();
        await user.click(inBar("Export to Excel"));
        const inside = entries("Export to Excel");
        expect(drag(inBar("Export to Excel"), inBar(before[0]!), "before")).toBe(true);
        expect(bar()[0]).toMatch(/^Export to Excel/);
        expect(entries("Export to Excel")).toEqual(inside);
        expect(drag(inMenu("Export to Excel", inside[0]!), inBar("V2"), "after")).toBe(true);
        expect(bar()[bar().indexOf("V2") + 1]).toBe(inside[0]);
        await user.click(inBar("Export to Excel"));
        expect(entries("Export to Excel")).toEqual(inside.slice(1));
        await user.click(undo());
        await user.click(undo());
        expect(bar()).toEqual(before);
    });

    it("takes an entry back into its menu, and asks first because the menu goes along", async () => {
        const { world } = await publish((ribbon) => withParts(ribbon, menu("own.Flyout", "A", "B")));
        const { user } = await openWindow(/^Formular/, (demo) => Object.assign(demo, world));
        await user.click(inBar("Menu"));
        await user.click(inMenu("Menu", "B"));
        await type(user, "Beschriftung", "Prüfen{Enter}");
        expect(drag(inMenu("Menu", "A"), inBar("Drei"), "after")).toBe(true);
        await user.click(screen.getByRole("button", { name: "Prüfen und veröffentlichen 2" }));
        const heading = (name: string) => screen.findByRole("heading", { level: 1, name });
        await user.click(await screen.findByRole("button", { name: "Zurücknehmen: A" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Das nimmt auch alle Änderungen an „Menu“ zurück, weil sie zusammengehören.");
        await user.click(screen.getByRole("button", { name: "Behalten" }));
        expect(screen.queryByRole("alert")).toBeNull();
        expect(document.activeElement).not.toBe(document.body);
        expect(await heading("2 Änderungen")).toBeVisible();
        await user.click(screen.getByRole("button", { name: "Zurücknehmen: A" }));
        await user.click(await screen.findByRole("button", { name: "Alle zurücknehmen" }));
        expect(await screen.findByText(/^Es gibt nichts zu veröffentlichen/)).toBeVisible();
    });

    it("refuses what cannot be: a button beside itself, a menu in itself, a menu of Microsoft in a menu", async () => {
        const { user } = await openWindow(/^Formular/);
        const before = bar();
        expect(drag(inBar("Drei"), inBar("Drei"), "after")).toBe(false);
        expect(bar()).toEqual(before);

        await addClassic(user, "Neues Menü");
        await user.keyboard("Dokumente{Enter}");
        await user.click(group("Was kommt ins Menü?").getByRole("button", { name: "Zwei" }));
        expect(drag(inBar("Dokumente"), inMenu("Dokumente", "Zwei"), "after")).toBe(false);
        expect(entries("Dokumente")).toEqual(["Zwei"]);
        expect(inBar("Drei")).toHaveAttribute("draggable", "true");
    });

    it("says why a menu does not take a button, as long as it is over it", async () => {
        const { user } = await openWindow(/^Formular/);
        await user.click(inBar("Modern D1"));
        const send = (element: HTMLElement, type: string) => fireEvent(element, Object.assign(new MouseEvent(type, { bubbles: true }), { dataTransfer: {} }));
        const reason = "„Zwei“ geht nicht in „Modern D1“: Das ist ein klassischer Button, und dieses Menü ist als modernes veröffentlicht.";
        send(inBar("Zwei"), "dragstart");
        send(inMenu("Modern D1", "Modern K1"), "dragover");
        expect(screen.getByText(reason)).toBeVisible();
        send(inBar("Save"), "dragover");
        expect(screen.queryByText(reason)).toBeNull();
        send(inMenu("Modern D1", "Modern K1"), "dragover");
        send(inMenu("Modern D1", "Modern K1"), "dragleave");
        expect(screen.queryByText(reason)).toBeNull();
        send(inMenu("Modern D1", "Modern K1"), "dragover");
        send(inBar("Zwei"), "dragend");
        expect(screen.queryByText(reason)).toBeNull();
        expect(entries("Modern D1")).toEqual(["Modern K1", "Modern K2"]);
    });

    it("makes a new modern menu a classic one when a classic button comes in", async () => {
        const { user } = await openWindow(/^Formular/);
        await user.click(await screen.findByRole("button", { name: "Neues Menü" }));
        await user.keyboard("Dokumente{Enter}");
        await user.click(screen.getByRole("button", { name: /Ersten Eintrag anlegen/ }));
        await user.keyboard("Vertrag{Enter}");
        expect(drag(inBar("Save"), inMenu("Dokumente", "Vertrag"), "before")).toBe(true);
        expect(entries("Dokumente")).toEqual(["Save", "Vertrag"]);
        expect(screen.getByText("„Dokumente“ ist jetzt ein klassisches Menü, weil „Save“ ein klassischer Button ist.")).toBeVisible();
        expect(details().getByRole("heading", { name: "Save" })).toBeVisible();
    });
});
