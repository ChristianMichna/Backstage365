/**
 * The "Aufräumen" tab: the FetchXML per table for D365 bulk-delete jobs, in delete order, for the
 * chosen run or for every run, ready to copy.
 */
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { createNoInvocation } from "../../src/adapters/browser/noInvocation";
import { createFakeDataverseClient } from "../../src/adapters/fake/fakeDataverseClient";
import { createFakeDataverseWriter } from "../../src/adapters/fake/fakeDataverseWriter";
import { App } from "../../src/ui/App";
import { memoryClipboard } from "../support/memoryClipboard";
import { bindLookup } from "../support/lookups";
import { memoryFiles } from "../support/memoryFiles";
import { memoryLinks } from "../support/memoryLinks";
import { editCard } from "../support/inspector";

async function setup() {
    const user = userEvent.setup();
    const { clipboard, copied } = memoryClipboard();
    render(
        <App
            invocation={createNoInvocation()}
            client={createFakeDataverseClient()}
            writer={createFakeDataverseWriter()}
            hostMode="light"
            locale="de"
            files={memoryFiles().files}
            clipboard={clipboard}
            links={memoryLinks().links}
        />,
    );
    await screen.findByRole("list", { name: "Tabellen" });
    const add = async (name: string) => user.click(await screen.findByRole("button", { name: `${name} zur Fläche hinzufügen` }));
    const card = (name: string) => within(screen.getByRole("main", { name: "Plan" })).findByRole("group", { name: `Karte ${name}` });
    const openCleanup = () => user.click(screen.getByRole("tab", { name: /^Aufräumen/ }));
    const chooseEverything = () => user.click(screen.getByRole("radio", { name: /^Alle Testdaten dieser Tabellen, auch die von Kollegen/ }));
    const steps = () => within(screen.getByRole("list", { name: "Löschreihenfolge" })).getAllByRole("listitem");
    return { user, copied, add, card, openCleanup, chooseEverything, steps };
}

describe("cleanup tab", () => {
    it("invites to add cards first", async () => {
        const { openCleanup } = await setup();
        await openCleanup();
        expect(screen.getByText("Noch nichts aufzuräumen. Nach einem Lauf kannst du seine Datensätze hier löschen.")).toBeTruthy();
    });

    it("lists the tables in delete order with a query for every run before the first run", async () => {
        const { user, add, openCleanup, chooseEverything, steps } = await setup();
        await add("Kontakt");
        await add("Anfrage");
        await within(await editCard(user, "Kontakt")).findByRole("combobox", { name: "Status" });
        await bindLookup(user, await editCard(user, "Anfrage"), "Kunde", "Kontakt");
        await openCleanup();
        await chooseEverything();

        expect(steps().map((li) => within(li).getByRole("heading").textContent)).toEqual(["1. Anfrage", "2. Kontakt"]);
        expect(steps()[1]?.textContent).toContain('value="TDG-%"');
    });

    it("chooses nothing by itself before the first run, and shows the steps for D365 with the choice", async () => {
        const { add, openCleanup, chooseEverything } = await setup();
        await add("Kontakt");
        await openCleanup();

        expect(screen.getByRole("radio")).toHaveProperty("checked", false);
        expect(screen.queryByRole("button", { name: "Massenlöschauftrag anlegen" })).toBeNull();
        await chooseEverything();
        expect(screen.getByRole("button", { name: "Massenlöschauftrag anlegen" })).toBeTruthy();
        const help = screen.getByText("Selbst in Dynamics 365 löschen");
        expect(within(help.closest("details") as HTMLElement).getByText(/^Öffne Einstellungen > Datenverwaltung/)).toBeTruthy();
    });

    it("copies every query at once, in delete order", async () => {
        const { user, copied, add, openCleanup, chooseEverything } = await setup();
        await add("Kontakt");
        await add("Anfrage");
        await within(await editCard(user, "Kontakt")).findByRole("combobox", { name: "Status" });
        await bindLookup(user, await editCard(user, "Anfrage"), "Kunde", "Kontakt");
        await openCleanup();
        await chooseEverything();
        await user.click(screen.getByRole("button", { name: "Alle FetchXML-Abfragen kopieren" }));

        expect(copied).toHaveLength(1);
        expect(copied[0]).toMatch(/^<!-- 1\. new_anfrage -->\n<fetch>[\s\S]*<!-- 2\. contact -->\n<fetch>/);
        expect(screen.getByRole("button", { name: "Alle FetchXML-Abfragen kopieren" }).textContent).toBe("Kopiert");
    });

    it("narrows the queries to the last run and copies one", async () => {
        const { user, copied, add, openCleanup, chooseEverything, steps } = await setup();
        await add("Kontakt");
        await within(await editCard(user, "Kontakt")).findByRole("combobox", { name: "Status" });
        await user.click(screen.getByRole("button", { name: "Lauf starten" }));
        await user.click(screen.getByRole("button", { name: "Anlegen" }));
        await screen.findByText("1 von 1 angelegt");
        const runId = /Lauf-ID ([2-9A-HJ-NP-Z]{5})/.exec(screen.getByText(/^Lauf-ID/).textContent)?.[1] ?? "?";
        await openCleanup();

        expect(screen.getByRole("radio", { name: new RegExp(`^${runId} ?heute, .*1 Datensatz ?Kontakt 1$`) })).toHaveProperty("checked", true);
        await screen.findByRole("list", { name: "Löschreihenfolge" });
        await user.click(within(steps()[0] as HTMLElement).getByRole("button", { name: "FetchXML für Kontakt kopieren" }));
        expect(copied).toEqual([expect.stringContaining(`value="TDG-${runId}-%"`)]);
        await chooseEverything();
        expect(steps()[0]?.textContent).toContain('value="TDG-%"');
        expect(within(steps()[0] as HTMLElement).getByRole("button").textContent).toBe("Kopieren");
    });

    it("keeps the queries of the last run when the plan changes afterwards", async () => {
        const { user, add, card, openCleanup, steps } = await setup();
        await add("Kontakt");
        await within(await editCard(user, "Kontakt")).findByRole("combobox", { name: "Status" });
        await user.click(screen.getByRole("button", { name: "Lauf starten" }));
        await user.click(screen.getByRole("button", { name: "Anlegen" }));
        await screen.findByText("1 von 1 angelegt");
        await user.click(within(await card("Kontakt")).getByRole("button", { name: /entfernen/ }));
        await openCleanup();

        await screen.findByRole("list", { name: "Löschreihenfolge" });
        expect(steps().map((li) => within(li).getByRole("heading").textContent)).toEqual(["1. Kontakt"]);
    });
});
