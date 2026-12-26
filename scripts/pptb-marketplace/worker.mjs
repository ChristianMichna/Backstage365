// One address for all tools: asks the worker of every tool in wrangler.jsonc for the same path and answers with what they have. It does not know the key. Whoever
// asks with a wrong one gets nothing from any tool, and so nothing from here.

/** @typedef {{ fetch: (url: string) => Promise<Response> }} ToolWorker */

/** @param {Response} answer */
async function readTools(answer) {
    const list = /** @type {unknown} */ (await answer.json());
    const { tools } = /** @type {{ tools?: unknown[] }} */ (list);
    if (!Array.isArray(tools)) throw new Error("the list has no tools");
    return tools;
}

/**
 * Asks every tool and reads its answer. A tool that is broken or not published yet must not take the others with it.
 * @template T
 * @param {Record<string, ToolWorker | string>} tools a value that is no worker got there by mistake, in the settings at Cloudflare
 * @param {string} url
 * @param {(answer: Response) => T | Promise<T>} read
 */
async function askAll(tools, url, read) {
    const answers = await Promise.all(
        Object.entries(tools).map(async ([name, tool]) => {
            try {
                if (typeof tool === "string") throw new Error("not a worker");
                const answer = await tool.fetch(url);
                if (answer.status === 404) return [];
                if (!answer.ok) throw new Error(`status ${answer.status}`);
                return [await read(answer)];
            } catch (error) {
                // Never the address: it contains the key.
                console.error(`${name}: ${error instanceof Error ? error.message : "unknown error"}`);
                return [];
            }
        }),
    );
    return answers.flat();
}

export default {
    /**
     * @param {Request} request
     * @param {Record<string, ToolWorker | string>} tools
     */
    async fetch({ url }, tools) {
        const notFound = new Response("Not found", { status: 404 });
        // Every tool has a list. An archive carries the name of its tool, so only one tool has it.
        if (!new URL(url).pathname.endsWith("/registry.json")) return (await askAll(tools, url, (answer) => answer))[0] ?? notFound;
        const lists = await askAll(tools, url, readTools);
        return lists.length > 0 ? Response.json({ tools: lists.flat() }) : notFound;
    },
};
