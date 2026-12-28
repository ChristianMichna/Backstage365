/**
 * The run store continuing a run: what it keeps between the parts (records that exist but are not in their status yet,
 * links made), where it may continue, and what the run log shows afterwards.
 */
import { describe, expect, it } from "vitest";
import { createFakeDataverseClient } from "../../src/adapters/fake/fakeDataverseClient";
import { createFakeDataverseWriter } from "../../src/adapters/fake/fakeDataverseWriter";
import { createCleanupStore } from "../../src/app/cleanupStore";
import { createPlanStore } from "../../src/app/planStore";
import { createRunLogStore } from "../../src/app/runLogStore";
import { createRunStore, type RunStore } from "../../src/app/runStore";
import { createTableDetails } from "../../src/app/tableDetails";
import { en } from "../../src/ui/i18n/en";
import { deleteLastRun } from "../support/deleteLastRun";
import { memoryFiles } from "../support/memoryFiles";
import { memoryPreferences } from "../support/memoryPreferences";
import { singlesOnly } from "../support/singlesOnly";

const now = new Date("2026-12-17T10:00:00Z");
const ENVIRONMENT = "https://contoso-dev.crm4.dynamics.com";

/** A plan of two contacts, taken to the status inactive when `inactive` is set. */
async function setup(inactive = false) {
    const client = createFakeDataverseClient();
    const writer = createFakeDataverseWriter();
    const plan = createPlanStore(createTableDetails(client), memoryFiles().files, en.defaults);
    await plan.getState().addTable("contact");
    plan.getState().setCount("n1", 2);
    if (inactive) plan.getState().setStatus("n1", { state: 1, reason: 2 });
    const run = createRunStore(singlesOnly(writer), plan, () => now, client);
    return { writer, plan, run, client };
}

/** Continues the run and aborts it as soon as it is under way, before it has sent anything. */
async function resumeAndAbort(run: RunStore) {
    const stop = run.subscribe((state) => {
        if (state.status === "running") queueMicrotask(() => state.abort());
    });
    await run.getState().resume();
    stop();
}

