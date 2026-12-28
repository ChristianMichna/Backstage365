/** The choice of an app in the header, and a button of the table that one app has its own version of. */
import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { demoWorld, inBothApps, type FakeWorld } from "../../src/adapters/fake/fakeDataverseClient";
import { bar, board, details, field, openWindow, type, undo } from "../support/openWindow";

type User = Awaited<ReturnType<typeof openWindow>>["user"];
type Scope = Pick<typeof screen, "findByRole">;
const [LAB_APP, SALES, SETTINGS] = demoWorld().tables.appmodules!.map(({ name }) => String(name)) as [string, string, string];

const section = (name: string) => within(screen.getByRole("region", { name }));
const own = () => section("Eigene Buttons");
const click = async (user: User, scope: Scope, name: string | RegExp) => user.click(await scope.findByRole("button", { name }));
const rowIn = ({ tables }: FakeWorld, label: string) => tables.appactions!.find(({ buttonlabeltext }) => buttonlabeltext === label)!;
const goTo = async (user: User, app: string) => {
    await click(user, screen, /^App: /);
    await click(user, within(screen.getByRole("group", { name: "App" })), new RegExp(`^${app}`));
};
/** What the menu says about each app. */
const offers = async (user: User) => {
    await click(user, screen, /^App: /);
    const menu = within(screen.getByRole("group", { name: "App" }));
    await menu.findByRole("button", { name: new RegExp(`^${LAB_APP}`) });
    const texts = menu.getAllByRole("button").map(({ textContent }) => textContent);
    await user.keyboard("{Escape}");
    return texts;
};
async function publishes(user: User) {
    await click(user, screen, /^Prüfen und veröffentlichen/);
    await click(user, screen, "In Contoso veröffentlichen");
    expect(await screen.findByRole("heading", { level: 1, name: /^Angekommen/ })).toBeVisible();
    await click(user, screen, "Weiterarbeiten");
}

describe("the choice of an app", () => {
    it("shows what an app has of its own, in the list, the bar and the menu", async () => {
        const { user } = await openWindow(/^Formular/, (world) => {
            inBothApps(world);
            rowIn(world, "Modern M2 scli837").AppModuleId = world.tables.appmodules![1];
        });
        expect(board()).not.toContain("Modern M2 scli837");
        expect(bar()).not.toContain("Modern M2 scli837");
        expect(section("Nur in einer App").getByRole("button")).toHaveTextContent(`Modern M2 scli837${SALES}`);
        expect(await offers(user)).toEqual([
            "Jede AppWas die Tabelle allen Apps gibt",
            `${LAB_APP}Nichts Eigenes`,
            `${SALES}1 Button nur hier`,
            `${SETTINGS}1 Button nur hier`,
        ]);

        await goTo(user, SALES);
        expect(screen.getByRole("heading", { name: `Eigene Buttons in ${SALES}` })).toBeVisible();
        expect(screen.getByRole("heading", { name: `Vorschau in ${SALES}` })).toBeVisible();
        expect(own().getByRole("button", { name: /^Modern M2 scli837/ })).toHaveTextContent("nur in dieser App");
        expect(own().getByRole("button", { name: /^Modern M1/ })).toHaveTextContent("von der Tabelle");
        expect(bar()).toContain("Modern M2 scli837");
        await goTo(user, LAB_APP);
        expect(board()).not.toContain("Modern M2 scli837");
    });

    it("comes with a click on a button that only one app has", async () => {
        const { user } = await openWindow(/^Formular/, (world) => {
            inBothApps(world);
            rowIn(world, "Modern M2 scli837").AppModuleId = world.tables.appmodules![1];
        });
        await click(user, section("Nur in einer App"), /^Modern M2/);
        expect(screen.getByRole("button", { name: `App: ${SALES}` })).toBeVisible();
        expect(details().getByRole("heading", { name: "Modern M2 scli837" })).toBeVisible();
    });

    it("is what a new button is for", async () => {
        const { user, world } = await openWindow(/^Formular/, inBothApps);
        await goTo(user, SALES);
        await click(user, own(), "Neuer Button");
        await user.keyboard("Freigeben{Enter}");
        expect(own().getByRole("button", { name: /^Freigeben/ })).toHaveTextContent("neu, nur in dieser App");
        await click(user, details(), "Jeder App");
        expect(screen.getByRole("button", { name: "App: Jede App" })).toBeVisible();
        await click(user, details(), `Nur ${SALES}`);
        expect(screen.getByRole("button", { name: `App: ${SALES}` })).toBeVisible();
        await publishes(user);
        expect(rowIn(world, "Freigeben").AppModuleId).toMatchObject({ name: SALES });
    });

    it("is not there for the bar that is the same in every app", async () => {
        const { user } = await openWindow(/^Formular/);
        expect(screen.getByRole("button", { name: /^App: / })).toBeVisible();
        await click(user, screen, /^Verlauf/);
        expect(screen.queryByRole("button", { name: /^App: / })).toBeNull();
    });
});

