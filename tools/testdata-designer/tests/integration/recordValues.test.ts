/**
 * Single records of a card with a value or a status of their own, set in the data preview: they show in the preview, reach the
 * environment, and stay through files, undo and a run that is continued. Every other record keeps what the card gives it.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { createFakeDataverseClient } from "../../src/adapters/fake/fakeDataverseClient";
import { createFakeDataverseWriter } from "../../src/adapters/fake/fakeDataverseWriter";
import { createPlanStore, type PlanStore } from "../../src/app/planStore";
import { createRunStore } from "../../src/app/runStore";
import { createTableDetails } from "../../src/app/tableDetails";
import { previewRun } from "../../src/core/generate";
import { loadTableDetail, type TableDetail } from "../../src/core/metadata";
import { createCollection, parseCollection, serializeCollection, validateScenario } from "../../src/core/plan";
import { estimateRun, executeRun } from "../../src/core/run";
import { en } from "../../src/ui/i18n/en";
import { memoryFiles } from "../support/memoryFiles";

const tables: Record<string, TableDetail> = {};
const now = new Date("2026-12-28T09:00:00Z");
const seed = 7;
const LOST = { state: 1, reason: 100000001 };

beforeAll(async () => {
    const client = createFakeDataverseClient();
    for (const table of ["contact", "new_anfrage"]) tables[table] = await loadTableDetail(client, table);
});

/** Three requests with a generated volume. */
async function requests(count = 3) {
    const store = createPlanStore(createTableDetails(createFakeDataverseClient()), memoryFiles().files, en.defaults);
    await store.getState().addTable("new_anfrage");
    store.getState().setCount("n1", count);
    store.getState().setField("n1", "new_volumen", { kind: "generated" });
    return store;
}

const rows = (store: PlanStore) => previewRun(store.getState().scenario, tables, { seed, now }).records.map((r) => r.values);
const card = (store: PlanStore) => store.getState().scenario.nodes[0];
const issues = (store: PlanStore) => validateScenario(store.getState().scenario, tables, []).filter((i) => i.record !== undefined);

async function run(store: PlanStore) {
    const writer = createFakeDataverseWriter();
    const result = await executeRun(store.getState().scenario, tables, writer, { seed, now });
    return { result, records: [...writer.records.values()] };
}

describe("a value of a single record", () => {
    it("replaces the value of that record and no other", async () => {
        const store = await requests();
        const before = rows(store);
        store.getState().setRecordValue("n1", 2, "new_volumen", 15000);
        expect(rows(store)).toEqual([before[0], { ...before[1], new_volumen: 15000 }, before[2]]);
    });

    it("gets the run prefix in the column that names the record, so cleanup finds it", async () => {
        const store = await requests();
        store.getState().setRecordValue("n1", 1, "new_name", "Umbau Halle 4");
        expect(rows(store)[0]?.new_name).toMatch(/^TDG-[A-Z0-9]{5}-Umbau Halle 4$/);
    });

    it("is what a pattern with that column uses", async () => {
        const store = await requests();
        store.getState().setField("n1", "new_beschreibung", { kind: "pattern", pattern: "About {new_name}" });
        store.getState().setRecordValue("n1", 1, "new_name", "Umbau");
        expect(rows(store)[0]?.new_beschreibung).toBe("About Umbau");
    });

    it("puts a column that was not there yet on the card, filled for the other records too", async () => {
        const store = await requests();
        store.getState().setRecordValue("n1", 3, "new_entfernung", 12.5);
        expect(card(store)?.fields.new_entfernung).toEqual({ kind: "generated" });
        expect(rows(store)[2]?.new_entfernung).toBe(12.5);
        expect(rows(store)[0]?.new_entfernung).toEqual(expect.any(Number));
    });

    it("can be a date counted from the run", async () => {
        const store = await requests();
        store.getState().setRecordValue("n1", 1, "new_eingang", "today+14d");
        expect(rows(store)[0]?.new_eingang).toBe("2027-01-11");
    });

    it("goes back to what the card says, and then leaves no trace in the plan", async () => {
        const store = await requests();
        const before = store.getState().scenario;
        store.getState().setRecordValue("n1", 2, "new_volumen", 15000);
        store.getState().setRecordValue("n1", 2, "new_volumen", null);
        expect(store.getState().scenario).toEqual(before);
    });

    it("is refused when the column does not take it", async () => {
        const store = await requests();
        const before = store.getState().scenario;
        store.getState().setRecordValue("n1", 2, "new_volumen", "viel");
        expect(store.getState().problem?.code).toBe("invalid-value");
        store.getState().setRecordValue("n1", 2, "new_kanal", 5);
        // The column takes 200 characters, and the run prefix needs some of them.
        store.getState().setRecordValue("n1", 2, "new_name", "x".repeat(195));
        expect(store.getState().problem?.code).toBe("invalid-value");
        expect(store.getState().scenario).toEqual(before);
    });

    it("is one step of undo", async () => {
        const store = await requests();
        const before = store.getState().scenario;
        store.getState().setRecordValue("n1", 2, "new_volumen", 15000);
        store.getState().undo();
        expect(store.getState().scenario).toEqual(before);
    });

    it("goes when its column is taken off the card", async () => {
        const store = await requests();
        store.getState().setRecordValue("n1", 2, "new_volumen", 15000);
        store.getState().setField("n1", "new_volumen", null);
        store.getState().setField("n1", "new_volumen", { kind: "fixed", value: 1 });
        expect(rows(store).map((r) => r.new_volumen)).toEqual([1, 1, 1]);
    });

    it("waits while the card creates fewer records", async () => {
        const store = await requests();
        store.getState().setRecordValue("n1", 3, "new_volumen", 15000);
        store.getState().setCount("n1", 2);
        expect(rows(store).map((r) => r.new_volumen)).not.toContain(15000);
        store.getState().setCount("n1", 3);
        expect(rows(store)[2]?.new_volumen).toBe(15000);
    });

    it("is created by a run", async () => {
        const store = await requests();
        store.getState().setRecordValue("n1", 2, "new_volumen", 15000);
        const { records } = await run(store);
        expect(records.map((r) => r.values)).toEqual(rows(store).map((r) => expect.objectContaining(r) as unknown));
    });
});

