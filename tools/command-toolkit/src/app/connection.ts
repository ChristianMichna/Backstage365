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
 * `host`, whose every method looks first whether PPTB is still connected with the environment the window was opened for. For work of several steps:
 * PPTB may give the window another connection between any two of them.
 */
export function onlyThere<T extends object>(host: T, check: () => Promise<unknown>): T {
    const methods = host as Record<string, ((...args: unknown[]) => unknown) | null>;
    const checked = Object.keys(methods).map((name) => [
        name,
        // A host without transactions has null there.
        methods[name] &&
            (async (...args: unknown[]) => {
                await check();
                return methods[name]?.(...args);
            }),
    ]);
    return Object.fromEntries(checked) as T;
}

/** The environment the window was opened for, as long as PPTB is connected with it. Null when nobody knew it at the start. Rejects when it is another one now. */
export function connectionOf(host: { loadEnvironment: () => Promise<Environment | null> }, timeLimitMs: number): () => Promise<Environment | null> {
    const opened = within(timeLimitMs, host.loadEnvironment()).catch(() => null);
    return async () => {
        const first = await opened;
        return first && checkConnection(host, timeLimitMs, first);
    };
}
