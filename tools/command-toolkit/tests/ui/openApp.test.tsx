import { screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { demoWorld, inBothApps, type FakeWorld } from "../../src/adapters/fake/fakeDataverseClient";
import { openWindow, type } from "../support/openWindow";

const APP = demoWorld().tables.appmodules![0]!;
const SALES = demoWorld().tables.appmodules![1]!;
const listIn = (app = APP) => `https://contoso.example/main.aspx?appid=${String(app.appmoduleid)}&pagetype=entitylist&etn=cmdkit_lab`;

type Window = Awaited<ReturnType<typeof openWindow>>;
const click = async ({ user }: Window, name: string | RegExp) => user.click(await screen.findByRole("button", { name }));
const question = () => screen.findByRole("region", { name: "In der App ansehen" });
const isAsked = () => screen.queryByRole("region", { name: "In der App ansehen" }) !== null;

/** The window right after a publish that has arrived. */
async function published(change?: (world: FakeWorld) => void, stage = "Dev") {
    const environment = { name: "Contoso", url: "https://contoso.example", stage };
    const window = await openWindow(/^Formular/, change, () => Promise.resolve(environment));
    await type(window.user, "Beschriftung", "Uno{Enter}");
    await click(window, "Prüfen und veröffentlichen 1");
    await click(window, "In Contoso veröffentlichen");
    await screen.findByRole("heading", { level: 1, name: /^Veröffentlicht, nach/ });
    return window;
}

describe("seeing the published buttons in the app", () => {
    it.each(["Dev", "Production"])("opens the list of the table at once in an environment of the stage %s, and brings nothing into it", async (stage) => {
        const window = await published(undefined, stage);
        const execute = vi.spyOn(window.fake.actions, "execute");
        await window.user.click(screen.getByText("Zeigt die App noch die alte Leiste?"));
        expect(screen.getByText(/Zeigt dein Browser noch die alte Leiste, lösche dort die Websitedaten/)).toBeVisible();
        await click(window, "In der App ansehen");
        await vi.waitFor(() => expect(window.opened).toEqual([listIn()]));
        expect(isAsked()).toBe(false);
        expect(execute).not.toHaveBeenCalled();
    });

    it("goes nowhere when PPTB is connected with another environment meanwhile", async () => {
        const window = await published();
        vi.spyOn(window.host, "loadEnvironment").mockResolvedValue({ name: "Fabrikam", url: "https://fabrikam.example", stage: "Production" });
        await click(window, "In der App ansehen");
        expect(await screen.findByRole("alert")).toHaveTextContent(/nicht mehr mit der Umgebung verbunden/);
        expect(window.opened).toEqual([]);
    });

    it("forgets the question when the user goes on working", async () => {
        const window = await published(inBothApps);
        await click(window, "In der App ansehen");
        expect(await question()).toHaveFocus();
        await click(window, "Weiterarbeiten");
        await type(window.user, "Beschriftung", "Due{Enter}");
        await click(window, "Prüfen und veröffentlichen 1");
        await click(window, "In Contoso veröffentlichen");
        await screen.findByRole("heading", { level: 1, name: /^Veröffentlicht, nach/ });
        expect(isAsked()).toBe(false);
    });

    it("asks for the app when several hold the table", async () => {
        const window = await published(inBothApps);
        await click(window, "In der App ansehen");
        const apps = within(await question()).getAllByRole("button");
        expect(apps.map((app) => app.textContent)).toEqual(["Command Lab App", "Sales"]);
        let release = () => {};
        const held = new Promise<void>((resolve) => (release = resolve));
        vi.spyOn(window.host, "openPage").mockImplementation((url) => held.then(() => window.opened.push(url)));
        await click(window, "Sales");
        await click(window, "Sales");
        release();
        await vi.waitFor(() => expect(window.opened).toEqual([listIn(SALES)]));
        expect(isAsked()).toBe(false);
    });

    /** The window right after a publish of somebody who works on the bar of one app. */
    async function publishedFrom(app: RegExp, change?: (world: FakeWorld) => void) {
        const window = await openWindow(/^Formular/, change);
        await click(window, /^App:/);
        await click(window, app);
        await type(window.user, "Beschriftung", "Uno{Enter}");
        await click(window, "Prüfen und veröffentlichen 1");
        await click(window, "In Contoso veröffentlichen");
        await screen.findByRole("heading", { level: 1, name: /^Veröffentlicht, nach/ });
        return window;
    }

    it("opens the app the user works on, and the other one on demand", async () => {
        const window = await publishedFrom(/^Sales/, inBothApps);
        await click(window, "In „Sales“ ansehen");
        await vi.waitFor(() => expect(window.opened).toEqual([listIn(SALES)]));
        await click(window, "In einer anderen App ansehen");
        await vi.waitFor(() => expect(window.opened).toEqual([listIn(SALES), listIn()]));
    });

    it("asks when the app by that name no longer holds the table", async () => {
        const window = await publishedFrom(/^Sales/, inBothApps);
        window.world.tables.appmodulecomponents = window.world.tables.appmodulecomponents!.filter(
            (each) => each._appmoduleidunique_value !== SALES.appmoduleidunique,
        );
        await click(window, "In „Sales“ ansehen");
        expect(
            within(await question())
                .getAllByRole("button")
                .map((app) => app.textContent),
        ).toEqual(["Command Lab App"]);
        expect(window.opened).toEqual([]);
    });

    it("says so when the other app no longer holds the table", async () => {
        const window = await publishedFrom(/^Sales/, inBothApps);
        const { tables } = window.world;
        tables.appmodulecomponents = tables.appmodulecomponents!.filter((each) => each._appmoduleidunique_value === SALES.appmoduleidunique);
        await click(window, "In einer anderen App ansehen");
        expect(await screen.findByText("Keine andere App enthält Command Lab.")).toBeVisible();
        expect(window.opened).toEqual([]);
    });

    it("offers no other app when only this one holds the table", async () => {
        await publishedFrom(/^Command Lab App/);
        expect(screen.getByRole("button", { name: "In „Command Lab App“ ansehen" })).toBeVisible();
        expect(screen.queryByRole("button", { name: "In einer anderen App ansehen" })).toBeNull();
    });

    it("offers every app when none holds the table", async () => {
        const window = await published((world) => void (world.tables.appmodulecomponents = []));
        await click(window, "In der App ansehen");
        expect(await question()).toHaveTextContent(/Keine App enthält Command Lab/);
        expect(within(await question()).getAllByRole("button")).toHaveLength(window.world.tables.appmodules!.length);
    });

    it("explains when the browser does not open, and tries again", async () => {
        const window = await published();
        vi.spyOn(window.host, "openPage").mockRejectedValueOnce(new Error("No browser."));
        await click(window, "In der App ansehen");
        expect(await screen.findByText("No browser.")).toBeVisible();
        await click(window, "Command Lab App");
        await vi.waitFor(() => expect(window.opened).toEqual([listIn()]));
    });
});
