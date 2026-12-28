/** Choosing a business unit or a team of the environment for the test data, and the setting that allows new business units. */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { createNoInvocation } from "../../src/adapters/browser/noInvocation";
import { createFakeDataverseClient } from "../../src/adapters/fake/fakeDataverseClient";
import { createFakeDataverseWriter } from "../../src/adapters/fake/fakeDataverseWriter";
import { demoEnvironment } from "../../src/adapters/fake/fixtures/demoEnvironment";
import type { PlanRules } from "../../src/core/plan";
import { App } from "../../src/ui/App";
import { editCard } from "../support/inspector";
import { memoryClipboard } from "../support/memoryClipboard";
import { memoryFiles } from "../support/memoryFiles";
import { memoryLinks } from "../support/memoryLinks";
import { memoryPreferences } from "../support/memoryPreferences";

async function setup(options: { rules?: PlanRules; unreadable?: string; teams?: string[] } = {}) {
    const user = userEvent.setup();
    const { preferences, saved } = memoryPreferences();
    const teams = options.teams?.map((name, i) => ({ teamid: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`, name, teamtype: 0 }));
    const demo = createFakeDataverseClient(teams ? { ...demoEnvironment, records: { ...demoEnvironment.records, team: teams } } : demoEnvironment);
    const { unreadable } = options;
    const client = !unreadable
        ? demo
        : { ...demo, getJson: (url: string) => (url.startsWith(unreadable) ? Promise.reject(new Error("Missing prvRead privilege.")) : demo.getJson(url)) };
    render(
        <App
            invocation={createNoInvocation()}
            client={client}
            writer={createFakeDataverseWriter()}
            hostMode="light"
            locale="de"
            files={memoryFiles().files}
            clipboard={memoryClipboard().clipboard}
            links={memoryLinks().links}
            preferences={preferences}
            rules={options.rules}
        />,
    );
    await screen.findByRole("list", { name: "Tabellen" });
    const add = async (name: string) => user.click(await screen.findByRole("button", { name: `${name} zur Fläche hinzufügen` }));
    const card = (name: string) => within(screen.getByRole("main", { name: "Plan" })).findByRole("group", { name: `Karte ${name}` });
    const offered = () => screen.getAllByRole("option").map((o) => o.textContent);
    const inspector = () => within(screen.getByRole("complementary", { name: "Inspector" }));
    return { user, saved, add, card, offered, inspector };
}

describe("a business unit for the test data", () => {
    it("is chosen from the ones of the environment, without the disabled ones", async () => {
        const { user, add, card, offered, inspector } = await setup();
        await add("Team");
        const team = within(await editCard(user, "Team"));
        await user.click(await team.findByRole("button", { name: "Unternehmenseinheit mit einem vorhandenen Datensatz aus Unternehmenseinheit verknüpfen" }));

        // The new card is selected and asks which one, with the list open.
        const value = await inspector().findByRole("combobox", { name: "Wert für Name" });
        await waitFor(() => expect(document.activeElement).toBe(value));
        await screen.findByRole("option", { name: "Contoso Nord" });
        expect(offered()).toEqual(["Contoso", "Contoso Nord", "Contoso Süd"]);
        await user.type(value, "nord");
        await waitFor(() => expect(offered()).toEqual(["Contoso Nord"]));
        await user.click(screen.getByRole("option", { name: "Contoso Nord" }));

        expect(within(await card("Unternehmenseinheit")).getByText("Contoso Nord")).toBeTruthy();
        expect(screen.queryByRole("listbox")).toBeNull();
        expect(screen.getByRole("button", { name: "Lauf starten" }).getAttribute("aria-disabled")).not.toBe("true");
    });

    it("is chosen in the column list of a card too", async () => {
        const { user, add, card } = await setup();
        await add("Team");
        await user.click(within(await card("Team")).getByRole("button", { name: "Spalten von Team" }));
        const list = within(await screen.findByRole("dialog", { name: "Spalten von Team" }));
        await user.click(await list.findByRole("button", { name: "Unternehmenseinheit mit einem vorhandenen Datensatz aus Unternehmenseinheit verknüpfen" }));
        expect(within(await card("Unternehmenseinheit")).getByText("vorhanden")).toBeTruthy();
        // The list would lie over the field that asks which one.
        expect(screen.queryByRole("dialog", { name: "Spalten von Team" })).toBeNull();
    });

    it("cannot be a new one: the box is ticked and says where that is allowed", async () => {
        const { user, add, inspector } = await setup();
        await add("Unternehmenseinheit");
        await editCard(user, "Unternehmenseinheit");
        const box = await inspector().findByRole("checkbox", { name: "Vorhandenen Datensatz verwenden" });
        await user.click(box);
        expect(box).toHaveProperty("checked", true);
        expect(inspector().getByText("Neue Unternehmenseinheiten erlaubst du unter Einstellungen > Erweitert.")).toBeTruthy();
    });

    it("can be a new one after the user has allowed it in the settings, which is kept", async () => {
        const { user, saved, add, inspector } = await setup();
        await user.click(screen.getByRole("button", { name: "Einstellungen" }));
        const dialog = within(screen.getByRole("dialog", { name: "Einstellungen" }));
        const allow = dialog.getByRole("switch", { name: "Neue Unternehmenseinheiten erlauben" });
        expect(allow).toHaveProperty("checked", false);
        await user.click(allow);
        expect(saved.get("createBusinessUnits")).toBe(true);
        await user.click(dialog.getByRole("button", { name: "Schließen" }));

        await add("Team");
        await editCard(user, "Team");
        expect(await inspector().findByRole("button", { name: "Unternehmenseinheit mit einer neuen Karte Unternehmenseinheit verknüpfen" })).toBeTruthy();
    });

    it("is said to be a problem of a plan that would create one", async () => {
        const { user, add } = await setup({ rules: { createBusinessUnits: true } });
        await add("Unternehmenseinheit");
        await user.click(screen.getByRole("button", { name: "Einstellungen" }));
        await user.click(screen.getByRole("switch", { name: "Neue Unternehmenseinheiten erlauben" }));
        await user.click(within(screen.getByRole("dialog", { name: "Einstellungen" })).getByRole("button", { name: "Schließen" }));
        await user.click(screen.getByRole("tab", { name: /^Probleme/ }));
        expect(await screen.findByText(/Diese Karte würde neue Unternehmenseinheiten anlegen/)).toBeTruthy();
        expect(screen.getByRole("button", { name: "Lauf starten" }).getAttribute("aria-disabled")).toBe("true");
    });
});

describe("the list of existing records", () => {
    /** The value box of a team card that stands for an existing record. */
    async function teamValue(options: Parameters<typeof setup>[0] = {}) {
        const all = await setup(options);
        await all.add("Team");
        const inspector = within(await editCard(all.user, "Team"));
        await inspector.findByRole("button", { name: /Unternehmenseinheit/ });
        await all.user.click(inspector.getByRole("checkbox", { name: "Vorhandenen Datensatz verwenden" }));
        // The name is what a record is found by, unless the user picks another column.
        const value = inspector.getByRole<HTMLInputElement>("combobox", { name: "Wert für Name" });
        await all.user.click(value);
        return { ...all, value };
    }

    it("offers the teams that can own records, and is worked with the keyboard", async () => {
        const { user, value, card, offered } = await teamValue();
        await screen.findByRole("option", { name: "Vertrieb" });
        expect(offered()).toEqual(["Service", "Vertrieb"]);
        await user.keyboard("{ArrowDown}{ArrowDown}{Enter}");
        expect(value.value).toBe("Vertrieb");
        expect(within(await card("Team")).getByText("Vertrieb")).toBeTruthy();
    });

    it("keeps a typed name no record has yet, because the plan may be for another environment", async () => {
        const { user, value, card } = await teamValue();
        await user.type(value, "Team Prod");
        expect(await screen.findByText("Kein Datensatz enthält „Team Prod“.")).toBeTruthy();
        await user.keyboard("{Enter}");
        expect(within(await card("Team")).getByText("Team Prod")).toBeTruthy();
    });

    it("leaves out the spaces around a typed name, which the search ignores too", async () => {
        const { user, value } = await teamValue();
        await user.type(value, " Team Prod {Enter}");
        expect(value.value).toBe("Team Prod");
        await user.clear(value);
        await user.type(value, "  {Enter}");
        expect(value.value).toBe("");
    });

    it("says that there are more than it shows, also when several records have the same name", async () => {
        const names = ["Alpha", "Alpha", ...Array.from({ length: 58 }, (_, i) => `Team ${String(i + 10)}`)];
        const { offered } = await teamValue({ teams: names });
        expect(await screen.findByText("Nur die ersten 50. Tippe, um andere zu finden.")).toBeTruthy();
        expect(offered().slice(0, 2)).toEqual(["Alpha", "Team 10"]);
    });

    it("goes back to the chosen value on Escape", async () => {
        const { user, value } = await teamValue();
        await user.type(value, "Service{Enter}");
        await user.type(value, "x{Escape}");
        expect(screen.queryByRole("listbox")).toBeNull();
        expect(value.value).toBe("Service");
        // Also when something else has closed the list meanwhile.
        await user.type(value, "x");
        fireEvent.wheel(document.body);
        expect(screen.queryByRole("listbox")).toBeNull();
        await user.keyboard("{Escape}");
        expect(value.value).toBe("Service");
    });

    it("says why it is empty when the records cannot be read", async () => {
        await teamValue({ unreadable: "teams?" });
        expect(await screen.findByText("Die Datensätze konnten nicht gelesen werden: Missing prvRead privilege.")).toBeTruthy();
    });
});