describe("a status of a single record", () => {
    it("is where that record ends, and the others end in the one of the card", async () => {
        const store = await requests();
        store.getState().setStatus("n1", { state: 1, reason: 2 });
        store.getState().setRecordStatus("n1", 2, LOST);
        store.getState().setRecordStatus("n1", 3, { state: 0, reason: 100000000 });
        const { result, records } = await run(store);
        expect(result.failed).toBe(0);
        expect(records.map((r) => [r.state, r.reason])).toEqual([
            [1, 2],
            [1, 100000001],
            [0, 100000000],
        ]);
    });

    it("counts in the estimate only for that record", async () => {
        const store = await requests();
        const before = estimateRun(store.getState().scenario, tables, { batches: false }).requests.total;
        store.getState().setRecordStatus("n1", 2, LOST);
        const own = estimateRun(store.getState().scenario, tables, { batches: false }).requests.total;
        store.getState().setStatus("n1", LOST);
        const all = estimateRun(store.getState().scenario, tables, { batches: false }).requests.total;
        expect(own - before).toBe((all - before) / 3);
    });

    it("is refused when the table does not have it", async () => {
        const store = await requests();
        store.getState().setRecordStatus("n1", 2, { state: 7, reason: 7 });
        expect(store.getState().problem?.code).toBe("invalid-status");
    });
});

describe("a file with values of single records", () => {
    it("opens as it was saved", async () => {
        const store = await requests();
        store.getState().setRecordValue("n1", 2, "new_volumen", 15000);
        store.getState().setRecordStatus("n1", 3, LOST);
        const { scenario } = store.getState();
        const parsed = parseCollection(serializeCollection(createCollection("Requests", [scenario])));
        expect(parsed.ok && parsed.collection.scenarios[0]).toEqual(scenario);
    });

    it("that a person or an AI wrote says which record has a value that does not fit", async () => {
        const store = await requests();
        const { scenario } = store.getState();
        const nodes = scenario.nodes.map((n) => ({ ...n, records: { "2": { fields: { new_volumen: "viel" }, status: { state: 7, reason: 7 } } } }));
        await store.getState().loadPlan("Requests", { ...scenario, nodes });
        expect(issues(store)).toEqual([
            { nodeId: "n1", code: "invalid-status", column: null, record: 2 },
            { nodeId: "n1", code: "invalid-value", column: "new_volumen", record: 2 },
        ]);
    });
});

describe("a run that is continued", () => {
    it("creates the record that failed with the value it was given since", async () => {
        const store = createPlanStore(createTableDetails(createFakeDataverseClient()), memoryFiles().files, en.defaults);
        await store.getState().addTable("contact");
        store.getState().setCount("n1", 3);
        const writer = createFakeDataverseWriter();
        const runs = createRunStore(writer, store, () => now);
        writer.failNext("contact", "The first name is locked.");
        await runs.getState().start({ environmentUrl: "https://contoso-dev.crm4.dynamics.com" });
        store.getState().setRecordValue("n1", runs.getState().failures[0]?.number ?? 0, "firstname", "Anna-Maria");
        expect(runs.getState().continuation()).toEqual({ corrected: ["n1"], issues: [] });
        await runs.getState().resume();
        expect(runs.getState()).toMatchObject({ created: 3, failures: [] });
        expect([...writer.records.values()].filter((r) => r.values.firstname === "Anna-Maria")).toHaveLength(1);
    });

    it("takes a record that exists back to the status of its card when its own one failed, and changes nothing else about it", async () => {
        const store = createPlanStore(createTableDetails(createFakeDataverseClient()), memoryFiles().files, en.defaults);
        await store.getState().addTable("contact");
        store.getState().setCount("n1", 2);
        store.getState().setRecordStatus("n1", 2, { state: 1, reason: 2 });
        const writer = createFakeDataverseWriter();
        const runs = createRunStore(writer, store, () => now);
        writer.failNext("contact", "A plug-in refused.", "update");
        await runs.getState().start({ environmentUrl: "https://contoso-dev.crm4.dynamics.com" });
        const names = () => [...writer.records.values()].map((r) => [r.values.firstname, r.values.lastname]);
        const before = names();

        store.getState().setRecordValue("n1", 1, "firstname", "Anna-Maria");
        expect(runs.getState().continuation()).toEqual({ corrected: [], issues: [] });
        store.getState().setRecordStatus("n1", 2, null);
        expect(runs.getState().continuation()).toEqual({ corrected: ["n1"], issues: [] });
        await runs.getState().resume();
        expect(runs.getState()).toMatchObject({ created: 2, failures: [] });
        expect(names()).toEqual(before);
        expect([...writer.records.values()].map((r) => r.values.statecode ?? 0)).toEqual([0, 0]);
    });
});
