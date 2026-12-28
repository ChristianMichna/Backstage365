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
    expect(await screen.findByRole("heading", { level: 1, name: /^Veröffentlicht, nach/ })).toBeVisible();
    await click(user, screen, "Weiterarbeiten");
}

/** Gives an app its own version of a command, as if it had been published. */
const giveVersion = (world: FakeWorld, key: string, app: number, more: Record<string, unknown> = {}) => {
    const { appactions, appmodules } = world.tables;
    const idFor = (name: string) => `cmdkit_mod.${name}!${app}!cmdkit_lab!0`;
    const original = appactions!.find(({ uniquename }) => uniquename === `cmdkit_mod.${key}!cmdkit_lab!0`)!;
    const parent = (original.ParentAppActionId as { uniquename: string } | null)?.uniquename.match(/\.(\w+)!/)?.[1];
    const own = { uniquename: idFor(key), appactionid: crypto.randomUUID(), AppModuleId: appmodules![app] };
    appactions!.push({ ...original, ...own, ParentAppActionId: parent === undefined ? null : { uniquename: idFor(parent) }, ...more });
};
/** Asks for the command designer from the conditions of the selected button. */
const openDesigner = async (user: User, label: string) => {
    await click(user, within(screen.getByRole("article", { name: label })), "Bedingung hinzufügen");
    await click(user, details(), "Befehlsdesigner öffnen");
};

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
        // Nobody would see what a drag does in the bar of another app.
        expect(section("Nur in einer App").getByRole("button", { name: /^Modern M2/ })).not.toHaveAttribute("draggable", "true");
        await click(user, section("Nur in einer App"), /^Modern M2/);
        expect(screen.getByRole("button", { name: `App: ${SALES}` })).toBeVisible();
        expect(details().getByRole("heading", { name: "Modern M2 scli837" })).toBeVisible();
    });

    it("finds an entry in the menu of somebody else that only one app has", async () => {
        const { user, world, opened } = await openWindow(/^Formular/, (world) => {
            inBothApps(world);
            rowIn(world, "Modern D1").AppModuleId = world.tables.appmodules![0];
            for (const label of ["Modern D1", "Modern G1", "Modern K2"]) rowIn(world, label).ismanaged = true;
        });
        expect(board()).not.toContain("Modern K1");
        expect(section("Nur in einer App").getByRole("button", { name: /^Modern K1/ })).toHaveTextContent(LAB_APP);
        expect(await offers(user)).toContain(`${LAB_APP}1 Button nur hier`);
        await goTo(user, SALES);
        expect(own().queryByRole("button", { name: /^Modern K1/ })).toBeNull();
        await goTo(user, "Jede App");
        await click(user, section("Nur in einer App"), /^Modern K1/);
        expect(screen.getByRole("button", { name: `App: ${LAB_APP}` })).toBeVisible();
        expect(details().getByText(`Ein moderner Button. Nur die App „${LAB_APP}“ zeigt ihn.`)).toBeVisible();
        expect(own().getByRole("button", { name: /^Modern K1/ })).toHaveTextContent("nur in dieser App");
        await openDesigner(user, "Modern K1");
        await expect.poll(() => opened).toEqual([expect.stringContaining(String(world.tables.appmodules![0]!.appmoduleid))]);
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

    it("leaves the focus where the user has gone while the apps were loading", async () => {
        let release = () => {};
        const { user } = await openWindow(/^Formular/, (world, hold) => {
            inBothApps(world);
            rowIn(world, "Modern M2 scli837").AppModuleId = world.tables.appmodules![1];
            release = hold("appmodules");
        });
        await click(user, screen, /^App: /);
        const menu = within(screen.getByRole("group", { name: "App" }));
        expect(menu.getByRole("button", { name: /^Jede App/ })).toHaveFocus();
        await user.tab();
        const focused = document.activeElement;
        release();
        expect(await menu.findByRole("button", { name: new RegExp(`^${LAB_APP}`) })).toBeVisible();
        expect(document.activeElement).toBe(focused);
        expect(focused).toHaveTextContent(new RegExp(`^(${SALES}|${SETTINGS})`));
    });

    it("is not there for the bar that is the same in every app", async () => {
        const { user } = await openWindow(/^Formular/);
        await click(user, screen, /Tabelle wechseln|^Command Lab/);
        await click(user, screen, /^Globale Befehlsleiste/);
        expect(await screen.findByRole("group", { name: "Leiste" })).toBeVisible();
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

    it("names the app of every change before the publish", async () => {
        const { user } = await openWindow(/^Formular/, (world) => {
            inBothApps(world);
            giveVersion(world, "M1", 1);
        });
        await click(user, own(), /^Modern M1/);
        await type(user, "Beschriftung", "Alle{Enter}");
        await goTo(user, SALES);
        await click(user, own(), /^Modern M1/);
        await type(user, "Beschriftung", "Alle{Enter}");
        await click(user, screen, /^Prüfen und veröffentlichen/);
        expect(await screen.findByRole("button", { name: "Zurücknehmen: Alle" })).toBeVisible();
        expect(screen.getByRole("button", { name: `Zurücknehmen: Alle (${SALES})` })).toBeVisible();
    });

    it("does not read as deleted when the version of an app goes", async () => {
        const { user } = await openWindow(/^Formular/, (world) => {
            inBothApps(world);
            for (const key of ["M1", "D1", "G1", "K1"]) giveVersion(world, key, 1);
        });
        await goTo(user, SALES);
        await click(user, own(), /^Modern M1/);
        await click(user, details(), "Wieder den Button der Tabelle nehmen");
        await click(user, own(), /^Modern D1/);
        await click(user, details(), "Wieder das Menü der Tabelle nehmen");
        await click(user, screen, /^Prüfen und veröffentlichen/);
        expect(await screen.findByRole("button", { name: `Zurücknehmen: ${M1} (${SALES})` })).toBeVisible();
        expect(screen.getByText("Wieder der Button der Tabelle")).toBeVisible();
        expect(screen.getByText("Wieder das Menü der Tabelle")).toBeVisible();
        expect(screen.queryByText(/Gelöscht/)).toBeNull();
    });

    it("tells what single apps have in a menu before it is deleted for all", async () => {
        const { user } = await openWindow(/^Formular/, (world) => {
            inBothApps(world);
            giveVersion(world, "K1", 1, { ParentAppActionId: { uniquename: "cmdkit_mod.G1!cmdkit_lab!0" } });
        });
        await click(user, own(), /^Modern D1/);
        expect(details().getByText(`Wer dieses Menü löscht, löscht auch „Modern K1 (${SALES})“.`)).toBeVisible();
        await click(user, details(), "Menü mit Einträgen löschen");
        await click(user, screen, /^Prüfen und veröffentlichen/);
        expect(await screen.findByText(`Modern K1 (${SALES}): Gelöscht`)).toBeVisible();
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
        const { user, opened } = await openWindow(/^Formular/, (world) => giveVersion(world, "M1", 0));
        await click(user, own(), /^Modern M1/);
        await openDesigner(user, M1);
        expect(await details().findByText(/^Jede App hat ihre eigene Version dieses Buttons/)).toBeVisible();
        expect(opened).toEqual([]);
    });

    it("still shows in an app whose own version is disabled", async () => {
        const { user, world, opened } = await openWindow(/^Formular/, (world) => giveVersion(world, "M1", 0, { isdisabled: true }));
        await click(user, own(), /^Modern M1/);
        expect(details().getByText("In jeder App mit dieser Tabelle zu sehen.")).toBeVisible();
        expect(details().getByRole("button", { name: new RegExp(`^${LAB_APP}`) })).toHaveTextContent("Wie in jeder App");
        await goTo(user, LAB_APP);
        await user.click(
            own()
                .getAllByRole("button", { name: /^Modern M1/ })
                .at(-1)!,
        );
        expect(details().getByText(new RegExp(`Solange sie ausgeschaltet ist, zeigt ${LAB_APP} den Button der Tabelle`))).toBeVisible();
        await goTo(user, "Jede App");
        await click(user, own(), /^Modern M1/);
        await openDesigner(user, M1);
        await expect.poll(() => opened).toEqual([expect.stringContaining(String(world.tables.appmodules![0]!.appmoduleid))]);
    });

    it("in a menu does not show in an app that has its own version of the menu", async () => {
        const { user, world, opened } = await openWindow(/^Formular/, (world) => {
            inBothApps(world);
            for (const key of ["D1", "G1", "K1"]) giveVersion(world, key, 1);
        });
        const inSales = () => details().getByRole("button", { name: new RegExp(`^${SALES}`) });
        await click(user, own(), /^Modern K2/);
        expect(inSales()).toHaveTextContent("Eigene Version des Menüs, ohne diesen Eintrag");
        await click(user, own(), /^Modern K1/);
        expect(details().getByText("In jeder App zu sehen, die keine eigene Version hat.")).toBeVisible();
        expect(inSales()).toHaveTextContent(/Eigene Version, ruft \w+ auf/);
        await openDesigner(user, "Modern K1");
        // Without a question, because only one app is left.
        await expect.poll(() => opened).toEqual([expect.stringContaining(String(world.tables.appmodules![0]!.appmoduleid))]);
    });

    it("in a menu does not show in an app that has only disabled its version of the menu", async () => {
        const { user } = await openWindow(/^Formular/, (world) => {
            inBothApps(world);
            giveVersion(world, "D1", 1, { isdisabled: true });
            for (const key of ["G1", "K1"]) giveVersion(world, key, 1);
        });
        await click(user, own(), /^Modern K1/);
        expect(details().getByRole("button", { name: new RegExp(`^${SALES}`) })).not.toHaveTextContent("Wie in jeder App");
    });

    it("cannot be opened in an app that has its own version until that is gone there, too", async () => {
        const { user, opened } = await openWindow(/^Formular/, (world) => {
            inBothApps(world);
            giveVersion(world, "M1", 1);
        });
        await click(user, screen, "Einstellungen");
        await user.click(screen.getByRole("switch", { name: "Probelauf" }));
        await click(user, screen, "Fertig");
        await goTo(user, SALES);
        await click(user, own(), /^Modern M1/);
        await click(user, details(), "Wieder den Button der Tabelle nehmen");
        expect(screen.getByText(`„${M1}“ kommt in deinem Entwurf wieder von der Tabelle.`)).toBeVisible();
        await click(user, screen, "Ausprobieren");
        await click(user, screen, "In der echten App ausprobieren");
        expect(await screen.findByText(`„${SALES}“ zeigt diesen Button gerade nicht. Wähle oben eine andere App.`)).toBeVisible();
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
