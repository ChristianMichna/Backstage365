/**
 * A plan derived from an existing record: the record as a card with its values, its lookups as cards for existing
 * records (or copies), read through the same client as the designer and completed by the reader an AI plan goes through.
 */
import { describe, expect, it } from "vitest";
import { createFakeDataverseClient } from "../../src/adapters/fake/fakeDataverseClient";
import { checkPlan, readAgentPlan } from "../../src/core/agent";
import { demoEnvironment } from "../../src/adapters/fake/fixtures/demoEnvironment";
import { A, relationship } from "../../src/adapters/fake/fixtures/rawBuilders";
import { derivePlanFromRecord, findRecords } from "../../src/core/derive";
import { loadTableDetail } from "../../src/core/metadata";

const client = createFakeDataverseClient();
const details = new Map<string, ReturnType<typeof loadTableDetail>>();
const loadDetail = (table: string) => {
    let detail = details.get(table);
    if (!detail) details.set(table, (detail = loadTableDetail(client, table)));
    return detail;
};
const now = new Date("2026-12-17T10:00:00Z");
/** The ids of the demo records. */
const REQUEST = "00000000-0000-4000-8000-0000000000f2";
const ERIKA = "00000000-0000-4000-8000-0000000000f1";
const derived = (result: Awaited<ReturnType<typeof derivePlanFromRecord>>) => {
    if (!result) throw new Error("the record was not found");
    return result;
};

describe("derive a plan from a record", () => {
    it("makes a card of the record with its values and points its lookups at the records they name", async () => {
        const result = derived(await derivePlanFromRecord(client, loadDetail, { table: "new_anfrage", id: REQUEST, copyParents: false }));
        expect(result.name).toBe("Anfrage: Anfrage Beispiel");
        expect(result.plan.nodes).toEqual([
            { id: "n1", table: "new_anfrage", count: 1, fields: { new_name: "Anfrage Beispiel", new_kanal: 100000003, new_eingang: "2026-12-10" } },
            { id: "n2", table: "contact", existing: { column: "fullname", value: "Erika Beispiel" } },
        ]);
        expect(result.plan.edges).toEqual([{ from: "n1", to: "n2", column: "new_kundeid" }]);
    });

    it("copies the records the lookups point to when asked", async () => {
        const result = derived(await derivePlanFromRecord(client, loadDetail, { table: "new_anfrage", id: REQUEST, copyParents: true }));
        expect(result.plan.nodes[1]).toMatchObject({
            id: "n2",
            table: "contact",
            count: 1,
            fields: { firstname: "Erika", lastname: "Beispiel", emailaddress1: "erika@example.invalid" },
        });
        expect(result.plan.nodes[1]).not.toHaveProperty("existing");
    });

    it("gives a plan the reader accepts and the check passes, ready to run", async () => {
        for (const copyParents of [false, true]) {
            const result = derived(await derivePlanFromRecord(client, loadDetail, { table: "new_anfrage", id: REQUEST, copyParents }));
            const read = readAgentPlan(result.plan);
            if (!read.ok) throw new Error(read.error);
            expect((await checkPlan(client, read.scenario, { seed: 1, now })).problems).toEqual([]);
        }
    });

    it("says when the record is gone", async () => {
        const gone = "00000000-0000-4000-8000-00000000dead";
        expect(await derivePlanFromRecord(client, loadDetail, { table: "contact", id: gone, copyParents: false })).toBeNull();
    });

    it("follows a lookup that points to an account as well as one that points to a contact (a customer lookup)", async () => {
        const result = derived(await derivePlanFromRecord(client, loadDetail, { table: "contact", id: ERIKA, copyParents: false }));
        expect(result.plan.nodes[1]).toEqual({ id: "n2", table: "account", existing: { column: "name", value: "Beispiel GmbH" } });
        expect(result.plan.edges).toEqual([{ from: "n1", to: "n2", column: "parentcustomerid" }]);
    });
});

