import { createFakeDataverseClient } from "../../src/adapters/fake/fakeDataverseClient";
import { createFakeDataverseWriter, type FakeDataverseWriter } from "../../src/adapters/fake/fakeDataverseWriter";
import { demoEnvironment } from "../../src/adapters/fake/fixtures/demoEnvironment";
import { bindToEnvironment } from "../../src/core/boundEnvironment";
import type { DataverseClient, DataverseWriter, EnvironmentInfo } from "../../src/core/ports";

/** The environment of the fakes: the one the window is opened for. */
export const DEV = demoEnvironment.environment as EnvironmentInfo;
export const PROD: EnvironmentInfo = { name: "Contoso PROD", url: "https://contoso.crm4.dynamics.com" };

/**
 * The fake environment behind a ToolBox that can give the open window another connection, bound like in src/main.tsx. `use` changes the writer
 * below the binding, for example to one that cannot send batches. `message` is the text of a refusal.
 */
export function switchableHost({
    use = (writer) => writer,
    message = (opened, now) => `Opened for ${opened}, connected to ${now ?? "nothing"}.`,
}: { use?: (writer: FakeDataverseWriter) => DataverseWriter; message?: (opened: string, now: string | null) => string } = {}) {
    let connected: EnvironmentInfo | null = DEV;
    const fake = createFakeDataverseClient();
    const host: DataverseClient = { ...fake, getEnvironment: () => Promise.resolve(connected) };
    const written = createFakeDataverseWriter();
    return { ...bindToEnvironment(host, use(written), message), written, connect: (environment: EnvironmentInfo | null) => (connected = environment) };
}
