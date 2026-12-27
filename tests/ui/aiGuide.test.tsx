/** The overview of what an AI can do has to say what the tool really offers it. */
import { readFileSync } from "node:fs";
import { render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { CATALOGS } from "../../src/ui/i18n";
import userEvent from "@testing-library/user-event";
import { createNoInvocation } from "../../src/adapters/browser/noInvocation";
import { createFakeDataverseClient } from "../../src/adapters/fake/fakeDataverseClient";
import { createFakeDataverseWriter } from "../../src/adapters/fake/fakeDataverseWriter";
import { App } from "../../src/ui/App";
import { memoryClipboard } from "../support/memoryClipboard";
import { memoryFiles } from "../support/memoryFiles";
import { memoryLinks } from "../support/memoryLinks";

const read = (file: string) => JSON.parse(readFileSync(file, "utf8")) as unknown;
const manifest = read("pptb.config.json") as { invocation: { prefill: { properties: { action: { enum: string[] } } } } };
const { displayName } = read("package.json") as { displayName: string };

async function openGuide({ isRefused = false } = {}) {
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
            clipboard={isRefused ? { copyText: () => Promise.reject(new Error("no")) } : clipboard}
            links={memoryLinks().links}
        />,
    );
    await screen.findByText("Contoso DEV (Demo)");
    await user.click(screen.getByRole("button", { name: "Mit KI nutzen" }));
    return { user, copied, guide: within(screen.getByRole("dialog", { name: "Mit KI nutzen" })) };
}

it("lists every action under the name an AI calls it by, and the tool under the one PPTB gives it", async () => {
    const { guide } = await openGuide();
    const { enum: actions } = manifest.invocation.prefill.properties.action;
    expect(Object.keys(CATALOGS.de.aiGuide.actions).sort()).toEqual([...actions].sort());
    for (const action of actions) expect(guide.getByText(action)).toBeDefined();
    expect(guide.getByText(displayName.toLowerCase().replace(/[^a-z0-9]+/g, "-"))).toBeDefined();
});

it("shows an example once the action is opened, and copies it", async () => {
    const { user, copied, guide } = await openGuide();
    const example = "Welche Spalten braucht ein Kontakt, und welche Lookups hat er?";
    await user.click(guide.getByText("Findet Tabellen und Spalten"));
    await user.click(guide.getByRole("button", { name: example }));
    expect(copied).toEqual([example]);
    expect(guide.getByText(/^Kopiert/)).toBeDefined();
    await user.click(guide.getByText("KI verbinden"));
    await user.click(guide.getByRole("button", { name: /^claude mcp add/ }));
    expect(guide.getByText(/Führe ihn in einem Terminal aus/)).toBeDefined();
    await user.click(guide.getByRole("button", { name: "Schließen" }));
    expect(screen.queryByRole("dialog")).toBeNull();
});

it("selects the text when the copying fails, so that the user can do it", async () => {
    const { user, guide } = await openGuide({ isRefused: true });
    await user.click(guide.getByText("KI verbinden"));
    await user.click(guide.getByRole("button", { name: /^claude mcp add/ }));
    expect(guide.getByText(/drücke also Strg\+C/)).toBeDefined();
    expect(getSelection()?.toString()).toMatch(/^claude mcp add .+TOKEN"$/);

    await user.click(guide.getByRole("button", { name: "Schließen" }));
    await user.click(screen.getByRole("button", { name: "Mit KI nutzen" }));
    expect(screen.queryByText(/drücke also Strg\+C/)).toBeNull();
});