describe("continuing a run in the store", () => {
    it("keeps a record whose status steps failed through a continuation that was aborted, so the next one does not create it again", async () => {
        const { writer, run } = await setup(true);
        writer.failNext("contact", "Ein Plug-in hat abgelehnt.", "update");
        await run.getState().start({ environmentUrl: ENVIRONMENT });
        expect(run.getState()).toMatchObject({ created: 1, resumable: true });

        // The continuation is aborted before it sends anything: it never reports the record again.
        await resumeAndAbort(run);
        expect(run.getState()).toMatchObject({ status: "finished", resumable: true });

        await run.getState().resume();
        expect(writer.records.size).toBe(2);
        expect([...writer.records.values()].map((r) => r.values.statecode)).toEqual([1, 1]);
        expect(run.getState()).toMatchObject({ created: 2, failures: [], resumable: false });
    });

    it("still lists a created record whose status steps failed after a continuation that was aborted, so cleanup deletes it", async () => {
        const { writer, run, client } = await setup(true);
        writer.failNext("contact", "Ein Plug-in hat abgelehnt.", "update");
        await run.getState().start({ environmentUrl: ENVIRONMENT });
        await resumeAndAbort(run);
        // A failure that holds the id of a record that exists: the list for cleanup and the log read it.
        expect(run.getState().failures).toHaveLength(1);
        expect(run.getState().failures[0]).toMatchObject({ outcome: "failed", id: expect.any(String) as string });
        await deleteLastRun(
            createCleanupStore(writer, client, run, () => now),
            run,
        );
        expect(writer.records.size).toBe(0);
    });

    it("adds up what was created, keeps the run id, and leaves nothing to continue", async () => {
        const { writer, run } = await setup();
        writer.failNext("contact", "Ein Plug-in hat abgelehnt.");
        await run.getState().start({ environmentUrl: ENVIRONMENT });
        const runId = run.getState().runId;
        await run.getState().resume();
        expect(run.getState()).toMatchObject({ runId, created: 2, total: 2, failures: [], error: null, resumable: false, result: { created: 2, failed: 0 } });
        const requests = writer.requests.length;
        // A complete run is not continued, and nothing is sent.
        await run.getState().resume();
        expect(writer.requests).toHaveLength(requests);
    });

    it("cannot be continued once records of the run were deleted from the tool", async () => {
        const { writer, run, client } = await setup();
        writer.failNext("contact", "Ein Plug-in hat abgelehnt.");
        await run.getState().start({ environmentUrl: ENVIRONMENT });
        await deleteLastRun(
            createCleanupStore(writer, client, run, () => now),
            run,
        );
        expect(run.getState().resumable).toBe(false);
    });

    it("creates what is missing with the values corrected since, and leaves the records that exist and the counts alone", async () => {
        const { writer, plan, run } = await setup();
        writer.failNext("contact", "Der Vorname ist gesperrt.");
        await run.getState().start({ environmentUrl: ENVIRONMENT });
        plan.getState().setField("n1", "firstname", { kind: "fixed", value: "Hamburg" });
        plan.getState().setCount("n1", 5);
        expect(run.getState().continuation()).toEqual({ corrected: ["n1"], issues: [] });

        await run.getState().resume();
        expect(run.getState()).toMatchObject({ created: 2, total: 2, failures: [] });
        expect([...writer.records.values()].filter((r) => r.values.firstname === "Hamburg")).toHaveLength(1);
    });

    it("takes a record to the status corrected since", async () => {
        const { writer, plan, run } = await setup(true);
        writer.failNext("contact", "Ein Plug-in hat abgelehnt.", "update");
        await run.getState().start({ environmentUrl: ENVIRONMENT });
        plan.getState().setStatus("n1", null);
        await run.getState().resume();
        expect(run.getState()).toMatchObject({ created: 2, failures: [] });
        expect([...writer.records.values()].map((r) => r.values.statecode ?? 0).sort()).toEqual([0, 1]);
    });

    it("finds an existing record that was corrected since", async () => {
        const { writer, plan, run } = await setup();
        await plan.getState().addTable("account");
        plan.getState().connect("n1", "parentcustomerid", "n2");
        plan.getState().useExisting("n2", true);
        plan.getState().setExisting("n2", "name", "Gibt es nicht");
        await run.getState().start({ environmentUrl: ENVIRONMENT });
        expect(writer.records.size).toBe(0);
        plan.getState().setExisting("n2", "name", "Beispiel GmbH");
        await run.getState().resume();
        expect(run.getState()).toMatchObject({ created: 2, failures: [] });
    });

    it("does not go on while a corrected card has a problem", async () => {
        const { writer, plan, run } = await setup();
        writer.failNext("contact", "Ein Plug-in hat abgelehnt.");
        await run.getState().start({ environmentUrl: ENVIRONMENT });
        plan.getState().setField("n1", "lastname", { kind: "fixed", value: "x".repeat(50) });
        expect(run.getState().continuation()).toEqual({ corrected: ["n1"], issues: [{ nodeId: "n1", code: "prefix-too-long", column: "lastname" }] });
        await run.getState().resume();
        expect(run.getState()).toMatchObject({ created: 1, resumable: true });
    });

    it("reports a value that needs a link made after the start, although the plan on the canvas is fine", async () => {
        const { writer, plan, run } = await setup();
        writer.failNext("contact", "Ein Plug-in hat abgelehnt.");
        await run.getState().start({ environmentUrl: ENVIRONMENT });
        await plan.getState().addTable("account");
        plan.getState().connect("n1", "parentcustomerid", "n2");
        plan.getState().setField("n1", "firstname", { kind: "pattern", pattern: "Bei {parentcustomerid.name}" });
        expect(run.getState().continuation().issues).toEqual([{ nodeId: "n1", code: "bad-reference", column: "firstname" }]);
    });

    it("ignores a change that comes to nothing: a column set again as it was, or a card whose records all exist", async () => {
        const { writer, plan, run } = await setup();
        await plan.getState().addTable("account");
        plan.getState().setField("n1", "firstname", { kind: "fixed", value: "Anna" });
        plan.getState().setField("n1", "lastname", { kind: "fixed", value: "Muster" });
        writer.failNext("contact", "Ein Plug-in hat abgelehnt.");
        await run.getState().start({ environmentUrl: ENVIRONMENT });
        plan.getState().setField("n1", "firstname", null);
        plan.getState().setField("n1", "firstname", { kind: "fixed", value: "Anna" });
        plan.getState().setField("n2", "name", { kind: "fixed", value: "Zu spät" });
        expect(run.getState().continuation().corrected).toEqual([]);
    });

    it("gives new records the values of a parent as it was created, however its card was changed since", async () => {
        const { writer, plan, run } = await setup();
        await plan.getState().addTable("account");
        plan.getState().setCount("n2", 2);
        plan.getState().connect("n1", "parentcustomerid", "n2");
        plan.getState().setLinkMode("e1", "assign");
        plan.getState().setCount("n1", 1);
        plan.getState().setField("n2", "name", { kind: "fixed", value: "Alt" });
        plan.getState().setField("n1", "firstname", { kind: "pattern", pattern: "Bei {parentcustomerid.name}" });
        // The second company fails once, the contact until the last try; it belongs to the first company.
        let accounts = 0;
        const original = writer.create.bind(writer);
        writer.create = (table, values, headers) =>
            table === "contact" || ++accounts === 2 ? Promise.reject(new Error("Ein Plug-in hat abgelehnt.")) : original(table, values, headers);
        await run.getState().start({ environmentUrl: ENVIRONMENT });
        for (const name of ["Neu", "Noch neuer"]) {
            plan.getState().setField("n2", "name", { kind: "fixed", value: name });
            if (name === "Noch neuer") writer.create = original;
            await run.getState().resume();
        }
        const values = (table: string) => [...writer.records.values()].filter((r) => r.table === table).map((r) => r.values);
        expect(values("account").map((v) => v.name)).toEqual([expect.stringMatching(/-Alt$/), expect.stringMatching(/-Neu$/)]);
        expect(values("contact").map((v) => v.firstname)).toEqual(["Bei Alt"]);
    });

    it("takes only the status from a card whose records all exist", async () => {
        const { writer, plan, run } = await setup(true);
        writer.failNext("contact", "Ein Plug-in hat abgelehnt.", "update");
        await run.getState().start({ environmentUrl: ENVIRONMENT });
        // Too long for the run prefix, but no record is created with it any more.
        plan.getState().setField("n1", "lastname", { kind: "fixed", value: "x".repeat(50) });
        expect(run.getState().continuation()).toEqual({ corrected: [], issues: [] });
        plan.getState().setStatus("n1", null);
        expect(run.getState().continuation()).toEqual({ corrected: ["n1"], issues: [] });
    });

    it("lists a record that only needed its status under the name it was created with", async () => {
        const { writer, plan, run } = await setup(true);
        plan.getState().setCount("n1", 1);
        plan.getState().setField("n1", "lastname", { kind: "fixed", value: "Alt" });
        writer.failNext("contact", "Ein Plug-in hat abgelehnt.", "update");
        await run.getState().start({ environmentUrl: ENVIRONMENT });
        plan.getState().setField("n1", "lastname", { kind: "fixed", value: "Neu" });
        await run.getState().resume();
        expect(run.getState().records.map((r) => r.name)).toEqual([expect.stringMatching(/-Alt$/)]);
    });

    it("takes a record that exists to another active status, and says so when that is refused", async () => {
        const { writer, plan, run } = await setup();
        await plan.getState().addTable("opportunity");
        plan.getState().remove("n1");
        plan.getState().setStatus("n2", { state: 1, reason: 3 });
        writer.failNext("opportunity", "Ein Plug-in hat abgelehnt.", "execute");
        await run.getState().start({ environmentUrl: ENVIRONMENT });
        expect(run.getState()).toMatchObject({ created: 0, resumable: true });
        plan.getState().setStatus("n2", { state: 0, reason: 2 });
        await run.getState().resume();
        expect(run.getState()).toMatchObject({ created: 1, failures: [] });
        expect([...writer.records.values()].map((r) => [r.values.statecode, r.values.statuscode])).toEqual([[0, 2]]);
    });

    it("names no status in the run log for a card whose status was changed on the way", async () => {
        const { writer, plan, run, client } = await setup();
        const log = createRunLogStore({ preferences: memoryPreferences().preferences, client, run });
        await log.getState().load();
        writer.failNext("contact", "Ein Plug-in hat abgelehnt.");
        await run.getState().start({ environmentUrl: ENVIRONMENT });
        plan.getState().setStatus("n1", { state: 1, reason: 2 });
        await run.getState().resume();
        await expect.poll(() => log.getState().entries[0]?.created).toBe(2);
        expect(log.getState().entries[0]?.cards[0]?.status).toBeNull();
    });

    it("keeps the values of the run when another plan was opened since", async () => {
        const { writer, plan, run } = await setup();
        writer.failNext("contact", "Ein Plug-in hat abgelehnt.");
        await run.getState().start({ environmentUrl: ENVIRONMENT });
        plan.getState().reset();
        await plan.getState().addTable("contact");
        plan.getState().setField("n1", "firstname", { kind: "fixed", value: "Hamburg" });
        expect(run.getState().continuation()).toEqual({ corrected: [], issues: [] });
        await run.getState().resume();
        expect([...writer.records.values()].filter((r) => r.values.firstname === "Hamburg")).toEqual([]);
    });

    it("leaves one entry in the run log, with everything the run created", async () => {
        const { writer, run, client } = await setup();
        const log = createRunLogStore({ preferences: memoryPreferences().preferences, client, run });
        await log.getState().load();
        writer.failNext("contact", "Ein Plug-in hat abgelehnt.");
        await run.getState().start({ environmentUrl: ENVIRONMENT });
        await expect.poll(() => log.getState().entries[0]?.created).toBe(1);
        await run.getState().resume();
        await expect.poll(() => log.getState().entries[0]?.created).toBe(2);
        expect(log.getState().entries).toHaveLength(1);
        expect(log.getState().entries[0]).toMatchObject({ outcome: "done", failed: 0 });
    });
});
