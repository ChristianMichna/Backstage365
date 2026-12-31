import { ProblemError } from "../core/errors";
import type { DataverseActions, DataverseClient, DataverseRows, DataverseWriter, Environment } from "../core/ports";
import { within } from "./within";

/** PPTB may be connected with another environment by now than the one the window was opened for. Nothing may be written there. */
export async function checkConnection(
    host: { loadEnvironment: () => Promise<Environment | null> },
    timeLimitMs: number,
    expected: Environment | null | undefined,
): Promise<Environment> {
    const now = await within(timeLimitMs, host.loadEnvironment());
    if (!now || now.url !== expected?.url)
        throw new ProblemError(
            "otherEnvironment",
            `Connected with ${now?.url ?? "nothing"}. The window was opened for ${expected?.url ?? "an unknown environment"}.`,
        );
    return now;
}

/**
 * For work of several requests: PPTB may give the window another connection between any two of them. So each door to Dataverse looks first, before every
 * request, whether PPTB is still connected with the environment the window was opened for.
 */
const there =
    <A extends unknown[], T>(check: () => Promise<unknown>, send: (...args: A) => Promise<T>) =>
    async (...args: A): Promise<T> => {
        await check();
        return send(...args);
    };

export const clientThere = (check: () => Promise<unknown>, client: DataverseClient): DataverseClient => ({
    getJson: there(check, (url) => client.getJson(url)),
});

export const actionsThere = (check: () => Promise<unknown>, actions: DataverseActions): DataverseActions => ({
    execute: there(check, (name, parameters) => actions.execute(name, parameters)),
});

export const writerThere = (check: () => Promise<unknown>, writer: DataverseWriter): DataverseWriter => ({
    ...actionsThere(check, writer),
    create: there(check, (table, row) => writer.create(table, row)),
});

export const rowsThere = (check: () => Promise<unknown>, actions: DataverseActions & DataverseRows): DataverseActions & DataverseRows => ({
    ...actionsThere(check, actions),
    transact: actions.transact && there(check, actions.transact),
});

/** The environment the window was opened for, as long as PPTB is connected with it. Null when nobody knew it at the start. Rejects when it is another one now. */
export function connectionOf(host: { loadEnvironment: () => Promise<Environment | null> }, timeLimitMs: number): () => Promise<Environment | null> {
    const opened = within(timeLimitMs, host.loadEnvironment()).catch(() => null);
    return async () => {
        const first = await opened;
        return first && checkConnection(host, timeLimitMs, first);
    };
}
