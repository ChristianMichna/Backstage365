import { describe, expect, it } from "vitest";
import page from "virtual:helper-page";

const APP = "a1a1a1a1-0000-4000-8000-000000000001";

/** What the script of the page says when it has no trial run to start. */
function visit(search: string, language = "en-US"): string {
    const message = { textContent: "" };
    const globals = { location: { search }, navigator: { language }, window: {}, document: { getElementById: () => message, documentElement: {} } };
    const script = /<script>([\s\S]*)<\/script>/.exec(page)?.[1] ?? "";
    // eslint-disable-next-line @typescript-eslint/no-implied-eval, @typescript-eslint/no-unsafe-call -- The page is a file of its own, and this is its only script.
    new Function(...Object.keys(globals), script)(...Object.values(globals));
    return message.textContent;
}
const asking = (data: string) => `?data=${encodeURIComponent(data)}`;

describe("the page for trial runs, opened without one", () => {
    it("tells what it is there for, in the language of the browser", () => {
        expect(visit("", "de-DE")).toMatch(/^Das Command Toolkit öffnet diese Seite/);
        expect(visit("", "fr-FR")).toMatch(/^The Command Toolkit opens this page/);
    });

    it.each([
        ["no button", `app=${APP}&table=cmdkit_lab`],
        ["an app that is none", "app=javascript:alert(1)&table=x&button=b"],
        ["a table that is none", `app=${APP}&table=${encodeURIComponent("x&url=//evil.example")}&button=b`],
    ])("opens nothing for %s", (_, data) => {
        expect(visit(asking(data))).toMatch(/^The Command Toolkit opens this page/);
    });
});
