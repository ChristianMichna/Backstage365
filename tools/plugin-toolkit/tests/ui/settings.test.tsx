import { cleanup, render, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { startDark, startLanguage } from "../../src/app/startChoices";
import { App } from "../../src/ui/App";
import { openProject } from "../support/openWindow";

type User = Awaited<ReturnType<typeof openProject>>["user"];

async function openSettings(user: User) {
    await user.click(await screen.findByRole("button", { name: "Einstellungen" }));
    return within(screen.getByRole("dialog", { name: "Einstellungen" }));
}

test("speaks the language the user has chosen, also the next time", async () => {
    const { user, host } = await openProject();
    const settings = await openSettings(user);
    expect(settings.getByRole("radio", { name: "Deutsch" })).toBeChecked();
    await user.click(settings.getByRole("radio", { name: "English" }));
    await user.click(settings.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("heading", { name: "Not run yet" })).toBeVisible();
    expect(await startLanguage(host.localStore)).toBe("en");
});

test("looks like the ToolBox until the user picks light or dark, and remembers that", async () => {
    const { user, host } = await openProject();
    let ofToolBox: "light" | "dark" = "dark";
    const openAgain = async () => {
        cleanup();
        render(<App host={host} locale="de" isDark={await startDark(host.localStore, () => Promise.resolve(ofToolBox))} />);
        return (await openSettings(user)).getByRole("switch", { name: "Dunkelmodus" });
    };
    expect(await openAgain()).toBeChecked();
    expect(document.documentElement).toHaveAttribute("data-theme", "graphit");
    ofToolBox = "light";
    const darkMode = await openAgain();
    expect(darkMode).not.toBeChecked();
    expect(document.documentElement).toHaveAttribute("data-theme", "studio");

    await user.click(darkMode);
    expect(document.documentElement).toHaveAttribute("data-theme", "graphit");
    const darkAgain = await openAgain();
    expect(darkAgain).toBeChecked();
    await user.click(darkAgain);
    ofToolBox = "dark";
    expect(await openAgain()).not.toBeChecked();
});

const localStore = (get: () => Promise<unknown>) => ({ get, set: () => Promise.resolve() });

test("opens without a language and in light when neither the computer nor the ToolBox tells", async () => {
    const refused = () => Promise.reject(new Error("Disk full"));
    const silent = () => new Promise<never>(() => {});
    const lacking = () => {
        throw new TypeError("getCurrentTheme is not a function");
    };
    for (const answer of [refused, silent, lacking]) {
        expect(await startLanguage(localStore(answer), 10)).toBeNull();
        expect(await startDark(localStore(answer), answer, 10)).toBe(false);
    }
});

test("looks like the ToolBox when the kept look is none of the tool's", async () => {
    const kept = () => Promise.resolve("sepia");
    expect(await startDark(localStore(kept), () => Promise.resolve("dark"))).toBe(true);
});