/** The demo environment with more requests: a read-only lookup, a shared parent, a status, an id nobody has. */
describe("derive a plan from records with more to them", () => {
    const withRequests = (rows: Array<Record<string, unknown>>) =>
        createFakeDataverseClient({
            ...demoEnvironment,
            attributes: {
                ...demoEnvironment.attributes,
                new_anfrage: [
                    ...(demoEnvironment.attributes.new_anfrage ?? []),
                    A.lookup("createdby", "Erstellt von", ["contact"], { create: false, update: false }),
                ],
            },
            relationships: [
                ...demoEnvironment.relationships,
                relationship({
                    schemaName: "contact_new_anfrage_createdby",
                    referencingEntity: "new_anfrage",
                    referencingAttribute: "createdby",
                    referencedEntity: "contact",
                    referencedAttribute: "contactid",
                    referencingNav: "createdby",
                    referencedNav: "contact_new_anfrage_createdby",
                }),
            ],
            records: { ...demoEnvironment.records, new_anfrage: rows },
        });
    const derive = async (env: ReturnType<typeof withRequests>, id: string, copyParents = false) =>
        derived(await derivePlanFromRecord(env, (table) => loadTableDetail(env, table), { table: "new_anfrage", id, copyParents }));

    it("leaves out a lookup a record cannot be created with, such as the user who created it", async () => {
        const env = withRequests([{ new_anfrageid: "r1", new_name: "A1", _new_kundeid_value: ERIKA, _createdby_value: ERIKA, statecode: 0, statuscode: 1 }]);
        const result = await derive(env, "r1");
        expect(result.plan.edges).toEqual([{ from: "n1", to: "n2", column: "new_kundeid" }]);
        expect(result.plan.nodes).toHaveLength(2);
    });

    it("makes one card of a record that two lookups point to", async () => {
        const env = withRequests([
            { new_anfrageid: "r1", new_name: "A2", _new_kundeid_value: ERIKA, _new_vermittlerid_value: ERIKA, statecode: 0, statuscode: 1 },
        ]);
        for (const copyParents of [false, true]) {
            const result = await derive(env, "r1", copyParents);
            expect(result.plan.nodes).toHaveLength(2);
            expect(result.plan.edges).toEqual([
                { from: "n1", to: "n2", column: "new_kundeid" },
                { from: "n1", to: "n2", column: "new_vermittlerid" },
            ]);
        }
    });

    it("keeps the status of a record that is closed, and of an active one that is not in the first reason", async () => {
        const env = withRequests([
            { new_anfrageid: "r1", new_name: "Zu", _new_kundeid_value: ERIKA, statecode: 1, statuscode: 100000001 },
            { new_anfrageid: "r2", new_name: "Läuft", _new_kundeid_value: ERIKA, statecode: 0, statuscode: 100000000 },
            { new_anfrageid: "r3", new_name: "Neu", _new_kundeid_value: ERIKA, statecode: 0, statuscode: 1 },
        ]);
        const statusOf = async (id: string) => {
            const result = await derive(env, id);
            return result.plan.nodes[0]?.status;
        };
        expect(await statusOf("r1")).toEqual({ state: 1, reason: 100000001 });
        expect(await statusOf("r2")).toEqual({ state: 0, reason: 100000000 });
        expect(await statusOf("r3")).toBeUndefined();
    });

    it("leaves out a lookup whose record is gone", async () => {
        const env = withRequests([
            { new_anfrageid: "r1", new_name: "Waise", _new_kundeid_value: "00000000-0000-4000-8000-00000000dead", statecode: 0, statuscode: 1 },
        ]);
        const result = await derive(env, "r1");
        expect(result.plan.edges).toEqual([]);
        expect(result.plan.nodes).toHaveLength(1);
    });

    it("copies a date with its time to the minute, in the form a card takes", async () => {
        const id = "00000000-0000-4000-8000-0000000000c8";
        const env = createFakeDataverseClient({
            ...demoEnvironment,
            records: { ...demoEnvironment.records, task: [{ activityid: id, subject: "Anruf", scheduledend: "2026-12-14T09:30:15Z" }] },
        });
        const result = derived(await derivePlanFromRecord(env, (table) => loadTableDetail(env, table), { table: "task", id, copyParents: false }));
        expect(result.plan.nodes[0]?.fields).toEqual({ subject: "Anruf", scheduledend: "2026-12-14T09:30" });
        const read = readAgentPlan(result.plan);
        if (!read.ok) throw new Error(read.error);
        expect((await checkPlan(env, read.scenario, { seed: 1, now })).problems).toEqual([]);
    });

    // A day of the user's time zone comes as its midnight in UTC, here Berlin in winter and in summer and New York.
    it.each([
        ["2026-01-04T23:00:00Z", "2026-01-05"],
        ["2026-07-04T22:00:00Z", "2026-07-05"],
        ["2026-01-05T05:00:00Z", "2026-01-05"],
    ])("copies the day %s of a column that is shown without a time as %s", async (stored, day) => {
        const id = "00000000-0000-4000-8000-0000000000c9";
        const env = createFakeDataverseClient({
            ...demoEnvironment,
            records: { ...demoEnvironment.records, opportunity: [{ opportunityid: id, name: "Messe", estimatedclosedate: stored }] },
        });
        const result = derived(await derivePlanFromRecord(env, (table) => loadTableDetail(env, table), { table: "opportunity", id, copyParents: false }));
        expect(result.plan.nodes[0]?.fields).toEqual({ name: "Messe", estimatedclosedate: day });
    });
});

