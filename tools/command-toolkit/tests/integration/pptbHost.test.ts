import { expect, it, vi } from "vitest";
import {
    createPptbCopyText,
    createPptbDataverseActions,
    createPptbDataverseClient,
    createPptbLocalStore,
    createPptbLook,
    createPptbOpenPage,
    createPptbSaveFile,
    pptbEnvironment,
} from "../../src/adapters/pptb/pptbHost";

it("hands the URL of the core to PPTB and its answer back as they are", async () => {
    const url = "ribbondiffs?$select=diffid,rdx&$filter=entity%20eq%20'cmdkit_lab'";
    const answer = { value: [{ diffid: "x" }] };
    const queryData = (asked: string) => (asked === url ? Promise.resolve(answer) : Promise.reject(new Error(asked)));
    const client = createPptbDataverseClient({ queryData }, address);
    expect(await client.getJson(url)).toBe(answer);
});

it("knows the address of the environment without a slash at the end", async () => {
    const connection = { id: "1", name: "Contoso", url: "https://contoso.crm4.dynamics.com/", environment: "Dev" as const };
    const environment = await pptbEnvironment({ getActiveConnection: () => Promise.resolve(connection) });
    expect(environment).toEqual({ name: "Contoso", url: "https://contoso.crm4.dynamics.com", stage: "Dev" });
});

const address = () => Promise.resolve("https://contoso.example");

/** PPTB with an answer for every request of a transaction. */
function transacting(status: number, body?: unknown) {
    const asked: unknown[] = [];
    const notAsked = () => Promise.reject(new Error("Not asked for."));
    const executeTransaction: DataverseAPI.API["executeTransaction"] = (requests) => {
        asked.push(...requests);
        return Promise.resolve(requests.map(() => ({ status, body }) as DataverseAPI.BatchResult));
    };
    return { asked, actions: createPptbDataverseActions({ execute: notAsked, create: notAsked, delete: notAsked, executeTransaction }, address) };
}

it("sends several changes as one, with the whole address of a row they point to", async () => {
    const { asked, actions } = transacting(204);
    await actions.transact!([
        { method: "PATCH", url: "appactions(1)", body: { sequence: 5 } },
        { method: "POST", url: "appactions(1)/rules/$ref", body: { "@odata.id": "appactionrules(2)" } },
        { method: "DELETE", url: "appactions(3)" },
    ]);
    // A header would make PPTB ask the user first.
    expect(asked).toEqual([
        { method: "PATCH", url: "appactions(1)", body: { sequence: 5 } },
        { method: "POST", url: "appactions(1)/rules/$ref", body: { "@odata.id": "https://contoso.example/api/data/v9.2/appactionrules(2)" } },
        { method: "DELETE", url: "appactions(3)" },
    ]);
});

it("fails when Dataverse refuses one of several changes, which PPTB only tells in the answer", async () => {
    const { actions } = transacting(400, { error: { message: "Flyout and standard can only be child of group parent button." } });
    await expect(actions.transact!([{ method: "DELETE", url: "appactions(3)" }])).rejects.toThrow("Flyout and standard");
});

it("does not offer to send several changes where the host cannot send them as one", () => {
    const notAsked = () => Promise.reject(new Error("Not asked for."));
    const actions = createPptbDataverseActions({ execute: notAsked, create: notAsked, delete: notAsked }, address);
    expect(actions.transact).toBeNull();
});

it("runs an action of Dataverse, and creates and removes a row through PPTB", async () => {
    const asked: unknown[] = [];
    const actions = createPptbDataverseActions(
        {
            execute: (request) => Promise.resolve({ asked: asked.push(request) }),
            create: (table, row) => Promise.resolve({ id: `${table} ${String(row.name)}` }),
            delete: (table, id) => Promise.resolve(void asked.push(`${table} ${id}`)),
            executeTransaction: () => Promise.reject(new Error("Not asked for.")),
        },
        address,
    );
    expect(await actions.create("webresource", { name: "a.svg" })).toBe("webresource a.svg");
    await actions.execute("PublishXml", { ParameterXml: "<x />" });
    await actions.remove("solution", "1");
    expect(asked).toEqual([{ operationName: "PublishXml", operationType: "action", parameters: { ParameterXml: "<x />" } }, "solution 1"]);
});

it("lets PPTB ask where a file shall go", async () => {
    const saved: unknown[] = [];
    await createPptbSaveFile({ saveFile: (path, content) => Promise.resolve(saved.push([path, content]) ? null : null) })("lab-1.xml", "<x />");
    expect(saved).toEqual([["lab-1.xml", "<x />"]]);
});

it("opens an address in the browser of the connection", async () => {
    const opened: string[] = [];
    await createPptbOpenPage({ openInConnectionBrowser: (url) => Promise.resolve(void opened.push(url)) })("https://contoso.example/main.aspx");
    expect(opened).toEqual(["https://contoso.example/main.aspx"]);
});

it("puts a text into the clipboard of PPTB", async () => {
    const copied: string[] = [];
    await createPptbCopyText({ copyToClipboard: (text) => Promise.resolve(void copied.push(text)) })("When does it show?");
    expect(copied).toEqual(["When does it show?"]);
});

it("keeps the history in the settings PPTB has for the tool", async () => {
    const kept = new Map<string, unknown>();
    const store = createPptbLocalStore({ get: (key) => Promise.resolve(kept.get(key)), set: (key, value) => Promise.resolve(void kept.set(key, value)) });
    expect(await store.get("history|x")).toBeUndefined();
    await store.set("history|x", [1]);
    expect(await store.get("history|x")).toEqual([1]);
});

