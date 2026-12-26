// One address for all tools: asks the worker of every tool in wrangler.jsonc for the same path and answers with what they have. It does not know the key. Whoever
// asks with a wrong one gets nothing from any tool, and so nothing from here.

/** @typedef {{ fetch: (url: string) => Promise<Response> }} ToolWorker */

/** @param {Response} answer */
async function readTools(answer) {
    const registry = /** @type {unknown} */ (await answer.json());
    return /** @type {{ tools: unknown[] }} */ (registry).tools;
}

/**
 * What worked. A tool that is broken or not published yet must not take the others with it.
 * @template T
 * @param {Promise<T>[]} attempts
 */
async function succeeded(attempts) {
    const results = await Promise.allSettled(attempts);
    return results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
}

export default {
    /**
     * @param {Request} request
     * @param {Record<string, ToolWorker>} tools
     */
    async fetch({ url }, tools) {
        const answers = await succeeded(Object.values(tools).map((tool) => tool.fetch(url)));
        const found = answers.filter((answer) => answer.ok);
        if (!found[0]) return new Response("Not found", { status: 404 });
        // Archives carry the name of their tool, so only one tool has them. Every tool has a list.
        if (!url.endsWith("/registry.json")) return found[0];
        return Response.json({ tools: (await succeeded(found.map(readTools))).flat() });
    },
};
