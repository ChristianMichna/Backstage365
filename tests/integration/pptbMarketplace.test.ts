import { afterEach, describe, expect, it, vi } from "vitest";
import marketplace from "../../scripts/pptb-marketplace/worker.mjs";

const HOST = "https://pptb-marketplace.example.workers.dev";

afterEach(() => vi.restoreAllMocks());

/** A worker that only serves files, like the one of every tool: anything else is a 404. */
const toolWorker = (files: Record<string, string>) => ({
    fetch: (url: string) => {
        const file = files[new URL(url).pathname];
        return Promise.resolve(file === undefined ? new Response("Not found", { status: 404 }) : new Response(file));
    },
});

const publishedTool = (id: string, key = "key") =>
    toolWorker({
        [`/${key}/registry.json`]: JSON.stringify({ tools: [{ id, downloadUrl: `${id}-1.0.0.tar.gz` }] }),
        [`/${key}/${id}-1.0.0.tar.gz`]: `archive of ${id}`,
    });

const get = (path: string, tools: Parameters<typeof marketplace.fetch>[1]) => marketplace.fetch(new Request(HOST + path), tools);

async function listedTools(path: string, tools: Parameters<typeof marketplace.fetch>[1]): Promise<string[]> {
    const registry = (await (await get(path, tools)).json()) as { tools: { id: string }[] };
    return registry.tools.map((tool) => tool.id);
}

describe("One private marketplace for all tools", () => {
    it("lists every tool, and each one can be downloaded from the same address", async () => {
        const tools = { a: publishedTool("designer"), b: publishedTool("toolkit") };

        const registry = (await (await get("/key/registry.json", tools)).json()) as { tools: { downloadUrl: string }[] };

        // The ToolBox resolves the address of the archive against the address of the registry.
        const archives = registry.tools.map((tool) => new URL(tool.downloadUrl, `${HOST}/key/registry.json`).pathname);
        const downloads = await Promise.all(archives.map(async (path) => (await get(path, tools)).text()));
        expect(downloads).toEqual(["archive of designer", "archive of toolkit"]);
    });

    it.each([
        ["has not published anything yet", toolWorker({})],
        ["cannot be reached", { fetch: () => Promise.reject(new Error("no worker")) }],
        ["answers with something that is no list", toolWorker({ "/key/registry.json": "<html></html>" })],
        ["answers with a list without tools", toolWorker({ "/key/registry.json": "{}" })],
        ["is a value somebody added by mistake", "a key"],
    ])("keeps the other tools when one %s", async (_, broken) => {
        const log = vi.spyOn(console, "error").mockReturnValue();

        expect(await listedTools("/key/registry.json", { broken, works: publishedTool("designer") })).toEqual(["designer"]);

        // Cloudflare keeps the log: it names the tool, but never the key.
        for (const line of log.mock.calls) expect(line.join(" ")).toMatch(/^broken: (?!.*\/key)/);
    });

    it("says in the log which tool is broken, but stays quiet about one that is not published yet", async () => {
        const log = vi.spyOn(console, "error").mockReturnValue();
        const failing = { fetch: () => Promise.resolve(new Response("", { status: 500 })) };

        await get("/key/registry.json", { failing, planned: toolWorker({}), works: publishedTool("designer") });

        expect(log.mock.calls).toEqual([["failing: status 500"]]);
    });

    it("tells nobody without the key which tools there are", async () => {
        const tools = { a: publishedTool("designer"), b: publishedTool("toolkit") };

        for (const path of ["/", "/registry.json", "/guess/registry.json", "/guess/designer-1.0.0.tar.gz"]) expect((await get(path, tools)).status).toBe(404);
    });
});
