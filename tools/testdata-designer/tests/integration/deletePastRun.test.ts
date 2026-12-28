/** Deleting one run of the run log: also an older one, also in a window that was opened long after it. */
import { describe, expect, it } from "vitest";
import { createFakeDataverseClient } from "../../src/adapters/fake/fakeDataverseClient";
import { createFakeDataverseWriter } from "../../src/adapters/fake/fakeDataverseWriter";
import { createCleanupStore, leftOfRun } from "../../src/app/cleanupStore";
import { createPlanStore } from "../../src/app/planStore";
import { createRunLogStore } from "../../src/app/runLogStore";
import { createRunStore } from "../../src/app/runStore";
import { createTableDetails } from "../../src/app/tableDetails";
import { leftOfCard, loggedTables, mayHoldUnknown, type RunLogEntry } from "../../src/core/run";
import { en } from "../../src/ui/i18n/en";
import { memoryFiles } from "../support/memoryFiles";
import { memoryPreferences } from "../support/memoryPreferences";

/** One environment and one user's settings; every `open` is a new window of the tool on them. */
function environment() {
    const writer = createFakeDataverseWriter();
    const { preferences, saved } = memoryPreferences();
    const open = async () => {
        const client = createFakeDataverseClient();
        const plan = createPlanStore(createTableDetails(client), memoryFiles().files, en.defaults);
        const run = createRunStore(writer, plan, undefined, client);
        const cleanup = createCleanupStore(writer, client, run);
        const log = createRunLogStore({ preferences, client, run, cleanup });
        await log.getState().load();
        const entryOf = (runId: string) => log.getState().entries.find((e) => e.runId === runId) as RunLogEntry;
        const left = (runId: string) => leftOfRun(entryOf(runId), run.getState(), cleanup.getState().gone);
        /** Runs the plan and returns the id of the run. */
        const start = async () => {
            await run.getState().start();
            await log.getState().flush();
            return run.getState().runId ?? "";
        };
        const remove = async (runId: string) => {
            await cleanup.getState().deleteRun(runId, left(runId) ?? []);
            await log.getState().flush();
            return cleanup.getState().deleting;
        };
        return { plan, run, log, start, remove, left, entryOf };
    };
    const tables = () => [...writer.records.values()].map((r) => r.table).sort();
    return { writer, saved, open, tables };
}

/** Two contacts with a request each. The requests were put on the canvas first, so only their level says that they go first. */
async function withTwoRuns() {
    const env = environment();
    const first = await env.open();
    await first.plan.getState().addTable("new_anfrage");
    await first.plan.getState().addTable("contact");
    first.plan.getState().setCount("n2", 2);
    first.plan.getState().connect("n1", "new_kundeid", "n2");
    const [older, newer] = [await first.start(), await first.start()];
    expect(env.tables()).toHaveLength(8);
    return { ...env, first, older, newer };
}

describe("deleting a run of the log", () => {
    it("deletes an older run and nothing else, after a restart too", async () => {
        const { writer, open, tables, older, newer } = await withTwoRuns();
        const before = writer.requests.length;
        const window = await open();
        expect(await window.remove(older)).toMatchObject({ status: "finished", runId: older, result: { deleted: 4, failed: [] } });
        expect(tables()).toEqual(["contact", "contact", "new_anfrage", "new_anfrage"]);
        expect(writer.requests.slice(before).map((r) => r.table)).toEqual(["new_anfrage", "new_anfrage", "contact", "contact"]);
        expect(window.entryOf(older).deleted).toBe("all");
        expect(window.entryOf(newer).deleted).toBeUndefined();
    });

    it("leaves the last run as it was, so that it can still be continued", async () => {
        const { first, older, newer } = await withTwoRuns();
        await first.remove(older);
        expect(first.left(newer)?.flat()).toHaveLength(4);
        expect(first.left(older)?.flat()).toHaveLength(0);
    });

    it("asks later only for what is still there when some records were refused", async () => {
        const { writer, open, older } = await withTwoRuns();
        writer.failNext("contact", "Locked by a plug-in", "delete");
        expect(await (await open()).remove(older)).toMatchObject({ result: { deleted: 3, failed: [{ message: "Locked by a plug-in" }] } });
        const next = await open();
        expect(next.entryOf(older).deleted).toBe("some");
        expect(await next.remove(older)).toMatchObject({ total: 1, result: { deleted: 1, missing: 0, failed: [] } });
        expect(next.entryOf(older)).toMatchObject({ deleted: "all" });
    });

    it("counts a record as gone that somebody has deleted in Dynamics 365", async () => {
        const { writer, open, older } = await withTwoRuns();
        const window = await open();
        const [request] = window.left(older)?.flat() ?? [];
        writer.records.delete(request?.id ?? "");
        expect(await window.remove(older)).toMatchObject({ result: { deleted: 3, missing: 1, failed: [] } });
        expect(window.entryOf(older).deleted).toBe("all");
    });

    it("deletes a run that was logged before the log knew the order", async () => {
        const { saved, open, older } = await withTwoRuns();
        const log = (saved.get("runLog") as RunLogEntry[]).map((e) => ({ ...e, cards: e.cards.map((c) => ({ ...c, level: undefined })).reverse() }));
        saved.set("runLog", JSON.parse(JSON.stringify(log)));
        expect(await (await open()).remove(older)).toMatchObject({ result: { deleted: 4, failed: [] } });
    });

    it("does not offer a run whose records it cannot all name, and knows the tables of a job for it", async () => {
        const { open } = environment();
        const window = await open();
        await window.plan.getState().addTable("salesorder");
        await window.plan.getState().addTable("account");
        window.plan.getState().setStatus("n1", { state: 4, reason: 100003 });
        window.plan.getState().connect("n1", "customerid", "n2");
        window.plan.getState().setCount("n2", 101);
        const runId = await window.start();
        // The window that ran it still knows every id.
        expect(window.left(runId)?.flat().length).toBeGreaterThan(101);
        const later = await open();
        expect(later.left(runId)).toBeNull();
        expect(loggedTables(later.entryOf(runId))).toEqual(["invoice", "salesorder", "account"]);
    });

    it("keeps the log small and still knows how much is left when a large run could not be deleted as a whole", async () => {
        const { writer, open } = environment();
        const window = await open();
        await window.plan.getState().addTable("contact");
        window.plan.getState().setCount("n1", 150);
        const runId = await window.start();
        writer.failNext("contact", "Locked by a plug-in", "delete");
        await window.remove(runId);
        const entry = (await open()).entryOf(runId);
        expect(entry.gone?.length).toBeLessThanOrEqual(100);
        expect(entry.cards.map(leftOfCard)).toEqual([1]);
    });

    it("counts the records that exist but did not reach their status, however many they are", async () => {
        const { writer, open } = environment();
        const window = await open();
        await window.plan.getState().addTable("contact");
        window.plan.getState().setCount("n1", 150);
        window.plan.getState().setStatus("n1", { state: 1, reason: 2 });
        // Both batches are refused, and then each record on its own.
        for (let i = 0; i < 2; i++) writer.failNext("contact", "Locked by a plug-in", "updateMany");
        for (let i = 0; i < 150; i++) writer.failNext("contact", "Locked by a plug-in", "update");
        const runId = await window.start();
        expect(window.entryOf(runId)).toMatchObject({ created: 0, failed: 150 });
        writer.failNext("contact", "Locked by a plug-in", "delete");
        await window.remove(runId);
        expect((await open()).entryOf(runId).cards.map(leftOfCard)).toEqual([1]);
    });
});