/** A record as a real environment has it: owned by a user, in a currency, linked to a record that needs a lookup of its own. */
describe("copying the linked records of a real record", () => {
    const account = "00000000-0000-4000-8000-0000000000f3";
    const euro = "00000000-0000-4000-8000-0000000000d1";
    const anna = "00000000-0000-4000-8000-0000000000b1";
    const environment = (records: Record<string, Array<Record<string, unknown>>>) =>
        createFakeDataverseClient({ ...demoEnvironment, records: { ...demoEnvironment.records, ...records } });
    const copy = async (env: ReturnType<typeof environment>, table: string, id: string) =>
        derived(await derivePlanFromRecord(env, (name) => loadTableDetail(env, name), { table, id, copyParents: true }));

    it("keeps using the user and the currency that are there, which nobody can create copies of", async () => {
        const env = environment({
            account: [{ accountid: account, name: "Nordwind", _ownerid_value: anna, _transactioncurrencyid_value: euro, statecode: 0, statuscode: 1 }],
        });
        const result = await copy(env, "account", account);
        expect(result.plan.nodes.slice(1)).toEqual([
            { id: "n2", table: "systemuser", existing: { column: "fullname", value: "Anna Admin" } },
            { id: "n3", table: "transactioncurrency", existing: { column: "currencyname", value: "Euro" } },
        ]);
    });

    it("points the required lookups of a copy at the records that are there, so that the plan can run", async () => {
        const order = "00000000-0000-4000-8000-0000000000c5";
        const request = "00000000-0000-4000-8000-0000000000f2";
        const env = environment({
            salesorder: [
                {
                    salesorderid: order,
                    name: "SO-1",
                    ispricelocked: false,
                    _customerid_value: account,
                    _pricelevelid_value: "00000000-0000-4000-8000-0000000000a1",
                    _new_anfrageid_value: request,
                    statecode: 0,
                    statuscode: 1,
                },
            ],
        });
        const result = await copy(env, "salesorder", order);
        // The request needs a customer: the contact Erika, who is not part of the order.
        const copied = result.plan.nodes.find((n) => n.table === "new_anfrage");
        const needed = result.plan.nodes.find((n) => n.table === "contact");
        expect(needed).toMatchObject({ existing: { column: "fullname", value: "Erika Beispiel" } });
        expect(result.plan.edges).toContainEqual({ from: copied?.id, to: needed?.id, column: "new_kundeid" });
        const read = readAgentPlan(result.plan);
        if (!read.ok) throw new Error(read.error);
        expect((await checkPlan(env, read.scenario, { seed: 1, now })).problems).toEqual([]);
    });

    it("keeps the user a copy needs, and does not leave the run to put the one who runs it there", async () => {
        const nordwind = "00000000-0000-4000-8000-0000000000c1";
        const contact = "00000000-0000-4000-8000-0000000000ca";
        const account = createFakeDataverseClient({
            ...demoEnvironment,
            attributes: {
                ...demoEnvironment.attributes,
                account: [
                    ...(demoEnvironment.attributes.account ?? []),
                    A.lookup("new_managerid", "Betreuer", ["systemuser"], { required: "ApplicationRequired" }),
                ],
            },
            relationships: [
                ...demoEnvironment.relationships,
                relationship({
                    schemaName: "systemuser_account_manager",
                    referencingEntity: "account",
                    referencingAttribute: "new_managerid",
                    referencedEntity: "systemuser",
                    referencedAttribute: "systemuserid",
                    referencingNav: "new_managerid",
                    referencedNav: "systemuser_account_manager",
                }),
            ],
            records: {
                ...demoEnvironment.records,
                account: [{ accountid: nordwind, name: "Nordwind", _new_managerid_value: anna, statecode: 0, statuscode: 1 }],
                contact: [{ contactid: contact, lastname: "Meyer", _parentcustomerid_value: nordwind, statecode: 0, statuscode: 1 }],
            },
        });
        const result = await copy(account, "contact", contact);
        const user = result.plan.nodes.find((n) => n.table === "systemuser");
        expect(user).toMatchObject({ existing: { column: "fullname", value: "Anna Admin" } });
        expect(result.plan.edges).toContainEqual({ from: "n2", to: user?.id, column: "new_managerid" });
    });

    it("does not close a circle when two copies need each other, but takes the record that is there for one of them", async () => {
        const [sub, parent, person] = ["c7", "c8", "c9"].map((n) => `00000000-0000-4000-8000-0000000000${n}`);
        const required = (table: string, column: string) =>
            (demoEnvironment.attributes[table] ?? []).map((a) => (a.LogicalName === column ? { ...a, RequiredLevel: { Value: "ApplicationRequired" } } : a));
        const env = createFakeDataverseClient({
            ...demoEnvironment,
            attributes: {
                ...demoEnvironment.attributes,
                account: required("account", "primarycontactid"),
                contact: required("contact", "parentcustomerid"),
            },
            records: {
                ...demoEnvironment.records,
                account: [
                    { accountid: sub, name: "Tochter", _parentaccountid_value: parent, _primarycontactid_value: person, statecode: 0, statuscode: 1 },
                    { accountid: parent, name: "Mutter", _primarycontactid_value: person, statecode: 0, statuscode: 1 },
                ],
                contact: [{ contactid: person, fullname: "Mia Muster", lastname: "Muster", _parentcustomerid_value: parent, statecode: 0, statuscode: 1 }],
            },
        });
        const result = await copy(env, "account", sub!);
        const read = readAgentPlan(result.plan);
        if (!read.ok) throw new Error(read.error);
        expect((await checkPlan(env, read.scenario, { seed: 1, now })).problems).toEqual([]);
        expect(result.plan.nodes.map((n) => [n.table, "existing" in n])).toEqual([
            ["account", false],
            ["account", false],
            ["contact", false],
            ["account", true],
        ]);
    });

    it("leaves off the prefix of an earlier run, so the new names do not carry two", async () => {
        const contact = "00000000-0000-4000-8000-0000000000c6";
        const env = environment({
            account: [{ accountid: account, name: "TDG-22222-TDG-7KQPM-Beispiel GmbH", statecode: 0, statuscode: 1 }],
            contact: [
                { contactid: contact, fullname: "TDG-7KQPM-Meyer", lastname: "TDG-7KQPM-Meyer", _parentcustomerid_value: account, statecode: 0, statuscode: 1 },
            ],
        });
        const result = await copy(env, "contact", contact);
        expect(result.plan.nodes.map((n) => n.fields)).toEqual([{ lastname: "Meyer" }, { name: "Beispiel GmbH" }]);
        expect(result.name).toMatch(/: Meyer$/);
        const kept = derived(await derivePlanFromRecord(env, (table) => loadTableDetail(env, table), { table: "contact", id: contact, copyParents: false }));
        // A record that is there is found by the name it has.
        expect(kept.plan.nodes[1]).toMatchObject({ existing: { column: "name", value: "TDG-22222-TDG-7KQPM-Beispiel GmbH" } });
    });
});

