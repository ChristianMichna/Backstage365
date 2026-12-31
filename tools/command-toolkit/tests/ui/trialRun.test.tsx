import { screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { demoWorld, type FakeWorld } from "../../src/adapters/fake/fakeDataverseClient";
import { inGermanEnvironment } from "../support/drafts";
import { details, openWindow, type } from "../support/openWindow";

const APP = String(demoWorld().tables.appmodules![0]!.appmoduleid);
const withPage = (version: string) => (world: FakeWorld) =>
    world.tables.solutions!.push({ solutionid: "page", uniquename: "cmdkit_open", version, ismanaged: true, isvisible: true });

/** The window with the trial run switched on. */
async function openWithTrial({ change, stage = "Dev", place = /^Formular/ }: { change?: (world: FakeWorld) => void; stage?: string; place?: RegExp } = {}) {
    const window = await openWindow(place, change, () => Promise.resolve({ name: "Contoso", url: "https://contoso.example", stage }));
    const press = async (name: string | RegExp) => window.user.click(await screen.findByRole("button", { name }));
    await press("Einstellungen");
    await window.user.click(screen.getByRole("switch", { name: "Probelauf" }));
    await press("Fertig");
    const tryIt = async () => {
        await press("Ausprobieren");
        await press(START);
    };
    return { ...window, press, tryIt };
}
const START = "In der echten App ausprobieren";
const trial = details;
/** What the window hands to the page, as the page reads it. */
const handedOver = (address = "") => {
    const { origin, pathname, searchParams } = new URL(address);
    return { page: origin + pathname, ...Object.fromEntries(new URLSearchParams(searchParams.get("data") ?? "")) };
};

describe("the trial run", () => {
    it("is only there when the user has switched it on", async () => {
        await openWindow(/^Formular/);
        expect(screen.queryByRole("button", { name: "Ausprobieren" })).toBeNull();
    });

    it("opens the app on the picked record, with the button and the functions behind it", async () => {
        const { user, press, tryIt, opened } = await openWithTrial({ change: withPage("99.0.0.0") });
        await press("Echter Datensatz");
        await user.click(await screen.findByRole("button", { name: "Vorschau 1" }));
        await tryIt();
        await vi.waitFor(() => expect(opened).toHaveLength(1));
        expect(handedOver(opened[0])).toEqual({
            page: "https://contoso.example/WebResources/cmdkit_/open.html",
            app: APP,
            table: "cmdkit_lab",
            record: expect.stringMatching(/^[\da-f-]{36}$/) as string,
            button: "cmdkit.lab.R1.Button",
            label: "Eins & <Zwei>",
            place: "form",
            rules: "cmdkit.canRun",
            actions: "cmdkit.hello",
            language: "de",
        });
    });

    it("names a modern button the way the app does, by the name of its row", async () => {
        const { user, tryIt, opened } = await openWithTrial({ change: withPage("99.0.0.0") });
        await user.click(screen.getAllByRole("button", { name: /^Modern C2/ })[0]!);
        await tryIt();
        await vi.waitFor(() => expect(opened).toHaveLength(1));
        expect(handedOver(opened[0])).toMatchObject({ button: "cmdkit.mod.C2", label: "Modern C2", actions: "cmdkit.hello" });
    });

    it("offers only the app that shows a modern button, or says that the table is not in it", async () => {
        const [lab, sales] = demoWorld().tables.appmodules!;
        const rowIn = ({ tables }: FakeWorld, key: string) => tables.appactions!.find(({ name }) => name === `cmdkit.mod.${key}`)!;
        const { user, tryIt, press, opened } = await openWithTrial({
            change: (world) => {
                withPage("99.0.0.0")(world);
                world.tables.appmodulecomponents!.push({ ...world.tables.appmodulecomponents![0], _appmoduleidunique_value: sales!.appmoduleidunique });
                rowIn(world, "M2").AppModuleId = lab;
                rowIn(world, "M1").AppModuleId = world.tables.appmodules![2];
            },
        });
        const pick = (name: RegExp) => user.click(within(screen.getByRole("region", { name: "Nur in einer App" })).getByRole("button", { name }));
        await pick(/^Modern M2/);
        await tryIt();
        await vi.waitFor(() => expect(opened).toHaveLength(1));
        expect(handedOver(opened[0])).toMatchObject({ app: APP });
        await user.click(screen.getByRole("button", { name: /^App: / }));
        await user.click(within(screen.getByRole("group", { name: "App" })).getByRole("button", { name: /^Jede App/ }));
        await pick(/^Modern M1/);
        await press("Ausprobieren");
        await press(START);
        expect(await screen.findByText(/^Nur die App „Power Platform Environment Settings“ zeigt diesen Button/)).toBeVisible();
        expect(opened).toHaveLength(1);
    });

    it("says nothing of a call that only loads a script", async () => {
        const loadFirst = (world: FakeWorld) => {
            withPage("99.0.0.0")(world);
            const command = world.tables.ribboncommands!.find(({ command }) => command === "cmdkit.lab.R1.Command")!;
            command.commanddefinition = String(command.commanddefinition).replace(
                "<Actions>",
                '<Actions><JavaScriptFunction FunctionName="isNaN" Library="$webresource:cmdkit_/lab.js" />',
            );
        };
        const { tryIt, opened } = await openWithTrial({ change: loadFirst });
        await tryIt();
        await vi.waitFor(() => expect(opened).toHaveLength(1));
        expect(handedOver(opened[0])).toMatchObject({ actions: "cmdkit.hello" });
    });

    it.each([
        ["no page", undefined],
        ["the page of an older version", withPage("1.0.0.0")],
    ])("asks before it brings the page into an environment with %s", async (_, change) => {
        const { press, tryIt, opened, fake } = await openWithTrial({ change });
        const execute = vi.spyOn(fake.actions, "execute");
        await tryIt();
        expect(await trial().findByRole("heading", { name: "Eine Hilfsseite in Contoso anlegen?" })).toBeVisible();
        expect(execute).not.toHaveBeenCalled();
        await press("In Contoso anlegen und starten");
        await vi.waitFor(() => expect(opened).toHaveLength(1));
        expect(handedOver(opened[0])).toMatchObject({ button: "cmdkit.lab.R1.Button" });
    });

    it("says why the page could not be set up, and tries again", async () => {
        const { press, tryIt, opened, fake } = await openWithTrial();
        vi.spyOn(fake.actions, "execute").mockRejectedValueOnce(new Error("No privilege."));
        await tryIt();
        await press("In Contoso anlegen und starten");
        expect(await trial().findByText("No privilege.")).toBeVisible();
        expect(opened).toEqual([]);
        await press("In Contoso anlegen und starten");
        await vi.waitFor(() => expect(opened).toHaveLength(1));
    });

    it.each([
        ["another environment", { name: "Fabrikam", url: "https://fabrikam.example", stage: "Dev" }, /nicht mehr mit der Umgebung verbunden/],
        ["another stage", { name: "Contoso", url: "https://contoso.example", stage: "Production" }, /nur in einer Entwicklungsumgebung/],
    ])("does not bring the page in when the connection has got %s meanwhile", async (_, environment, says) => {
        const { press, tryIt, opened, fake, host } = await openWithTrial();
        const execute = vi.spyOn(fake.actions, "execute");
        await tryIt();
        await trial().findByRole("heading", { name: "Eine Hilfsseite in Contoso anlegen?" });
        vi.spyOn(host, "loadEnvironment").mockResolvedValue(environment);
        await press("In Contoso anlegen und starten");
        expect(await trial().findByText(says)).toBeVisible();
        expect(execute).not.toHaveBeenCalled();
        expect(opened).toEqual([]);
    });

    it("opens nothing any more when the user has gone on while the page was set up", async () => {
        const { press, tryIt, opened, fake } = await openWithTrial();
        const execute = fake.actions.execute.bind(fake.actions);
        let done: Promise<unknown> | undefined;
        let release = () => {};
        const held = new Promise<void>((resolve) => (release = resolve));
        vi.spyOn(fake.actions, "execute").mockImplementation((name, parameters) => (done = held.then(() => execute(name, parameters))));
        await tryIt();
        await press("In Contoso anlegen und starten");
        await press("Fertig");
        release();
        await done;
        await screen.findByRole("button", { name: "Ausprobieren" });
        expect(opened).toEqual([]);
    });

    it("asks anew when the user has removed the page meanwhile", async () => {
        const { press, tryIt, opened } = await openWithTrial({ change: withPage("99.0.0.0") });
        await press("Einstellungen");
        await press("Hilfsseite entfernen");
        await vi.waitFor(() => expect(screen.queryByRole("button", { name: "Hilfsseite entfernen" })).toBeNull());
        await press("Fertig");
        await tryIt();
        expect(await trial().findByRole("heading", { name: "Eine Hilfsseite in Contoso anlegen?" })).toBeVisible();
        expect(opened).toEqual([]);
    });

    it("does not start outside of a development environment", async () => {
        const { press } = await openWithTrial({ stage: "Production", change: withPage("99.0.0.0") });
        await press("Ausprobieren");
        expect(trial().getByText(/Das geht nur in einer Entwicklungsumgebung/)).toBeVisible();
        expect(screen.queryByRole("button", { name: START })).toBeNull();
    });

    it("says that it tries what is published, not the draft", async () => {
        const { user, press, opened } = await openWithTrial({ change: withPage("99.0.0.0") });
        await press("Ausprobieren");
        expect(trial().queryByText(/ohne die Änderungen in deinem Entwurf/)).toBeNull();
        await press("Fertig");
        await type(user, "Beschriftung", "Uno{Enter}");
        await press("Ausprobieren");
        expect(trial().getByText(/ohne die Änderungen in deinem Entwurf/)).toBeVisible();
        await press(START);
        await vi.waitFor(() => expect(opened).toHaveLength(1));
        expect(handedOver(opened[0])).toMatchObject({ label: "Eins & <Zwei>" });
    });

    it("names the button the way the app shows it to the user, also where the tool names it in another language", async () => {
        const change = (world: FakeWorld) => {
            withPage("99.0.0.0")(world);
            inGermanEnvironment(world);
        };
        const { press, opened } = await openWithTrial({ change });
        await press("Ausprobieren");
        await press(START);
        await vi.waitFor(() => expect(opened).toHaveLength(1));
        expect(handedOver(opened[0])).toMatchObject({ label: "Eins & <Zwei>" });
    });

    it("says that the app opens with your own rights when the preview goes by those of somebody else", async () => {
        const { user, press } = await openWithTrial({ change: withPage("99.0.0.0") });
        await press("Echter Datensatz");
        await user.click(await screen.findByRole("button", { name: "Vorschau 1" }));
        await press("Ausprobieren");
        expect(trial().queryByText(/mit deinen eigenen Rechten/)).toBeNull();
        await press("Rechte von: mir");
        await press("Dan Jump");
        expect(trial().getByText("Du probierst mit deinen eigenen Rechten aus, nicht mit denen von Dan Jump.")).toBeVisible();
    });

    it("asks to publish a button first that the app does not have", async () => {
        const { press } = await openWithTrial();
        await press(/^Neuer Button/);
        await press("Ausprobieren");
        expect(trial().getByText(/Veröffentliche ihn zuerst/)).toBeVisible();
        expect(screen.queryByRole("button", { name: START })).toBeNull();
    });

    it("drops its question when the user goes to another button", async () => {
        const { user, tryIt } = await openWithTrial();
        await tryIt();
        await screen.findByRole("heading", { name: "Eine Hilfsseite in Contoso anlegen?" });
        await user.click(screen.getAllByRole("button", { name: /^Zwei/ })[0]!);
        expect(screen.queryByRole("heading", { name: "Eine Hilfsseite in Contoso anlegen?" })).toBeNull();
    });
});
