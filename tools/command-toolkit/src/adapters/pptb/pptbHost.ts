/** The tool inside the Power Platform ToolBox. The host signs in and attaches the token; the tool never sees it. */
import type {
    CopyText,
    DataverseClient,
    DataverseRemover,
    DataverseRows,
    DataverseWriter,
    Environment,
    LocalStore,
    OpenPage,
    SaveFile,
} from "../../core/ports";
import { ProblemError } from "../../core/errors";
import { sendAgain } from "./sendAgain";

/** True when the tool runs inside PPTB. */
export const hasPptbHost = () => "dataverseAPI" in window && "toolboxAPI" in window;

/** `queryData` takes a URL relative to /api/data/v9.x/, which is what the core builds, and returns the answer as it is. */
export const createPptbDataverseClient = (dataverse: Pick<DataverseAPI.API, "queryData">): DataverseClient => ({
    getJson: (relativeUrl) => sendAgain(() => dataverse.queryData(relativeUrl)),
});

/** @param loadAddress The address of the environment. */
export const createPptbDataverseActions = (
    dataverse: Pick<DataverseAPI.API, "execute" | "create" | "delete"> & Partial<Pick<DataverseAPI.API, "executeTransaction">>,
    loadAddress: () => Promise<string | undefined>,
): DataverseWriter & DataverseRows & DataverseRemover => {
    // PPTB sends each try to the connection it has then. A further one must not reach an environment the window has got in between.
    const writeTo = <T>(address: string | undefined, send: () => Promise<T>) =>
        sendAgain(send, async () => {
            const now = await loadAddress();
            if (now !== address)
                throw new ProblemError(
                    "otherEnvironment",
                    `Connected with ${now ?? "nothing"}. The change was meant for ${address ?? "an unknown environment"}.`,
                );
        });
    const write = async <T>(send: () => Promise<T>) => writeTo(await loadAddress(), send);
    // The extension for VS Code has no transactions.
    const transact: DataverseRows["transact"] = dataverse.executeTransaction
        ? async (requests) => {
              const address = await loadAddress();
              if (!address) throw new Error("The ToolBox is not connected to an environment.");
              // Dataverse takes the address of a row in a body only as a whole.
              const whole = (body: Record<string, unknown>) =>
                  "@odata.id" in body ? { ...body, "@odata.id": `${address}/api/data/v9.2/${String(body["@odata.id"])}` } : body;
              const sent = requests.map(({ body, ...request }) => ({ ...request, ...(body && { body: whole(body) }) }));
              // Called on its host, which may need it.
              const answers = (await writeTo(address, async () => dataverse.executeTransaction?.(sent))) ?? [];
              // PPTB hands a refusal back like any other answer.
              const refused = answers.find(({ status }) => status >= 400);
              if (refused)
                  throw new Error((refused.body as { error?: { message?: string } } | undefined)?.error?.message ?? `Dataverse answers ${refused.status}.`);
          }
        : null;
    return {
        execute: (operationName, parameters) => write(() => dataverse.execute({ operationName, operationType: "action", parameters })),
        create: async (table, row) => (await write(() => dataverse.create(table, row))).id,
        remove: (table, id) => write(() => dataverse.delete(table, id)),
        transact,
    };
};

/** PPTB keeps the settings of each tool on the user's computer. */
export const createPptbLocalStore = (settings: Pick<ToolBoxAPI.SettingsAPI, "get" | "set">): LocalStore => ({
    get: (key) => settings.get(key) as Promise<unknown>,
    set: (key, value) => settings.set(key, value),
});

/** PPTB asks the user where to. */
export const createPptbSaveFile =
    (files: Pick<ToolBoxAPI.FileSystemAPI, "saveFile">): SaveFile =>
    (name, content) =>
        files.saveFile(name, content);

/** Works where the page itself may not touch the clipboard. */
export const createPptbCopyText =
    (utils: Pick<ToolBoxAPI.UtilsAPI, "copyToClipboard">): CopyText =>
    (text) =>
        utils.copyToClipboard(text);

/** PPTB opens the browser, and the profile in it, that belongs to the connection. */
export const createPptbOpenPage =
    (utils: Pick<ToolBoxAPI.UtilsAPI, "openInConnectionBrowser">): OpenPage =>
    (url) =>
        utils.openInConnectionBrowser(url);

/** The look the user has chosen for the ToolBox. */
export const createPptbLook = (utils: Pick<ToolBoxAPI.UtilsAPI, "getCurrentTheme">) => () => utils.getCurrentTheme();

export async function pptbEnvironment(connections: Pick<ToolBoxAPI.ConnectionsAPI, "getActiveConnection">): Promise<Environment | null> {
    const connection = await connections.getActiveConnection();
    return connection && { name: connection.name, url: connection.url.replace(/\/+$/, ""), stage: connection.environment };
}