describe("the search for the record", () => {
    const env = createFakeDataverseClient({
        ...demoEnvironment,
        records: {
            ...demoEnvironment.records,
            new_anfrage: [
                { new_anfrageid: "r1", new_name: "Messe Köln", modifiedon: "2026-12-01T08:00:00Z" },
                { new_anfrageid: "r2", new_name: "Telefonat", modifiedon: "2026-12-03T08:00:00Z" },
                { new_anfrageid: "r3", new_name: "Hausmesse", modifiedon: "2026-12-02T08:00:00Z" },
            ],
        },
    });
    const names = async (table: string, column: string, text: string) =>
        (await findRecords(env, await loadTableDetail(env, table), column, text)).records.map((r) => r.name);

    it("lists the records changed last first, and with a text only the ones that contain it", async () => {
        expect(await names("new_anfrage", "new_name", "")).toEqual(["Telefonat", "Hausmesse", "Messe Köln"]);
        expect(await names("new_anfrage", "new_name", "messe")).toEqual(["Hausmesse", "Messe Köln"]);
    });

    it("names the record and what matched when another column is searched", async () => {
        const found = await findRecords(env, await loadTableDetail(env, "contact"), "emailaddress1", "erika@");
        expect(found.records).toEqual([{ id: ERIKA, name: "Erika Beispiel", match: "erika@example.invalid", changed: new Date("2026-12-14T09:30:00Z") }]);
    });
});
