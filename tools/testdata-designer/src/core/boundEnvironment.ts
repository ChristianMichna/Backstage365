/**
 * The ToolBox can give an open window another connection at any time, without asking the tool. What was planned and confirmed for one
 * environment must never be read from or written to another one, so the window belongs to the environment it was opened for. This sits
 * directly on the host, below the governor: a request that has waited there is checked when it is sent, not when it was asked for.
 */
import { aroundWriter } from "./aroundWriter";
import type { DataverseClient, DataverseWriter, EnvironmentInfo } from "./ports";

/** One text for one environment: connections write the same address with other upper and lower case or with a slash at the end. */
export const environmentKey = (url: string) => url.trim().toLowerCase().replace(/\/+$/, "");

/** The window has another connection now than the one it was opened for, so the request was not sent. */
class OtherEnvironmentError extends Error {}

/**
 * The host for the first environment it names. Every request looks first whether that one is still connected and rejects when it is not;
 * so does `getEnvironment`. `message` says so to the user, with the names of both connections (null: none now).
 */
export function bindToEnvironment(
    client: DataverseClient,
    writer: DataverseWriter,
    message: (opened: string, now: string | null) => string,
): { client: DataverseClient; writer: DataverseWriter } {
    let opened: EnvironmentInfo | null = null;
    const check = async () => {
        const now = await client.getEnvironment();
        opened ??= now;
        // A connection can get another name or stage and still be the same environment.
        if (opened && (!now || environmentKey(now.url) !== environmentKey(opened.url)))
            throw new OtherEnvironmentError(message(opened.name, now?.name ?? null));
        return now;
    };
    return {
        client: {
            getEnvironment: check,
            async getJson(url) {
                await check();
                return client.getJson(url);
            },
        },
        writer: aroundWriter(writer, async (send) => {
            await check();
            return send();
        }),
    };
}

/**
 * For work of many requests: sends each one, and the first that is refused because of the connection aborts the work with the refusal as the
 * reason (see `movedReason`). So the rest is not even tried, and what was done until then stays known.
 */
export const abortWhenMoved =
    (work: AbortController) =>
    async <T>(send: () => Promise<T>): Promise<T> => {
        try {
            return await send();
        } catch (error) {
            if (error instanceof OtherEnvironmentError) work.abort(error);
            throw error;
        }
    };

/** What to tell the user when `abortWhenMoved` has aborted the work; null when it has not. */
export const movedReason = ({ reason }: AbortSignal): string | null => (reason instanceof OtherEnvironmentError ? reason.message : null);
