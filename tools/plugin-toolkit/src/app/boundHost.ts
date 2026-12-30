/**
 * PPTB lets the user give the open window another connection at any time, or call the one it has "Production". What was
 * asked for one environment must never change another one.
 */
import { ProblemError } from "../core/errors";
import type { Environment } from "../core/ports";
import { sendAgain } from "../core/sendAgain";
import type { WorkspaceHost } from "./workspaceStore";

/** The host for the environment that is there when it is loaded. It asks and changes nothing in any other one, and says so once PPTB tells of it. */
export function bindToEnvironment(host: WorkspaceHost): WorkspaceHost {
    let bound: Environment | null = null;
    const isThere = async () => JSON.stringify(await host.loadEnvironment()) === JSON.stringify(bound);
    const check = async () => {
        if (!(await isThere())) throw new ProblemError("moved", "The window has another connection now.");
    };
    // Every try looks first, so that a second one cannot reach another environment either.
    const send = <T>(request: () => Promise<T>) =>
        sendAgain(async () => {
            await check();
            return request();
        });
    return {
        ...host,
        loadEnvironment: async () => (bound = await host.loadEnvironment()),
        // PPTB also tells of new tokens and of other connections.
        onConnectionChange: (listener) => host.onConnectionChange(() => void isThere().then((isSame) => !isSame && listener(), listener)),
        client: { getJson: (url) => send(() => host.client.getJson(url)) },
        actions: {
            execute: (...call) => send(() => host.actions.execute(...call)),
            update: (...call) => send(() => host.actions.update(...call)),
            remove: (...call) => send(() => host.actions.remove(...call)),
        },
    };
}
