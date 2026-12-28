/**
 * Required lookups to a business unit or a user that are left empty: the run fills in the
 * business unit of the user, and the user. Dataverse itself refuses such a business unit or user when it comes empty.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { createFakeDataverseClient } from "../../src/adapters/fake/fakeDataverseClient";
import { createFakeDataverseWriter } from "../../src/adapters/fake/fakeDataverseWriter";
import { demoEnvironment } from "../../src/adapters/fake/fixtures/demoEnvironment";
import { loadTableDetail, type TableDetail } from "../../src/core/metadata";
import { addNode, connect, emptyScenario, markExisting, setExistingFilter, validateScenario, type CommandResult, type Scenario } from "../../src/core/plan";
import { executeRun, impersonationHeaders, type RunEvent } from "../../src/core/run";

const now = new Date("2026-12-16T09:00:00Z");
const ANNA = "00000000-0000-4000-8000-0000000000b1";
const BEN = "00000000-0000-4000-8000-0000000000b2";
const CONTOSO = "00000000-0000-4000-8000-0000000000a9";
const SALES = "00000000-0000-4000-8000-0000000000aa";

/** Anna, who is signed in, belongs to the root business unit, and Ben to one below it. */
const environment = {
    ...demoEnvironment,
    records: {
        ...demoEnvironment.records,
        businessunit: [...(demoEnvironment.records?.businessunit ?? []), { businessunitid: SALES, name: "Vertrieb" }],
        systemuser: [...(demoEnvironment.records?.systemuser ?? []), { systemuserid: BEN, fullname: "Ben Berater", _businessunitid_value: SALES }],
    },
};

const tables: Record<string, TableDetail> = {};
beforeAll(async () => {
    const client = createFakeDataverseClient(environment);
    for (const table of ["businessunit", "team", "account"]) tables[table] = await loadTableDetail(client, table);
});

const ok = (result: CommandResult): Scenario => {
    if (!result.ok) throw new Error(result.error);
    return result.scenario;
};

const plan = (...names: string[]) => names.reduce((s, table) => addNode(s, table, { x: 0, y: 0 }).scenario, emptyScenario());

async function run(scenario: Scenario, runAs?: string) {
    const client = createFakeDataverseClient(environment);
    const writer = createFakeDataverseWriter(environment);
    const headers = runAs === undefined ? undefined : await impersonationHeaders(client, runAs);
    const result = await executeRun(scenario, tables, writer, { seed: 1, now, client, headers });
    return { result, writer, client, sent: (table: string) => writer.requests.find((r) => r.table === table)?.values };
}

describe("a required business unit or user that is left empty", () => {
    it("is no problem of the plan", () => {
        expect(validateScenario(plan("businessunit", "team"), tables, [], { createBusinessUnits: true })).toEqual([]);
    });

    it("is a problem when the lookup can point to another table too, because nobody knows which is meant", () => {
        const team = tables.team as TableDetail;
        const lookups = team.lookups.map((l) => ({ ...l, targets: l.targets.flatMap((t) => [t, { ...t, table: "account" }]) }));
        expect(validateScenario(plan("team"), { ...tables, team: { ...team, lookups } }, [])).toMatchObject([
            { code: "required-lookup", column: "administratorid" },
            { code: "required-lookup", column: "businessunitid" },
        ]);
    });

    it("becomes the business unit of the signed-in user, and the user", async () => {
        const { result, sent } = await run(plan("businessunit", "team"));
        expect(result).toMatchObject({ created: 2, failed: 0 });
        expect(sent("businessunit")).toMatchObject({ "parentbusinessunitid@odata.bind": `/businessunits(${CONTOSO})` });
        expect(sent("team")).toMatchObject({
            "businessunitid@odata.bind": `/businessunits(${CONTOSO})`,
            "administratorid@odata.bind": `/systemusers(${ANNA})`,
        });
    });

    it("becomes those of the user the run acts as", async () => {
        const { sent } = await run(plan("team"), "Ben Berater");
        expect(sent("team")).toMatchObject({ "businessunitid@odata.bind": `/businessunits(${SALES})`, "administratorid@odata.bind": `/systemusers(${BEN})` });
    });

    it("gives way to a card that is linked", async () => {
        let s = ok(markExisting(plan("businessunit", "team"), "n1", true));
        const name = tables.businessunit?.columns.find((c) => c.logicalName === "name");
        if (!name) throw new Error("businessunit.name missing");
        s = ok(setExistingFilter(s, "n1", name, "Vertrieb"));
        s = ok(connect(s, { from: "n2", column: "businessunitid", to: "n1" }, tables.team?.lookups ?? []));
        const { sent } = await run(s);
        expect(sent("team")).toMatchObject({ "businessunitid@odata.bind": `/businessunits(${SALES})`, "administratorid@odata.bind": `/systemusers(${ANNA})` });
    });

    it("stops the run before anything is created when the user cannot be read", async () => {
        const writer = createFakeDataverseWriter(environment);
        const events: RunEvent[] = [];
        const working = createFakeDataverseClient(environment);
        const client = { ...working, getJson: () => Promise.reject(new Error("Missing prvReadUser privilege.")) };
        const result = await executeRun(plan("account", "team"), tables, writer, { seed: 1, now, client, onEvent: (e) => events.push(e) });
        expect(result).toMatchObject({ created: 0, failed: 1 });
        expect(events).toMatchObject([{ nodeId: "n2", outcome: "failed", message: "Missing prvReadUser privilege." }]);
        expect(writer.requests).toEqual([]);
    });

    it("asks Dataverse for the user only when a card needs it", async () => {
        const { client } = await run(plan("account"));
        expect(client.requests).toEqual([]);
    });
});
