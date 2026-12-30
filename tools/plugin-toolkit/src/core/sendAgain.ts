/**
 * PPTB connects with Node, which tries the addresses of a server one after the other. When all of them fail, its error has no message, and PPTB says only
 * "Request failed:". Nothing has left the computer then, so sending it again cannot change anything twice. Most of the time the next try connects.
 * Behind anything else, such as an error code of Dataverse, the same words mean that the request has arrived.
 */
const UNREACHED = /(?:^|Dataverse \w+ failed: )Request failed:\s*$/;
const PAUSES_MS = [500, 2000];

export async function sendAgain<T>(send: () => Promise<T>): Promise<T> {
    for (const pause of PAUSES_MS) {
        try {
            return await send();
        } catch (error) {
            if (!(error instanceof Error && UNREACHED.test(error.message))) throw error;
            await new Promise((resolve) => setTimeout(resolve, pause));
        }
    }
    return send();
}
