import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { menu, withParts } from "../support/drafts";
import { publish } from "../support/publishing";
import { addClassic, bar, board, details, field, openWindow, type, undo } from "../support/openWindow";

const group = (name: string) => within(screen.getByRole("group", { name }));
const inBar = (name: string) => group("Leiste").getByRole("button", { name });
const inMenu = (menu: string, name: string) => group(`Menü „${menu}“`).getByRole("button", { name });
const entries = (menu: string) =>
    group(`Menü „${menu}“`)
        .getAllByRole("button")
        .map((entry) => entry.textContent);

/**
 * Nothing has a size here, so everything right of or below zero is the end of a button. In its middle is only what has got one.
 * @param look What the user looks at before they let go.
 */
function drag(button: HTMLElement, target: HTMLElement, side: "before" | "middle" | "after" = "after", look: () => void = () => {}) {
    const at = { before: -1, middle: 50, after: 101 }[side];
    if (side === "middle") target.getBoundingClientRect = () => new DOMRect(0, 0, 100, 100);
    const send = (element: HTMLElement, type: string) =>
        fireEvent(element, Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: at, clientY: at }), { dataTransfer: {} }));
    send(button, "dragstart");
    // The browser only lets go where the page has said that it may.
    const isRefused = send(target, "dragover");
    look();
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

