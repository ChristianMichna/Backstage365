/**
 * The host objects of an automated run. PPTB loads the headless entry in Node and puts
 * dataverseAPI and toolboxAPI on globalThis for the connection the agent chose; windowed tools
 * find the same objects on window.
 */
import type { DataverseClient, Preferences } from "../../core/ports";
import { createPptbDataverseClient } from "./pptbDataverseClient";
import { createPptbPreferences } from "./pptbPreferences";

interface HeadlessHost {
    dataverseAPI?: DataverseAPI.API;
    toolboxAPI?: ToolBoxAPI.API;
}

export function createHeadlessHost(host: HeadlessHost = globalThis as HeadlessHost): { client: DataverseClient; preferences: Preferences } {
    const { dataverseAPI, toolboxAPI } = host;
    if (!dataverseAPI || !toolboxAPI) throw new Error("Power Platform ToolBox did not provide its APIs to the automated run.");
    return { client: createPptbDataverseClient(dataverseAPI, toolboxAPI), preferences: createPptbPreferences(toolboxAPI.settings) };
}
