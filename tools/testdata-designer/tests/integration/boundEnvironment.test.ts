/**
 * The ToolBox can give the open window another connection at any time. What was planned and confirmed for one environment must never be
 * written to another one: not at the start, not in the middle of a run, not when a run goes on and not by a cleanup.
 */
import { describe, expect, it } from "vitest";
import { createCleanupStore } from "../../src/app/cleanupStore";
import { createExplorerStore } from "../../src/app/explorerStore";
import { createPlanStore } from "../../src/app/planStore";
import { createRunStore } from "../../src/app/runStore";
import { createTableDetails } from "../../src/app/tableDetails";
import { aroundWriter } from "../../src/core/aroundWriter";
import { createGovernor } from "../../src/core/governor";
import type { DataverseWriter } from "../../src/core/ports";
import { en } from "../../src/ui/i18n/en";
import { cleanupQueries } from "../../src/core/plan";
import { deleteLastRun } from "../support/deleteLastRun";
import { memoryFiles } from "../support/memoryFiles";
import { singlesOnly } from "../support/singlesOnly";
import { DEV, PROD, switchableHost } from "../support/switchableHost";

const now = new Date("2026-12-17T10:00:00Z");
const REFUSAL = "Opened for Contoso DEV (Demo), connected to Contoso PROD.";

/** A plan of `count` contacts in a window that was opened for DEV. `after` calls `then` once that many requests were answered. */
async function setup(count = 3, { batches = true }: { batches?: boolean } = {}) {
    let countdown = Infinity;
    let then = () => {};
    const host = switchableHost({
        use: (writer) =>
            aroundWriter(batches ? writer : singlesOnly(writer), async (send) => {
                const answer = await send();
                if (--countdown === 0) then();
                return answer;
            }),
    });
    const { client, writer } = host;
    const explorer = createExplorerStore(client);
    await explorer.getState().load();
    const plan = createPlanStore(createTableDetails(client), memoryFiles().files, en.defaults);
    await plan.getState().addTable("contact");
    plan.getState().setCount("n1", count);
    const run = createRunStore(writer, plan, () => now, client);
    const cleanup = createCleanupStore(writer, client, run, () => now);
    const start = () => run.getState().start({ environmentUrl: DEV.url });
    const after = (requests: number, what: () => void) => {
        countdown = requests;
        then = what;
    };
    return { ...host, explorer, plan, run, cleanup, start, after };
}

describe("a run after the ToolBox has switched the connection", () => {
    it("does not begin and names both environments, and starts once the first one is connected again", async () => {
        const { connect, run, start, written } = await setup();
        connect(PROD);
        await start();
        expect(written.requests).toEqual([]);
        expect(run.getState()).toMatchObject({ status: "idle", refusal: REFUSAL, runId: null });

        connect(DEV);
        await start();
        expect(run.getState()).toMatchObject({ refusal: null, error: null, created: 3 });
    });

    it("leaves an interrupted run as it is when a new one is refused: it can still go on and be deleted", async () => {
        const { connect, run, start, cleanup, written } = await setup();
        written.failNext("contact", "Ein Plug-in hat abgelehnt.");
        await start();
        const { runId, records, failures } = run.getState();
        connect(PROD);
        await start();
        expect(run.getState()).toMatchObject({ refusal: REFUSAL, runId, records, failures, error: null, resumable: true });

        connect(DEV);
        await run.getState().resume();
        expect(run.getState()).toMatchObject({ runId, refusal: null, created: 3 });
        await deleteLastRun(cleanup, run);
        expect(written.records.size).toBe(0);
    });

    it("starts once when it is asked to twice during the check of the connection", async () => {
        const { start, run, written } = await setup();
        await Promise.all([start(), start()]);
        expect(run.getState()).toMatchObject({ status: "finished", created: 3 });
        expect(written.records.size).toBe(3);
    });

    it("does not go on when the records are deleted during the check of the connection", async () => {
        const { client, writer, plan, written } = await setup();
        let slow = Promise.resolve();
        const run = createRunStore(writer, plan, () => now, { ...client, getEnvironment: () => slow.then(() => client.getEnvironment()) });
        written.failNext("contact", "Ein Plug-in hat abgelehnt.");
        await run.getState().start();
        slow = deleteLastRun(
            createCleanupStore(writer, client, run, () => now),
            run,
        );
        await run.getState().resume();
        expect(written.records.size).toBe(0);
        expect(run.getState()).toMatchObject({ status: "finished", recordsGone: true });
    });

    it("stops with the reason when the connection changes while existing records are looked up", async () => {
        const { connect, plan, run, start, written } = await setup();
        await plan.getState().addTable("account");
        plan.getState().useExisting("n2", true);
        plan.getState().setExisting("n2", "name", "Contoso");
        plan.getState().connect("n1", "parentcustomerid", "n2");
        run.subscribe(({ status }) => status === "running" && connect(PROD));
        await start();
        expect(run.getState().error).toBe(REFUSAL);
        expect(written.requests).toEqual([]);
    });

    it("writes nothing when there is no connection any more", async () => {
        const { connect, run, start, written } = await setup();
        connect(null);
        await start();
        expect(written.requests).toEqual([]);
        expect(run.getState().refusal).toBe("Opened for Contoso DEV (Demo), connected to nothing.");
    });

    it.each([{ batches: true }, { batches: false }])(
        "stops in the middle, knows what it has created, and goes on later without a second record (%o)",
        async ({ batches }) => {
            const { connect, after, run, start, written } = await setup(450, { batches });
            after(2, () => connect(PROD));
            await start();
            const created = written.records.size;
            expect(created).toBeGreaterThan(0);
            expect(created).toBeLessThan(450);
            expect(run.getState()).toMatchObject({ status: "finished", error: REFUSAL, created, resumable: true });

            connect(DEV);
            await run.getState().resume();
            expect(run.getState()).toMatchObject({ error: null, created: 450, failures: [], resumable: false });
            expect(written.records.size).toBe(450);
        },
    );

    it("does not go on in the other environment, and keeps the run as it was", async () => {
        const { connect, run, start, written } = await setup();
        written.failNext("contact", "Ein Plug-in hat abgelehnt.");
        await start();
        const { failures, records } = run.getState();
        const requests = written.requests.length;
        connect(PROD);
        await run.getState().resume();
        expect(written.requests).toHaveLength(requests);
        expect(run.getState()).toMatchObject({ status: "finished", refusal: REFUSAL, records, failures, resumable: true });
    });

    it.each([
        ["waited for Dataverse", Object.assign(new Error("Too many requests"), { status: 429 })],
        ["PPTB could not send", new Error("Request failed: ")],
    ])("sends nothing to the other environment that %s while the connection changed", async (_, error) => {
        const failingOnce = (writer: DataverseWriter) => {
            let failed = false;
            return aroundWriter(writer, (send) => {
                if (failed) return send();
                failed = true;
                return Promise.reject(error);
            });
        };
        const { client, writer, connect, written } = switchableHost({ use: failingOnce });
        await client.getEnvironment();
        let time = 0;
        const governor = createGovernor({
            now: () => time,
            random: () => 0,
            // The user picks another connection while the tool waits to send the request again.
            sleep: (ms) => {
                time += ms;
                connect(PROD);
                return Promise.resolve();
            },
        });
        await expect(governor.writer(writer).create("contact", { lastname: "TDG-A" })).rejects.toThrow(REFUSAL);
        expect(written.requests).toEqual([]);
    });
});