describe("dragging from the list", () => {
    const own = (name: string | RegExp) => within(screen.getByRole("region", { name: "Eigene Buttons" })).getByRole("button", { name });
    const others = (name: string | RegExp) => within(screen.getByRole("region", { name: "Andere Buttons" })).getByRole("button", { name });
    const chain = (name: string) => screen.getByRole("article", { name });
    const says = (text: string) => () => expect(screen.getByText(text)).toBeVisible();
    const publishing = () => screen.getByRole("button", { name: /^Prüfen und veröffentlichen/ });

    async function openWithMenu() {
        const window = await openWindow(/^Formular/);
        await addClassic(window.user, "Neues Menü");
        await window.user.keyboard("Dokumente{Enter}");
        return window;
    }
    const intoMenu = () => screen.getByRole("group", { name: "Was kommt ins Menü?" });

    it("opens a button of Microsoft on the board, where it keeps its place in the bar", async () => {
        await openWindow(/^Formular/);
        const before = bar();
        expect(drag(others("Deactivate"), chain("Drei"), "before", says("Loslassen, um „Deactivate“ hier zu öffnen"))).toBe(true);
        expect(screen.queryByText(/^Loslassen/)).toBeNull();
        expect(within(chain("Deactivate")).getByText(/Original von Microsoft/)).toBeVisible();
        expect(details().getByRole("heading", { name: "Deactivate" })).toBeVisible();
        expect(bar()).toEqual(before);
        expect(publishing()).toBeDisabled();
    });

    it("adds a new button or menu between two others and waits for its name", async () => {
        const { user } = await openWindow(/^Formular/);
        const before = board();
        const at = before.indexOf("Drei");
        expect(drag(await screen.findByRole("button", { name: "Neuer Button" }), chain("Drei"), "before", says("Vor „Drei“"))).toBe(true);
        expect(field("Beschriftung")).toHaveFocus();
        await user.keyboard("Prüfen{Enter}");
        expect(board()).toEqual([...before.slice(0, at), "Prüfen", ...before.slice(at)]);
        expect(drag(screen.getByRole("button", { name: "Neues Menü" }), chain("Drei"), "after", says("Hinter „Drei“"))).toBe(true);
        await user.keyboard("Dokumente{Enter}");
        expect(board()).toEqual([...before.slice(0, at), "Prüfen", "Drei", "Dokumente", ...before.slice(at + 1)]);
    });

    it("moves an own button to another place of the bar", async () => {
        const { user } = await openWindow(/^Formular/);
        const before = bar();
        expect(drag(own(/^Drei/), chain("Eins & <Zwei>"), "before", says("Vor „Eins & <Zwei>“"))).toBe(true);
        expect(bar().indexOf("Drei")).toBe(bar().indexOf("Eins & <Zwei>") - 1);
        expect(details().getByRole("heading", { name: "Drei" })).toBeVisible();
        expect(drag(own(/^Drei/), chain("Drei"))).toBe(false);
        await user.click(undo());
        expect(bar()).toEqual(before);
    });

    it("moves an own version of a button of Microsoft like any own button", async () => {
        const { user } = await openWindow(/^Formular/);
        await user.click(others("Deactivate"));
        await type(user, "Beschriftung", "Stilllegen{Enter}");
        expect(drag(own(/^Stilllegen/), chain("Drei"), "before", says("Vor „Drei“"))).toBe(true);
        expect(bar().indexOf("Stilllegen")).toBe(bar().indexOf("Drei") - 1);
    });

    it("puts new buttons, own ones and those of Microsoft into a menu", async () => {
        const { user } = await openWithMenu();
        expect(drag(own(/^Zwei/), intoMenu(), "after", says("Ins Menü „Dokumente“"))).toBe(true);
        expect(entries("Dokumente")).toEqual(["Zwei"]);
        const next = () => screen.getByRole("group", { name: "Weitere Einträge für „Dokumente“" });
        expect(drag(others("Deactivate"), next(), "after", says("Ins Menü „Dokumente“"))).toBe(true);
        expect(entries("Dokumente")).toEqual(["Zwei", "Deactivate"]);
        expect(drag(screen.getByRole("button", { name: "Neuer Button" }), next())).toBe(true);
        await user.keyboard("Vertrag{Enter}");
        expect(entries("Dokumente")).toEqual(["Zwei", "Deactivate", "Vertrag"]);
        // Between two entries as well.
        expect(drag(own(/^Vertrag/), chain("Zwei"), "before", says("Vor „Zwei“"))).toBe(true);
        expect(entries("Dokumente")).toEqual(["Vertrag", "Zwei", "Deactivate"]);
        expect(drag(screen.getByRole("button", { name: "Neuer Button" }), chain("Zwei"), "before")).toBe(true);
        await user.keyboard("Rechnung{Enter}");
        expect(entries("Dokumente")).toEqual(["Vertrag", "Rechnung", "Zwei", "Deactivate"]);
    });

    it("takes a button in that is dropped on the menu itself, and puts it in front only at its upper edge", async () => {
        await openWithMenu();
        expect(drag(own(/^Zwei/), chain("Dokumente"), "after", says("Ins Menü „Dokumente“"))).toBe(true);
        expect(drag(others("Deactivate"), chain("Dokumente"), "after", says("Ins Menü „Dokumente“"))).toBe(true);
        expect(entries("Dokumente")).toEqual(["Zwei", "Deactivate"]);
        expect(drag(own(/^Drei/), chain("Dokumente"), "before", says("Vor „Dokumente“"))).toBe(true);
        expect(within(chain("Dokumente")).getByText("2 Einträge")).toBeVisible();
        expect(bar()[bar().indexOf("Dokumente") - 1]).toBe("Drei");
        // One of Microsoft would not go in front, so there it opens.
        expect(drag(others("Delete"), chain("Dokumente"), "before", says("Loslassen, um „Delete“ hier zu öffnen"))).toBe(true);
    });

    it("adds the first button to an empty bar", async () => {
        await openWindow(/^Subgrid/);
        const empty = screen.getByRole("region", { name: "An diesem Ort gibt es noch keine eigenen Buttons." });
        const [inList] = screen.getAllByRole("button", { name: "Neuer Button" });
        expect(drag(inList!, empty, "after", says("Loslassen, um „Neuer Button“ hier anzulegen"))).toBe(true);
        expect(board()).toEqual(["Neuer Button"]);
        expect(field("Beschriftung")).toHaveFocus();
    });

    it("puts a menu behind the whole menu it is dropped on, because a new one is meant for the bar", async () => {
        const { user } = await openWithMenu();
        const at = board().indexOf("Dokumente");
        expect(drag(screen.getByRole("button", { name: "Neues Menü" }), intoMenu(), "after", says("Hinter „Dokumente“"))).toBe(true);
        await user.keyboard("Mehr{Enter}");
        expect(board().slice(at, at + 2)).toEqual(["Dokumente", "Mehr"]);
    });

    it("says why a menu does not take a button", async () => {
        const { user } = await openWindow(/^Formular/);
        await user.click(own(/^Modern D1/));
        const reason = "„Zwei“ geht nicht in „Modern D1“: Das ist ein klassischer Button, und dieses Menü ist als modernes veröffentlicht.";
        expect(drag(own(/^Zwei/), screen.getByRole("group", { name: "Weitere Einträge für „Modern D1“" }), "after", says(reason))).toBe(false);
        expect(screen.queryByText(reason)).toBeNull();
        expect(entries("Modern D1")).toEqual(["Modern K1", "Modern K2"]);
    });

    it("says why a split button does not go into a menu", async () => {
        const { user } = await openWindow(/^Formular/, (world) => {
            const row = world.tables.ribbondiffs!.find(({ diffid }) => diffid === "cmdkit.lab.F2.CustomAction")!;
            row.rdx = String(row.rdx).replace("<Button", "<SplitButton");
        });
        await addClassic(user, "Neues Menü");
        await user.keyboard("Dokumente{Enter}");
        drag(own(/^Zwei/), intoMenu());
        const reason = "„F2“ geht nicht in „Dokumente“: In einem Menü können nur einfache Buttons und Menüs stehen.";
        const before = bar();
        // On the board: the menu itself and what stands in it.
        expect(drag(own(/F2$/), chain("Dokumente"), "after", says(reason))).toBe(false);
        expect(drag(own(/F2$/), chain("Zwei"), "after", says(reason))).toBe(false);
        expect(drag(own(/F2$/), screen.getByRole("group", { name: "Weitere Einträge für „Dokumente“" }), "after", says(reason))).toBe(false);
        // In the preview: the middle of the menu, and the open menu.
        expect(drag(inBar("F2"), inBar("Dokumente"), "middle", says(reason))).toBe(false);
        await user.click(inBar("Dokumente"));
        expect(drag(inBar("F2"), inMenu("Dokumente", "Zwei"), "after", says(reason))).toBe(false);
        expect(screen.queryByText(reason)).toBeNull();
        expect(bar()).toEqual(before);
        expect(entries("Dokumente")).toEqual(["Zwei"]);
        // Its upper edge still puts it in front of the menu.
        expect(drag(own(/F2$/), chain("Dokumente"), "before", says("Vor „Dokumente“"))).toBe(true);
    });

    it("says so for a split button of Microsoft, too", async () => {
        const { user } = await openWindow(/^Hauptansicht/);
        await addClassic(user, "Neues Menü");
        await user.keyboard("Dokumente{Enter}");
        const reason = "„Delete“ geht nicht in „Dokumente“: In einem Menü können nur einfache Buttons und Menüs stehen.";
        expect(drag(others(/^Delete ?Menü/), chain("Dokumente"), "after", says(reason))).toBe(false);
        expect(within(chain("Dokumente")).getByText("Keine Einträge darin")).toBeVisible();
    });

    it("drops into the preview, too", async () => {
        const { user } = await openWindow(/^Hauptansicht/);
        expect(drag(await screen.findByRole("button", { name: "Neuer Button" }), inBar("V2"), "before")).toBe(true);
        await user.keyboard("Prüfen{Enter}");
        expect(bar().indexOf("Prüfen")).toBe(bar().indexOf("V2") - 1);
        await user.click(inBar("Export to Excel"));
        const [first, ...rest] = entries("Export to Excel");
        // Modern or not: an entry is of the kind of its menu.
        expect(drag(screen.getByRole("button", { name: "Neuer Button" }), inMenu("Export to Excel", first!), "after")).toBe(true);
        await user.keyboard("Mein Export{Enter}");
        expect(entries("Export to Excel")).toEqual([first, "Mein Export", ...rest]);
        expect(drag(screen.getByRole("button", { name: "Neues Menü" }), inMenu("Export to Excel", first!))).toBe(false);
    });

    it("goes into a menu of the preview without opening it", async () => {
        const { user } = await openWithMenu();
        drag(own(/^Zwei/), intoMenu());
        await user.click(own(/^Drei/));
        expect(drag(inBar("Drei"), inBar("Dokumente"), "middle")).toBe(true);
        expect(drag(others("Deactivate"), inBar("Dokumente"), "middle")).toBe(true);
        expect(entries("Dokumente")).toEqual(["Zwei", "Drei", "Deactivate"]);
    });

    /** Puts elements where a browser would draw them. */
    const draw = (elements: Element[], at: (index: number) => [left: number, top: number, width: number, height: number]) =>
        elements.forEach((element, index) => (element.getBoundingClientRect = () => new DOMRect(...at(index))));
    /** Drops something at a point of an area, beside everything in there. */
    function dropAt(button: HTMLElement, area: Element, clientX: number, clientY: number) {
        const send = (element: Element, type: string) =>
            fireEvent(element, Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY }), { dataTransfer: {} }));
        send(button, "dragstart");
        if (!send(area, "dragover")) send(area, "drop");
        send(button, "dragend");
    }

    it("stays in the line of the preview where the user lets go", async () => {
        const { user } = await openWindow(/^Hauptansicht/);
        const before = bar();
        // Three in a line. The second line begins with the fourth.
        const lines = (index: number): [number, number, number, number] => [(index % 3) * 110, Math.floor(index / 3) * 40, 100, 30];
        const area = screen.getByRole("group", { name: "Leiste" });
        const added = (index: number) => [...before.slice(0, index), "Neuer Button", ...before.slice(index)];
        const button = await screen.findByRole("button", { name: "Neuer Button" });
        for (const [x, y, index] of [
            [330, 10, 3],
            [105, 50, 4],
            [105, 10, 1],
        ] as const) {
            draw([...area.children], lines);
            dropAt(button, area, x, y);
            expect(bar()).toEqual(added(index));
            await user.click(undo());
        }
    });

    it("puts a button behind a menu that is the last one, when the user lets go below all chains", async () => {
        const { user } = await openWindow(/^Subgrid/);
        await addClassic(user, "Neues Menü");
        await user.keyboard("Dokumente{Enter}");
        const area = chain("Dokumente").parentElement!.parentElement!;
        draw([...area.children], (index) => [0, index * 100, 500, 100]);
        const [inList] = screen.getAllByRole("button", { name: "Neuer Button" });
        dropAt(inList!, area, 50, 900);
        await user.keyboard("Vertrag{Enter}");
        expect(board()).toEqual(["Dokumente", "Vertrag"]);
        expect(within(chain("Dokumente")).getByText("Ersten Eintrag anlegen")).toBeVisible();
    });

    it("knows the menu of an entry also while the user looks at that entry only", async () => {
        const { user } = await openWindow(/^Formular/);
        await user.click(own(/^Modern K1/));
        await user.click(screen.getByRole("button", { name: "Nur ausgewählten Button" }));
        const reason = "„Zwei“ geht nicht in „Modern D1“: Das ist ein klassischer Button, und dieses Menü ist als modernes veröffentlicht.";
        expect(drag(own(/^Zwei/), chain("Modern K1"), "after", says(reason))).toBe(false);
        expect(drag(screen.getByRole("button", { name: "Neues Menü" }), chain("Modern K1"), "after", says("Hinter „Modern D1“"))).toBe(true);
        await user.keyboard("Mehr{Enter}");
        await user.click(screen.getByRole("button", { name: "Nur ausgewählten Button" }));
        expect(board().slice(board().indexOf("Modern D1"))).toEqual(expect.arrayContaining(["Modern D1", "Modern K1", "Modern K2", "Mehr"]));
        expect(board()[board().indexOf("Modern K2") + 1]).toBe("Mehr");
    });

    it("puts no new menu into the menu around an empty one", async () => {
        const { user } = await openWithMenu();
        await addClassic(user, "Neues Menü");
        await user.keyboard("Innen{Enter}");
        expect(drag(own(/^Innen/), chain("Dokumente"))).toBe(true);
        await user.click(screen.getByRole("switch", { name: /^Verborgene zeigen/ }));
        await user.click(own(/^Innen/));
        const before = board();
        const [newMenu] = screen.getAllByRole("button", { name: "Neues Menü" });
        expect(drag(newMenu!, screen.getByRole("group", { name: "Menü „Innen“" }))).toBe(false);
        expect(board()).toEqual(before);
    });

    it("goes into an open menu of the preview that has no entries yet", async () => {
        const { user } = await openWithMenu();
        await user.click(screen.getByRole("switch", { name: /^Verborgene zeigen/ }));
        expect(drag(own(/^Zwei/), screen.getByRole("group", { name: "Menü „Dokumente“" }))).toBe(true);
        expect(entries("Dokumente")).toEqual(["Zwei"]);
    });

    it("takes no button into a menu nobody sees, and says why", async () => {
        const { user } = await openWindow(/^Hauptansicht/);
        await user.click(inBar("Export to Excel"));
        const [first] = entries("Export to Excel");
        expect(drag(inBar("V2"), inMenu("Export to Excel", first!), "before")).toBe(true);
        await user.click(others(/^Export to Excel\s*Menü/));
        await user.click(details().getByRole("button", { name: "Für alle ausblenden" }));
        await user.click(screen.getByRole("switch", { name: /^Verborgene zeigen/ }));
        const reason = says("„V3“ geht nicht in „Export to Excel“: Dieses Menü sieht in der App niemand.");
        expect(drag(own(/^V3/), chain("V2"), "before", reason)).toBe(false);
        expect(drag(own(/^V3/), screen.getByRole("group", { name: "Ins Menü aufnehmen" }), "after", reason)).toBe(false);
        const hiddenMenu = group("Leiste").getByRole("button", { name: "Export to Excel", expanded: true });
        expect(drag(own(/^V3/), hiddenMenu, "middle", reason)).toBe(false);
        expect(drag(own(/^V3/), inMenu("Export to Excel", "V2"), "before", reason)).toBe(false);
        expect(bar()).toContain("V3");
        // One that is in there already still changes its place.
        expect(drag(inMenu("Export to Excel", "V2"), inMenu("Export to Excel", first!), "after")).toBe(true);
        expect(entries("Export to Excel").slice(0, 2)).toEqual([first, "V2"]);
        // The user may add an entry all the same, as by a click.
        const newButton = screen.getByRole("button", { name: "Neuer Button" });
        expect(drag(newButton, chain("V2"), "before", says("Vor „V2“"))).toBe(true);
    });

    it("knows the menus before it knows what else needs their commands", async () => {
        const { user, hold, openAgain } = await openWithMenu();
        expect(drag(own(/^Zwei/), chain("Dokumente"))).toBe(true);
        const release = hold("ribbontabtocommandmaps");
        await openAgain();
        await screen.findByRole("group", { name: "Leiste" });
        expect(screen.queryByRole("group", { name: "Ins Menü aufnehmen" })).toBeNull();
        expect(drag(own(/^Drei/), chain("Dokumente"), "after", says("Ins Menü „Dokumente“"))).toBe(true);
        await user.click(inBar("Dokumente"));
        expect(entries("Dokumente")).toEqual(["Zwei", "Drei"]);
        const reason = "„Eins & <Zwei>“ geht nicht in „Modern D1“: Das ist ein klassischer Button, und dieses Menü ist als modernes veröffentlicht.";
        expect(drag(own(/^Eins/), chain("Modern K1"), "after", says(reason))).toBe(false);
        release();
    });

    it("takes no button into a menu nobody sees before it knows that either", async () => {
        const { user, hold, openAgain } = await openWindow(/^Hauptansicht/);
        await user.click(inBar("Export to Excel"));
        const [first] = entries("Export to Excel");
        drag(inBar("V2"), inMenu("Export to Excel", first!), "before");
        await user.click(others(/^Export to Excel\s*Menü/));
        await user.click(details().getByRole("button", { name: "Für alle ausblenden" }));
        const release = hold("ribbontabtocommandmaps");
        await openAgain();
        await screen.findByRole("group", { name: "Leiste" });
        const reason = says("„V3“ geht nicht in „Export to Excel“: Dieses Menü sieht in der App niemand.");
        expect(drag(own(/^V3/), chain("V2"), "before", reason)).toBe(false);
        release();
    });

    it("adds new ones by a click only while the bar is missing, because nobody knows the places", async () => {
        const { hold, openAgain } = await openWindow(/^Formular/);
        const release = hold("GetClientMetadata");
        await openAgain();
        const newButton = () => screen.findByRole("button", { name: "Neuer Button" });
        expect(await newButton()).toBeEnabled();
        expect(await newButton()).not.toHaveAttribute("draggable", "true");
        release();
        await screen.findByRole("group", { name: "Leiste" });
        expect(await newButton()).toHaveAttribute("draggable", "true");
    });

    it("brings the first button into an empty bar", async () => {
        await openWindow(/^Subgrid/);
        const empty = () => screen.getByRole("region", { name: "An diesem Ort gibt es noch keine eigenen Buttons." });
        expect(drag(others(/^Refresh/), empty(), "after", says("Loslassen, um „Refresh“ hier zu öffnen"))).toBe(true);
        expect(board()).toEqual(["Refresh"]);
        expect(publishing()).toBeDisabled();
        // The tool can neither open nor move this one.
        expect(others(/^Chart Pane/)).not.toHaveAttribute("draggable", "true");
    });
});