it("takes over the look of PPTB, calling it on its host", async () => {
    const utils = {
        look: "dark" as const,
        getCurrentTheme() {
            return Promise.resolve(this.look);
        },
    };
    expect(await createPptbLook(utils)()).toBe("dark");
});

/** What PPTB says when Node could not connect to any address of the environment. Nothing was sent then. */
const unreached = (channel: string) => new Error(`Error invoking remote method 'dataverse.${channel}': Error: Dataverse ${channel} failed: Request failed: `);

/** A host method that fails `times` times with the given error, and answers then. */
function failing<T>(times: number, error: Error, answer: T) {
    let calls = 0;
    return { calls: () => calls, send: () => (++calls <= times ? Promise.reject(error) : Promise.resolve(answer)) };
}

/** Runs the work with the pauses skipped, and tells how it ended. */
async function skippingPauses<T>(work: () => Promise<T>): Promise<PromiseSettledResult<T>> {
    vi.useFakeTimers();
    try {
        const [ended] = await Promise.all([Promise.allSettled([work()]), vi.runAllTimersAsync()]);
        return ended[0];
    } finally {
        vi.useRealTimers();
    }
}

it("asks again when PPTB could not connect to the environment", async () => {
    const answer = { value: [] };
    const { send, calls } = failing(2, unreached("queryData"), answer);
    const ended = await skippingPauses(() => createPptbDataverseClient({ queryData: send }, address).getJson("solutions"));
    expect(ended).toEqual({ status: "fulfilled", value: answer });
    expect(calls()).toBe(3);
});

it("gives up after the third time, with the error of PPTB", async () => {
    const error = unreached("queryData");
    const { send, calls } = failing(Infinity, error, { value: [] });
    const ended = await skippingPauses(() => createPptbDataverseClient({ queryData: send }, address).getJson("solutions"));
    expect(ended).toEqual({ status: "rejected", reason: error });
    expect(calls()).toBe(3);
});

it.each([
    "Dataverse queryData failed: 0x80040217: Entity 'contact' With Id = 1 Does Not Exist",
    // Node names what went wrong, so the request may have arrived.
    "Dataverse queryData failed: Request failed: read ECONNRESET",
    // Dataverse has answered: a plug-in ended its own message with these words.
    "Dataverse queryData failed: 0x80040265: Request failed: ",
])("does not ask again after: %s", async (message) => {
    const { send, calls } = failing(1, new Error(message), { value: [] });
    const ended = await skippingPauses(() => createPptbDataverseClient({ queryData: send }, address).getJson("solutions"));
    expect(ended.status).toBe("rejected");
    expect(calls()).toBe(1);
});

it("asks again in a call of an AI, where PPTB hands the error over as it is", async () => {
    const answer = { value: [] };
    const { send, calls } = failing(1, new Error("Request failed: "), answer);
    const ended = await skippingPauses(() => createPptbDataverseClient({ queryData: send }, address).getJson("solutions"));
    expect(ended).toEqual({ status: "fulfilled", value: answer });
    expect(calls()).toBe(2);
});

it("does not send a change again when the window has got another environment in between", async () => {
    let now = "https://contoso.example";
    const execute = failing(1, unreached("execute"), {});
    const send = () => {
        const answer = execute.send();
        now = "https://production.example";
        return answer;
    };
    const notAsked = () => Promise.reject(new Error("Not asked for."));
    const actions = createPptbDataverseActions({ execute: send, create: notAsked, delete: notAsked }, () => Promise.resolve(now));
    const ended = await skippingPauses(() => actions.execute("PublishXml", {}));
    expect(ended).toMatchObject({ status: "rejected", reason: { problem: "otherEnvironment" } });
    expect(execute.calls()).toBe(1);
});

it("does not read again when the window has got another environment in between", async () => {
    let now = "https://contoso.example";
    const read = failing(1, unreached("queryData"), { value: [] });
    const send = () => {
        const answer = read.send();
        now = "https://production.example";
        return answer;
    };
    const client = createPptbDataverseClient({ queryData: send }, () => Promise.resolve(now));
    const ended = await skippingPauses(() => client.getJson("solutions"));
    expect(ended).toMatchObject({ status: "rejected", reason: { problem: "otherEnvironment" } });
    expect(read.calls()).toBe(1);
});

it("sends a change again when it never left the computer", async () => {
    const create = failing(1, unreached("create"), { id: "new" });
    const execute = failing(1, unreached("execute"), {});
    const remove = failing(1, unreached("delete"), undefined);
    const transaction = failing(1, unreached("executeTransaction"), [{ status: 204 } as DataverseAPI.BatchResult]);
    const actions = createPptbDataverseActions(
        { create: create.send, execute: execute.send, delete: remove.send, executeTransaction: transaction.send },
        address,
    );
    const ended = await skippingPauses(async () => {
        await actions.execute("PublishXml", {});
        await actions.remove("solution", "1");
        await actions.transact!([{ method: "DELETE", url: "appactions(3)" }]);
        return actions.create("webresource", {});
    });
    expect(ended).toEqual({ status: "fulfilled", value: "new" });
    expect([create, execute, remove, transaction].map((each) => each.calls())).toEqual([2, 2, 2, 2]);
});