describe("a button of the table", () => {
    const M1 = "Modern M1 drei";

    it("does not change by accident while the user works on one app", async () => {
        const { user } = await openWindow(/^Formular/, inBothApps);
        await goTo(user, SALES);
        await click(user, own(), /^Modern M1/);
        expect(details().getByText(`Dieser Button gehört zur Tabelle. ${SALES} zeigt denselben wie jede andere App.`)).toBeVisible();
        expect(details().queryByRole("textbox")).toBeNull();
        expect(screen.getByRole("button", { name: "Button löschen" })).toHaveAttribute("aria-disabled", "true");
        expect(within(screen.getByRole("article", { name: M1 })).queryByRole("button", { name: /Bedingung hinzufügen/ })).toBeNull();
        await click(user, details(), "Für jede App ändern");
        expect(document.activeElement).not.toBe(document.body);
        expect(screen.getByRole("button", { name: "App: Jede App" })).toBeVisible();
        expect(field("Beschriftung")).toHaveValue(M1);
    });

    it("gets a version for one app, which changes there and nowhere else, and goes again", async () => {
        const { user, world } = await openWindow(/^Formular/, inBothApps);
        await goTo(user, SALES);
        await click(user, own(), /^Modern M1/);
        await click(user, details(), `Nur für ${SALES} ändern`);
        expect(document.activeElement).not.toBe(document.body);
        expect(details().getByText(new RegExp(`^Nur ${SALES} benutzt diese Version`))).toBeVisible();
        await type(user, "Beschriftung", "Nur hier{Enter}");
        expect(own().getByRole("button", { name: /^Nur hier/ })).toHaveTextContent("neu, eigene Version");
        expect(bar()).not.toContain(M1);
        await publishes(user);
        expect(rowIn(world, "Nur hier").AppModuleId).toMatchObject({ name: SALES });
        expect(rowIn(world, "Nur hier").name).toBe(rowIn(world, M1).name);

        await goTo(user, "Jede App");
        await click(user, own(), /^Modern M1/);
        expect(own().getByRole("button", { name: /^Modern M1/ })).toHaveTextContent(`eigene Version in ${SALES}`);
        const versions = within(details().getByRole("group", { name: "Versionen dieses Buttons" }));
        expect(versions.getAllByRole("button").map(({ textContent }) => textContent)).toEqual([
            `${LAB_APP}Wie in jeder App`,
            expect.stringMatching(new RegExp(`^${SALES}Eigene Version`)),
            `${SETTINGS}Wie in jeder App`,
        ]);
        expect(await offers(user)).toContain(`${SALES}1 eigene Version`);

        await click(user, versions, new RegExp(`^${SALES}`));
        expect(details().getByRole("heading", { name: "Nur hier" })).toBeVisible();
        await click(user, details(), "Wieder den Button der Tabelle nehmen");
        expect(details().getByRole("heading", { name: M1 })).toBeVisible();
        expect(board()).not.toContain("Nur hier");
        await user.click(undo());
        expect(board()).toContain("Nur hier");
    });

    it("may be a menu, whose entries come with it", async () => {
        const { user } = await openWindow(/^Formular/, inBothApps);
        await goTo(user, SALES);
        await click(user, own(), /^Modern D1/);
        expect(details().getByText(/^Dieses Menü gehört zur Tabelle/)).toBeVisible();
        await click(user, details(), `Nur für ${SALES} ändern`);
        expect(own().getByRole("button", { name: /^Modern D1/ })).toHaveTextContent("Menü, neu, eigene Version");
        expect(own().getByRole("button", { name: /^Modern K1/ })).not.toHaveTextContent("nur in dieser App");
        await click(user, details(), "Wieder das Menü der Tabelle nehmen");
        expect(own().getByRole("button", { name: /^Modern D1/ })).toHaveTextContent("Menü, von der Tabelle");
    });

    it("tells which entries go with the version of a menu", async () => {
        const { user } = await openWindow(/^Formular/, inBothApps);
        await goTo(user, SALES);
        await click(user, own(), /^Modern D1/);
        await click(user, details(), `Nur für ${SALES} ändern`);
        expect(details().getByText(/löscht diese Version mit allen Einträgen\.$/)).toBeVisible();
        await click(user, details(), "Neuer Eintrag");
        await user.keyboard("Vertrag{Enter}");
        await click(user, own(), /^Modern D1/);
        expect(details().getByText(new RegExp(`mit allen Einträgen, auch „Vertrag“ \\(nur in ${SALES}\\)\\.$`))).toBeVisible();
    });

    it("cannot be opened in an app when every one has its own version", async () => {
        const { user, opened } = await openWindow(/^Formular/, (world) => {
            const version = { uniquename: "cmdkit_mod.M1!lab!cmdkit_lab!0", appactionid: crypto.randomUUID(), AppModuleId: world.tables.appmodules![0] };
            world.tables.appactions!.push({ ...rowIn(world, M1), ...version });
        });
        await click(user, own(), /^Modern M1/);
        await click(user, within(screen.getByRole("article", { name: M1 })), "Bedingung hinzufügen");
        await click(user, details(), "Befehlsdesigner öffnen");
        expect(await details().findByText(/^Jede App hat ihre eigene Version dieses Buttons/)).toBeVisible();
        expect(opened).toEqual([]);
    });

    it("lets the user go on with the condition they were looking at", async () => {
        const { user } = await openWindow(/^Formular/, inBothApps);
        await goTo(user, SALES);
        await click(user, own(), /^Modern C1/);
        const [, condition] = within(screen.getByRole("article", { name: /^Modern C1/ })).getAllByRole("button");
        await user.click(condition!);
        const title = details().getByRole("heading").textContent;
        await click(user, details(), `Nur für ${SALES} ändern`);
        expect(details().getByRole("heading", { name: title })).toBeVisible();
        expect(details().getByRole("button", { name: "Bedingung entfernen" })).toBeVisible();
    });

    it("has no version left where a hidden one takes its place", async () => {
        const { user } = await openWindow(/^Formular/, (world) => {
            inBothApps(world);
            const original = rowIn(world, M1);
            const version = { uniquename: `cmdkit_mod.M1!sales!cmdkit_lab!0`, appactionid: crypto.randomUUID(), AppModuleId: world.tables.appmodules![1] };
            world.tables.appactions!.push({ ...original, ...version, buttonlabeltext: "Hier aus", hidden: true });
        });
        expect(bar()).toContain(M1);
        await goTo(user, SALES);
        expect(bar()).not.toContain(M1);
        expect(bar()).not.toContain("Hier aus");
        expect(own().getByRole("button", { name: /^Hier aus/ })).toHaveTextContent("ausgeschaltet, eigene Version");
    });
});
