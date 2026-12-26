// One address for all tools: joins the lists of the workers in wrangler.jsonc and passes on the archives in them. It does not know the key. Whoever asks with a
// wrong one gets no list from any tool, and so nothing from here.

/** @typedef {{ fetch: (url: string) => Promise<Response> }} ToolWorker */
/** @typedef {{ worker: ToolWorker, tools: { downloadUrl: string }[] }} Published */

/**
 * The tools a worker has published: none if it has no list at this address.
 * @param {ToolWorker} worker
 * @param {string} registryUrl
 * @returns {Promise<Published>}
 */
async function readPublished(worker, registryUrl) {
    const answer = await worker.fetch(registryUrl);
    if (answer.status === 404) return { worker, tools: [] };
    if (!answer.ok) throw new Error(`status ${answer.status}`);
    const registry = /** @type {unknown} */ (await answer.json());
    const { tools } = /** @type {{ tools?: Published["tools"] }} */ (registry);
    if (!Array.isArray(tools)) throw new Error("the list has no tools");
    return { worker, tools };
}

export default {
    /**
     * @param {Request} request
     * @param {Record<string, ToolWorker>} workers
     */
    async fetch({ url }, workers) {
        const registryUrl = new URL("registry.json", url).href;
        const published = await Promise.all(
            Object.entries(workers).map(([name, worker]) =>
                readPublished(worker, registryUrl).catch((/** @type {unknown} */ error) => {
                    // A broken tool must not take the others with it. The log gets its name, never the address: the key is in it.
                    console.error(`${name}: ${error instanceof Error ? error.message : "unknown error"}`);
                    return { worker, tools: [] };
                }),
            ),
        );
        const tools = published.flatMap((entry) => entry.tools);
        const file = new URL(url).pathname.split("/").at(-1);
        if (file === "registry.json" && tools.length > 0) return Response.json({ tools });
        const owner = published.find((entry) => entry.tools.some((tool) => tool.downloadUrl === file));
        return owner ? owner.worker.fetch(url) : new Response("Not found", { status: 404 });
    },
};