describe("what a run may have left without the tool knowing", () => {
    const INVOICED = { state: 4, reason: 100003 };

    it("is an invoice of its orders, also when their status was corrected before the run went on", async () => {
        const { writer, open } = environment();
        const window = await open();
        await window.plan.getState().addTable("salesorder");
        await window.plan.getState().addTable("account");
        window.plan.getState().connect("n1", "customerid", "n2");
        // An order needs one to be invoiced.
        await window.plan.getState().addTable("pricelevel");
        window.plan.getState().connect("n1", "pricelevelid", "n3");
        window.plan.getState().setCount("n1", 2);
        writer.failNext("salesorder", "Refused once");
        await window.start();
        window.plan.getState().setStatus("n1", INVOICED);
        await window.run.getState().resume();
        await window.log.getState().flush();
        const runId = window.run.getState().runId ?? "";
        await window.remove(runId);
        expect(window.entryOf(runId).deleted).toBe("all");
        expect(mayHoldUnknown(window.entryOf(runId))).toBe(true);
        expect(loggedTables(window.entryOf(runId))).toEqual(["invoice", "salesorder", "pricelevel", "account"]);
    });

    it.each([
        ["The operation has timed out", true],
        ["Dataverse created the contact, but the host did not return its id; cleanup removes it by the run prefix.", true],
        ["Dataverse created the new_pluginconfig, but the host did not return its id; cleanup removes it by the run prefix.", true],
        ["A required column is missing: lastname is required", false],
        ["Principal user is missing prvCreateContact privilege", false],
    ])("is a record that failed with an unclear answer, not a refused one: %s", async (message, expected) => {
        const { writer, open } = environment();
        const window = await open();
        await window.plan.getState().addTable("contact");
        window.plan.getState().setCount("n1", 2);
        writer.failNext("contact", message);
        const runId = await window.start();
        await window.remove(runId);
        expect(mayHoldUnknown(window.entryOf(runId))).toBe(expected);
    });

    it("is looked for in the tables of refused cards too when the run was logged before the log knew the order", async () => {
        const { writer, saved, open } = environment();
        const window = await open();
        await window.plan.getState().addTable("contact");
        writer.failNext("contact", "The operation has timed out");
        const runId = await window.start();
        const old = (saved.get("runLog") as RunLogEntry[]).map((e) => ({
            ...e,
            uncertain: undefined,
            invoices: undefined,
            cards: e.cards.map((c) => ({ ...c, level: undefined, withoutStatus: undefined })),
        }));
        saved.set("runLog", JSON.parse(JSON.stringify(old)));
        const entry = (await open()).entryOf(runId);
        expect(mayHoldUnknown(entry)).toBe(true);
        expect(loggedTables(entry)).toEqual(["contact"]);
    });

    it("is nothing after a run without orders and failures", async () => {
        const { first, older } = await withTwoRuns();
        expect(mayHoldUnknown(first.entryOf(older))).toBe(false);
    });

    it("is never a record that was there before the run", async () => {
        const { open } = environment();
        const window = await open();
        await window.plan.getState().addTable("contact");
        await window.plan.getState().addTable("businessunit");
        const runId = await window.start();
        expect(window.entryOf(runId).cards.map((c) => c.table)).toEqual(["contact", "businessunit"]);
        expect(loggedTables(window.entryOf(runId))).toEqual(["contact"]);
    });
});
