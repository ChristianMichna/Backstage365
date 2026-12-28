// Takes the pictures of the wiki anew, in a cloud session: `node docs/images/take.cjs <tool> <url of its npm run dev>`.
const { join } = require("node:path");
const { chromium } = require("playwright"); // Installed in the cloud sessions, not a dependency of this repo.

const SIZE = { width: 1440, height: 860 };

const card = (id, table, count, more = {}) => ({ id, table, alias: null, count, position: { x: 0, y: 0 }, fields: {}, status: null, ...more });
const link = (id, from, to, column, targetTable, mode) => ({ id, from, to, column, targetTable, mode });

/** Two accounts with contacts, an order for each contact, and a price list that is there already. */
const plan = {
    id: "s1",
    name: "Sales",
    locale: "en",
    nodes: [
        card("n1", "account", 2),
        card("n2", "contact", 2, { fields: { firstname: { kind: "faker", category: "firstName" } } }),
        card("n3", "salesorder", 1, { fields: { name: { kind: "pattern", pattern: "Order {n}" } }, status: { state: 3, reason: 100001 } }),
        card("n4", "pricelevel", 1, { existing: { column: "name", value: "Standardpreisliste" } }),
    ],
    edges: [
        link("e1", "n2", "n1", "parentcustomerid", "account", "perParent"),
        link("e2", "n3", "n2", "customerid", "contact", "perParent"),
        link("e3", "n3", "n4", "pricelevelid", "pricelevel", "assign"),
    ],
};

const button = (page, name) => page.getByRole("button", { name }).first();

const tools = {
    async "testdata-designer"(page, shoot) {
        const library = {
            version: 1,
            collections: [
                { id: "sales", savedAt: "2026-01-01T00:00:00Z", collection: { format: "tdg-collection", version: 1, name: "Sales", scenarios: [plan] } },
            ],
        };
        await page.evaluate((value) => localStorage.setItem("tdg:library", value), JSON.stringify(library));
        await page.reload();
        await page.getByRole("tab", { name: /Collections/ }).click();
        await button(page, "Open").click();
        await button(page, /^Tidy up/).click();
        await button(page, /^Fit view/).click();
        await page.getByRole("tab", { name: "Data preview" }).click();
        await page.locator(".react-flow__node").filter({ hasText: "salesorder" }).click();
        await shoot("window");
        await button(page, "Start run").click();
        await shoot("confirm");
        await page
            .getByRole("dialog")
            .getByRole("button", { name: /^Create/ })
            .click();
        await page.getByText("10 of 10 created").waitFor();
        await shoot("run");
    },
    async "command-toolkit"(page, shoot) {
        await button(page, "cmdkit_lab").click();
        await button(page, "Command Lab").click();
        await button(page, "Form").click();
        const label = page.getByRole("complementary", { name: "Details" }).getByRole("textbox", { name: "Label" });
        await label.fill("Approve order");
        await label.press("Enter");
        await shoot("window");
        await button(page, "Review and publish").click();
        await shoot("changes");
        await button(page, /^Publish to/).click();
        await page.getByRole("heading", { name: /^Published, after/ }).waitFor();
        await shoot("published");
    },
    async "plugin-toolkit"(page, shoot) {
        await button(page, "Install helper").click();
        await button(page, "Choose folder").click();
        const custom = page.getByRole("group", { name: "Custom APIs" });
        await custom.getByRole("button", { name: /^ApproveOpportunity/ }).click();
        await button(page, /^Target/).click();
        await button(page, /^Framework 2027/).click();
        await button(page, "Start").click();
        await page.getByRole("heading", { name: /^Failed at line/ }).waitFor();
        await shoot("window");
    },
};

async function main([name, url]) {
    const take = tools[name];
    if (!take || !url) throw new Error(`Usage: take.cjs <${Object.keys(tools).join("|")}> <url>`);
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: SIZE, deviceScaleFactor: 2 });
    await page.goto(url);
    await take(page, async (picture) => {
        await page.waitForTimeout(800); // The last animation ends.
        await page.screenshot({ path: join(__dirname, `${name}-${picture}.png`) });
    });
    await browser.close();
}

main(process.argv.slice(2)).catch((error) => {
    console.error(error);
    process.exit(1);
});
