import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createNoInvocation } from "../../src/adapters/browser/noInvocation";
import { createFakeDataverseClient } from "../../src/adapters/fake/fakeDataverseClient";
import { createFakeDataverseWriter } from "../../src/adapters/fake/fakeDataverseWriter";
import type { Collection } from "../../src/core/plan";
import { App } from "../../src/ui/App";
import { editCard } from "./inspector";
import { memoryClipboard } from "./memoryClipboard";
import { memoryFiles } from "./memoryFiles";
import { memoryLinks } from "./memoryLinks";
import { pick } from "./pick";

/** The whole tool in German with these tables on the canvas, and the steps the tests about cards and values share. */
export async function openPlan(...tables: string[]) {
    const user = userEvent.setup();
    const { files, saved } = memoryFiles();
    let toOpen: string | null = null;
    render(
        <App
            invocation={createNoInvocation()}
            client={createFakeDataverseClient()}
            writer={createFakeDataverseWriter()}
            hostMode="light"
            locale="de"
            files={{ ...files, openText: () => Promise.resolve(toOpen) }}
            clipboard={memoryClipboard().clipboard}
            links={memoryLinks().links}
        />,
    );
    await screen.findByRole("list", { name: "Tabellen" });
    for (const table of tables) await user.click(await screen.findByRole("button", { name: `${table} zur Fläche hinzufügen` }));
    const save = async () => {
        await user.click(screen.getByRole("button", { name: "Exportieren" }));
        await user.click(await screen.findByRole("menuitem", { name: "Als Sammlungsdatei speichern" }));
        return saved.at(-1)?.content ?? "";
    };
    return {
        user,
        card: (name: string) => within(screen.getByRole("main", { name: "Plan" })).getByRole("group", { name: `Karte ${name}` }),
        /** Adds a column by its entry in the inspector's list, such as "Geburtstag (birthdate)"; the card is selected afterwards. */
        addColumn: async (table: string, column: string) =>
            pick(user, await within(await editCard(user, table)).findByRole("combobox", { name: "Spalte hinzufügen" }), column),
        /** The cards as the exported collection file holds them. */
        exported: async () => {
            const [scenario] = (JSON.parse(await save()) as Collection).scenarios;
            if (!scenario) throw new Error("The exported file holds no plan.");
            return scenario;
        },
        /** Exports the plan and imports it again with a text in the file replaced, as somebody or an AI may have done. */
        importEdited: async (text: string, by: string) => {
            toOpen = (await save()).replace(text, by);
            await user.click(screen.getByRole("button", { name: "Importieren" }));
            await user.click(within(await screen.findByRole("dialog", { name: "Plan ersetzen?" })).getByRole("button", { name: "Verwerfen und importieren" }));
        },
    };
}
