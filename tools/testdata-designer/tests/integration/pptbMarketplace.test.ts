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
        ["has not published anything yet", 0, toolWorker({})],
        ["cannot be reached", 1, { fetch: () => Promise.reject(new Error("no worker")) }],
        ["fails", 1, { fetch: () => Promise.resolve(new Response("", { status: 500 })) }],
        ["still runs the starter code of Cloudflare", 1, { fetch: () => Promise.resolve(new Response("Hello World!")) }],
        ["answers with a list without tools", 1, toolWorker({ "/key/registry.json": "{}" })],
    ])("keeps the other tools when one %s", async (_, logged, broken) => {
        const log = vi.spyOn(console, "error").mockReturnValue();
        const tools = { broken, works: publishedTool("designer") };

        expect(await listedTools("/key/registry.json", tools)).toEqual(["designer"]);
        // The log names the tool, but never the address, because the key is in it.
        expect(log).toHaveBeenCalledTimes(logged);
        for (const line of log.mock.calls) expect(line.join(" ")).toMatch(/^broken: (?!.*\/key)/);

        expect(await (await get("/key/designer-1.0.0.tar.gz", tools)).text()).toBe("archive of designer");
        for (const path of ["/", "/key/", "/key/designer-0.9.0.tar.gz", "/guess/registry.json"]) expect((await get(path, tools)).status).toBe(404);
    });

    it("tells nobody without the key which tools there are", async () => {
        const tools = { a: publishedTool("designer"), b: publishedTool("toolkit") };

        for (const path of ["/", "/registry.json", "/guess/registry.json", "/guess/designer-1.0.0.tar.gz"]) expect((await get(path, tools)).status).toBe(404);
    });
});
