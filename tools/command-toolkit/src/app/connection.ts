import { ProblemError } from "../core/errors";
import type { Environment } from "../core/ports";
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
 * `send`, which looks first whether PPTB is still connected with the environment the window was opened for. For each request of work that takes several:
 * PPTB may give the window another connection between any two of them.
 */
export const onlyThere =
    <A extends unknown[], T>(check: () => Promise<unknown>, send: (...args: A) => Promise<T>) =>
    async (...args: A): Promise<T> => {
        await check();
        return send(...args);
    };

/** The environment the window was opened for, as long as PPTB is connected with it. Null when nobody knew it at the start. Rejects when it is another one now. */
export function connectionOf(host: { loadEnvironment: () => Promise<Environment | null> }, timeLimitMs: number): () => Promise<Environment | null> {
    const opened = within(timeLimitMs, host.loadEnvironment()).catch(() => null);
    return async () => {
        const first = await opened;
        return first && checkConnection(host, timeLimitMs, first);
    };
}
