/**
 * Business units: plans use the ones of the environment. New ones are a setting for users who know what they do, and the cleanup
 * removes them again, although Dataverse deletes a business unit only when it is disabled.
 */
import { describe, expect, it } from "vitest";
import { createFakeDataverseClient } from "../../src/adapters/fake/fakeDataverseClient";
import { createFakeDataverseWriter } from "../../src/adapters/fake/fakeDataverseWriter";
import { createCleanupStore } from "../../src/app/cleanupStore";
import { createPlanStore } from "../../src/app/planStore";
import { createRunStore } from "../../src/app/runStore";
import { createTableDetails } from "../../src/app/tableDetails";
import { cleanupQueries, validateScenario } from "../../src/core/plan";
import { en } from "../../src/ui/i18n/en";
import { memoryClipboard } from "../support/memoryClipboard";
import { deleteLastRun } from "../support/deleteLastRun";
import { memoryFiles } from "../support/memoryFiles";

const NORTH = "00000000-0000-4000-8000-0000000000a7";

function setup(createBusinessUnits: boolean) {
    const writer = createFakeDataverseWriter();
    const client = createFakeDataverseClient(undefined, writer);
    const plan = createPlanStore(createTableDetails(client), memoryFiles().files, en.defaults, { createBusinessUnits });
    const run = createRunStore(writer, plan, undefined, client);
    const cleanup = createCleanupStore(writer, client, run);
    const node = (id: string) => plan.getState().scenario.nodes.find((n) => n.id === id);
    const problems = () => {
        const { scenario, tables, rules } = plan.getState();
        return validateScenario(scenario, tables, [], rules).map((i) => [i.nodeId, i.code]);
    };
    return { writer, plan, run, cleanup, node, problems };
}

/** A team in a new business unit, which is below another new one. */
async function ranUnits() {
    const all = setup(true);
    const { plan, run } = all;
    await plan.getState().addTable("team");
    await plan.getState().connectNew("n1", "businessunitid", "businessunit");
    await plan.getState().connectNew("n2", "parentbusinessunitid", "businessunit");
    await run.getState().start();
    expect([...all.writer.records.values()].map((r) => r.table)).toEqual(["businessunit", "businessunit", "team"]);
    return all;
}

describe("a business unit on a plan", () => {
    it("is one that exists, found by its name, and the card is selected to say which", async () => {
        const { writer, plan, run, node, problems } = setup(false);
        await plan.getState().addTable("team");
        await plan.getState().connectNew("n1", "businessunitid", "businessunit");
        expect(node("n2")?.existing).toEqual({ column: "name", value: null });
        expect(plan.getState().selected).toBe("n2");
        expect(problems()).toEqual([["n2", "existing-incomplete"]]);

        plan.getState().setExisting("n2", "name", "Contoso Nord");
        expect(problems()).toEqual([]);
        await run.getState().start();
        expect(writer.requests.map((r) => r.table)).toEqual(["team"]);
        expect(writer.requests[0]?.values).toMatchObject({ "businessunitid@odata.bind": `/businessunits(${NORTH})` });
    });

    it("is not taken when it is disabled, because Dataverse assigns nothing to it", async () => {
        const { writer, plan, run } = setup(false);
        await plan.getState().addTable("team");
        await plan.getState().connectNew("n1", "businessunitid", "businessunit");
        plan.getState().setExisting("n2", "name", "Contoso Alt");
        await run.getState().start();
        expect(run.getState().failures).toMatchObject([
            { message: "No businessunit record with name = Contoso Alt found. Disabled business units are left out." },
        ]);
        expect(writer.requests).toEqual([]);
    });

    it("cannot become a new one while the setting is off, and can once it is on", async () => {
        const { plan, node } = setup(false);
        await plan.getState().addTable("businessunit");
        plan.getState().useExisting("n1", false);
        expect(node("n1")?.existing).toBeDefined();
        plan.getState().setRules({ createBusinessUnits: true });
        plan.getState().useExisting("n1", false);
        expect(node("n1")?.existing).toBeUndefined();
    });

    it("is a problem in a plan that would create one, until the setting allows it", async () => {
        const { plan, problems } = setup(true);
        await plan.getState().addTable("businessunit");
        expect(problems()).toEqual([]);
        expect(await plan.getState().exportCode("typescript", memoryClipboard().clipboard)).toBe(true);
        plan.getState().setRules({ createBusinessUnits: false });
        expect(problems()).toEqual([["n1", "only-existing"]]);
        expect(await plan.getState().exportCode("typescript", memoryClipboard().clipboard)).toBe(false);
    });
});

describe("cleaning up business units a run created", () => {
    it("disables and deletes them, the lower one first", async () => {
        const { writer, run, cleanup } = await ranUnits();
        await deleteLastRun(cleanup, run);
        expect(cleanup.getState().deleting).toMatchObject({ status: "finished", result: { deleted: 3, failed: [] } });
        expect(writer.records.size).toBe(0);
    });

    it("disables the ones of the run before a bulk-delete job is created, also when the setting is off again", async () => {
        const { writer, plan, run, cleanup } = await ranUnits();
        await writer.create("businessunit", { name: "TDG-ZZZZZ-Anderer Lauf", "parentbusinessunitid@odata.bind": `/businessunits(${NORTH})` });
        plan.getState().setRules({ createBusinessUnits: false });
        const { ran, runId } = run.getState();
        if (!ran) throw new Error("no run");
        await cleanup.getState().createBulkDeleteJob(cleanupQueries(ran.scenario, ran.tables, runId), runId);
        expect(cleanup.getState().job.status).toBe("created");
        const units = writer.rows("businessunit").map((r) => [String(r.name).startsWith(`TDG-${runId ?? ""}-`), r.isdisabled === true]);
        expect(units).toEqual([
            [true, true],
            [true, true],
            [false, false],
        ]);
    });

    it("creates no job when a business unit cannot be disabled, because it would stay", async () => {
        const { writer, run, cleanup } = await ranUnits();
        const { ran, runId } = run.getState();
        if (!ran) throw new Error("no run");
        writer.failNext("businessunit", "Missing prvWriteBusinessUnit privilege.", "update");
        await cleanup.getState().createBulkDeleteJob(cleanupQueries(ran.scenario, ran.tables, runId), runId);
        expect(cleanup.getState().job).toMatchObject({ status: "failed", error: "Missing prvWriteBusinessUnit privilege." });
        expect(writer.bulkDeleteJobs).toEqual([]);
    });
});
