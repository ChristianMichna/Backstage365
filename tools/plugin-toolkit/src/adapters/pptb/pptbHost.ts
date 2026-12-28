/** The tool inside the Power Platform ToolBox. The host signs in and attaches the token; the tool never sees it. */
import type { CopyText, DataverseActions, DataverseClient, Environment, LocalStore, OpenPage, ProjectFiles } from "../../core/ports";

/** True when the tool runs inside PPTB. */
export const hasPptbHost = () => "dataverseAPI" in window && "toolboxAPI" in window;

/**
 * `queryData` takes an address relative to /api/data/v9.x/, which is what the core builds, and returns the answer as it is. PPTB asks for the names
 * behind ids itself. With a header of our own it would first ask the user, and refuse a run without a window.
 */
export const createPptbDataverseClient = (dataverse: Pick<DataverseAPI.API, "queryData">): DataverseClient => ({
    getJson: (relativeUrl) => dataverse.queryData(relativeUrl),
});

export const createPptbDataverseActions = (dataverse: Pick<DataverseAPI.API, "execute" | "update" | "delete">): DataverseActions => ({
    execute: (operationName, parameters) => dataverse.execute({ operationName, operationType: "action", parameters }),
    update: (table, id, columns) => dataverse.update(table, id, columns),
    remove: (table, id) => dataverse.delete(table, id),
});

/** PPTB lets the tool read below the folder the user has chosen, until the window closes. */
export const createPptbProjectFiles = (
    files: Pick<ToolBoxAPI.FileSystemAPI, "selectPath" | "readDirectory" | "readBinary" | "readText" | "stat">,
): ProjectFiles => ({
    chooseFolder: (suggested) => files.selectPath({ type: "folder", ...(suggested && { defaultPath: suggested }) }),
    list: async (folder) => (await files.readDirectory(folder)).map(({ name, type }) => ({ name, isFolder: type === "directory" })),
    readBytes: async (path) => new Uint8Array(await files.readBinary(path)),
    readText: (path) => files.readText(path),
    changedAt: async (path) => Date.parse((await files.stat(path)).mtime),
});

/** PPTB keeps the settings of each tool on the user's computer. */
export const createPptbLocalStore = (settings: Pick<ToolBoxAPI.SettingsAPI, "get" | "set">): LocalStore => ({
    get: (key) => settings.get(key) as Promise<unknown>,
    set: (key, value) => settings.set(key, value),
});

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
    return connection && { id: `${connection.id} ${connection.url}`, address: connection.url, name: connection.name, stage: connection.environment };
}

export const onPptbConnectionChange =
    (events: Pick<ToolBoxAPI.EventsAPI, "on">) =>
    (listener: () => void): (() => void) => {
        let isWanted = true;
        events.on((_event, { event }) => {
            if (isWanted && event === "connection:updated") listener();
        });
        // `events.off` of PPTB 1.2.9 does not find the listener again.
        return () => (isWanted = false);
    };