describe("a cleanup after the ToolBox has switched the connection", () => {
    it("deletes nothing, and can be done once the first environment is connected again", async () => {
        const { connect, start, cleanup, written, run } = await setup();
        written.failNext("contact", "Ein Plug-in hat abgelehnt.");
        await start();
        connect(PROD);
        await deleteLastRun(cleanup, run);
        expect(written.records.size).toBe(2);
        expect(cleanup.getState().deleting).toMatchObject({ status: "failed", error: REFUSAL });
        // Nothing is gone, so the run can still go on.
        expect(run.getState()).toMatchObject({ resumable: true, recordsGone: false });

        connect(DEV);
        await deleteLastRun(cleanup, run);
        expect(written.records.size).toBe(0);
    });

    it("stops in the middle, and deletes the rest later", async () => {
        const { connect, after, start, run, cleanup, written } = await setup(30);
        await start();
        after(5, () => connect(PROD));
        await deleteLastRun(cleanup, run);
        const left = written.records.size;
        expect(left).toBeGreaterThan(20);
        const { deleting } = cleanup.getState();
        if (deleting.status !== "finished") throw new Error(`deleting is ${deleting.status}`);
        expect(deleting.result).toMatchObject({ aborted: true, deleted: 30 - left });
        expect(deleting.refusal).toBe(REFUSAL);

        connect(DEV);
        await deleteLastRun(cleanup, run);
        expect(written.records.size).toBe(0);
    });

    it("leaves the records alone when a run begins during the check of the connection", async () => {
        const { client, writer, start, run, written } = await setup();
        await start();
        const slowCheck = { ...client, getEnvironment: () => start().then(() => client.getEnvironment()) };
        const cleanup = createCleanupStore(writer, slowCheck, run, () => now);
        await deleteLastRun(cleanup, run);
        expect(cleanup.getState().deleting).toEqual({ status: "idle" });
        expect(run.getState()).toMatchObject({ created: 3, recordsGone: false });
        expect(written.records.size).toBe(6);
    });

    it("creates no bulk-delete job", async () => {
        const { connect, start, run, cleanup, written } = await setup();
        await start();
        const { ran, runId } = run.getState();
        if (!ran) throw new Error("nothing ran");
        connect(PROD);
        await cleanup.getState().createBulkDeleteJob(cleanupQueries(ran.scenario, ran.tables, runId), runId);
        expect(written.bulkDeleteJobs).toEqual([]);
        expect(cleanup.getState().job).toMatchObject({ status: "failed", error: REFUSAL });
    });
});

describe("reading after the ToolBox has switched the connection", () => {
    it("does not mix tables of another environment into the window", async () => {
        const { connect, explorer } = await setup();
        connect(PROD);
        await explorer.getState().load();
        expect(explorer.getState()).toMatchObject({ status: "error", error: REFUSAL, environment: DEV });
        connect(DEV);
        await explorer.getState().load();
        expect(explorer.getState().status).toBe("ready");
    });

    it("takes the first connection a window gets that was opened without one", async () => {
        const { client, connect } = switchableHost();
        connect(null);
        expect(await client.getEnvironment()).toBeNull();
        connect(PROD);
        expect(await client.getEnvironment()).toEqual(PROD);
        connect(DEV);
        await expect(client.getJson("contacts")).rejects.toThrow("Opened for Contoso PROD, connected to Contoso DEV (Demo).");
    });

    it("goes on with another connection to the same environment", async () => {
        const { connect, run, start } = await setup();
        connect({ name: "Contoso Sandbox", url: "https://Contoso-DEV.crm4.dynamics.com/", stage: "Test" });
        await start();
        expect(run.getState()).toMatchObject({ error: null, created: 3 });
    });
});
