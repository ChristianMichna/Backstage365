/**
 * Sender and recipients of an activity (From, To, Cc …): a link from an activity card to the card whose records take part.
 * The plan names the column of the activity, the run writes the parties together with the activity (Dataverse refuses to
 * add them to a completed one), so the cards that take part are created first.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { createFakeDataverseClient } from "../../src/adapters/fake/fakeDataverseClient";
import { createFakeDataverseWriter } from "../../src/adapters/fake/fakeDataverseWriter";
import { demoEnvironment } from "../../src/adapters/fake/fixtures/demoEnvironment";
import { loadTableDetail, type ColumnInfo, type TableDetail } from "../../src/core/metadata";
import {
    addNode,
    addParty,
    buildPlan,
    connect,
    copyCards,
    createCollection,
    disconnect,
    emptyScenario,
    linkOptions,
    markExisting,
    moveBesidePartner,
    parseCollection,
    partyColumnsOf,
    partyPairs,
    partyRows,
    pasteCards,
    removeNode,
    removeParty,
    serializeCollection,
    setCount,
    setExistingFilter,
    setPartyMode,
    setPool,
    tidyUp,
    validateScenario,
    type CommandResult,
    type Scenario,
} from "../../src/core/plan";
import { executeRun, recordKey, type CreatedEvent, type RunEvent } from "../../src/core/run";

const tables: Record<string, TableDetail> = {};
const now = new Date("2026-12-16T09:00:00Z");

beforeAll(async () => {
    const client = createFakeDataverseClient();
    for (const table of ["account", "contact", "email", "new_anfrage", "systemuser", "task"]) tables[table] = await loadTableDetail(client, table);
});

const ok = (result: CommandResult): Scenario => {
    if (!result.ok) throw new Error(result.error);
    return result.scenario;
};

/** `mails` emails (n1) and `people` contacts (n2), the contacts to be the recipients (To) of every email. */
function plan(mails: number, people: number, mode: "all" | "turn" = "all"): Scenario {
    let s = setCount(addNode(emptyScenario(), "email", { x: 0, y: 0 }).scenario, "n1", mails);
    s = setCount(addNode(s, "contact", { x: 300, y: 0 }).scenario, "n2", people);
    return ok(addParty(s, { from: "n1", to: "n2", column: "to", mode }, tables));
}

/** The scenario with the card moved to the given x, as if the user had dragged it. */
function setNodeX(s: Scenario, nodeId: string, x: number): Scenario {
    return { ...s, nodes: s.nodes.map((n) => (n.id === nodeId ? { ...n, position: { ...n.position, x } } : n)) };
}

async function run(s: Scenario) {
    const writer = createFakeDataverseWriter();
    const events: RunEvent[] = [];
    const result = await executeRun(s, tables, writer, { seed: 1, now, client: createFakeDataverseClient(), onEvent: (e) => events.push(e) });
    return { result, writer, events };
}

/** The parties of a created record as (column, party table) pairs, in the order they were written. */
function partiesOf(writer: ReturnType<typeof createFakeDataverseWriter>, id: string) {
    return (writer.parties.get(id) ?? []).map((p) => [p.mask, p.table] as const);
}

describe("the party columns of a table", () => {
    it("are the lists of an activity that Dataverse takes on create, with the mask each one is written with", () => {
        expect(partyColumnsOf(tables.email).map((c) => [c.column, c.mask])).toEqual([
            ["bcc", 4],
            ["cc", 3],
            ["from", 1],
            ["to", 2],
        ]);
    });

    it("are not there for a table that is no activity, and not offered for a lookup that Dataverse fills itself", () => {
        expect(partyColumnsOf(tables.contact)).toEqual([]);
        expect(partyColumnsOf(tables.task)).toEqual([]);
        // email.emailsender is a lookup, but a sender goes through the "from" list.
        expect(tables.email?.lookups.find((l) => l.column === "emailsender")?.isValidForCreate).toBe(false);
    });
});

describe("making a card a participant of an activity", () => {
    it("links the cards without creating anything more", () => {
        const s = plan(2, 3);
        expect(s.parties).toEqual([{ id: "p1", from: "n1", to: "n2", column: "to", mode: "all" }]);
        expect(s.edges).toEqual([]);
    });

    it("lets several cards take part in the same list, and one card in several lists", () => {
        let s = plan(1, 1);
        s = setCount(addNode(s, "contact", { x: 300, y: 200 }).scenario, "n3", 2);
        s = ok(addParty(s, { from: "n1", to: "n3", column: "to", mode: "all" }, tables));
        s = ok(addParty(s, { from: "n1", to: "n3", column: "cc", mode: "turn" }, tables));
        expect(s.parties?.map((p) => [p.from, p.to, p.column])).toEqual([
            ["n1", "n2", "to"],
            ["n1", "n3", "to"],
            ["n1", "n3", "cc"],
        ]);
    });

    it("refuses a column that is no party list, a card that cannot take part, the same link twice and a card with itself", () => {
        const s = plan(1, 1);
        expect(addParty(s, { from: "n1", to: "n2", column: "subject", mode: "all" }, tables)).toEqual({ ok: false, error: "not-a-party-column" });
        expect(addParty(s, { from: "n1", to: "n2", column: "to", mode: "turn" }, tables)).toEqual({ ok: false, error: "already-associated" });
        // A contact has no party lists, so it cannot be the activity.
        expect(addParty(s, { from: "n2", to: "n1", column: "to", mode: "all" }, tables)).toEqual({ ok: false, error: "not-a-party-column" });
        // An inquiry is no activity party: Dataverse only lets accounts, contacts, users and the like take part.
        const withInquiry = addNode(s, "new_anfrage", { x: 0, y: 200 }).scenario;
        expect(addParty(withInquiry, { from: "n1", to: "n3", column: "cc", mode: "all" }, tables)).toEqual({ ok: false, error: "wrong-target" });
        expect(addParty(s, { from: "n1", to: "n1", column: "cc", mode: "all" }, tables)).toEqual({ ok: false, error: "self-reference" });
        expect(addParty(s, { from: "n1", to: "n9", column: "cc", mode: "all" }, tables)).toEqual({ ok: false, error: "unknown-node" });
    });

    it("refuses a link that would make the activity a parent of its own participant", () => {
        // Participants are created first, so a contact that points to the email through a lookup cannot also be one of its recipients.
        const lookupToEmail = {
            column: "new_mailid",
            displayName: "Mail",
            type: "lookup" as const,
            requiredLevel: "none" as const,
            isValidForCreate: true,
            targets: [{ table: "email", referencedColumn: "activityid", navigationProperty: "new_MailId", relationship: "new_email_contact" }],
        };
        const contact = tables.contact as TableDetail;
        const custom = { ...tables, contact: { ...contact, lookups: [...contact.lookups, lookupToEmail] } };
        let s = addNode(emptyScenario(), "email", { x: 0, y: 0 }).scenario;
        s = addNode(s, "contact", { x: 300, y: 0 }).scenario;
        s = ok(connect(s, { from: "n2", column: "new_mailid", to: "n1" }, custom.contact.lookups));
        expect(addParty(s, { from: "n1", to: "n2", column: "to", mode: "all" }, custom)).toEqual({ ok: false, error: "cycle" });
        // The other way round, a party link that exists makes the lookup a cycle.
        let linked = addNode(emptyScenario(), "email", { x: 0, y: 0 }).scenario;
        linked = addNode(linked, "contact", { x: 300, y: 0 }).scenario;
        linked = ok(addParty(linked, { from: "n1", to: "n2", column: "to", mode: "all" }, custom));
        expect(connect(linked, { from: "n2", column: "new_mailid", to: "n1" }, custom.contact.lookups)).toEqual({ ok: false, error: "cycle" });
    });

    it("changes how the records are joined and removes the link", () => {
        const s = plan(2, 3);
        expect(setPartyMode(s, "p1", "turn").parties?.[0]?.mode).toBe("turn");
        expect(removeParty(s, "p1").parties).toBeUndefined();
    });

    it("goes when one of its cards goes", () => {
        expect(removeNode(plan(1, 1), "n2").parties).toBeUndefined();
        expect(removeNode(plan(1, 1), "n1").parties).toBeUndefined();
    });
});

describe("an activity that has participants", () => {
    it("cannot become the card of an existing record, which keeps what it has", () => {
        const s = plan(1, 1);
        expect(markExisting(s, "n1", true)).toEqual({ ok: false, error: "has-lookups" });
        // A participant card can: it only takes part.
        expect(markExisting(s, "n2", true).ok).toBe(true);
        expect(markExisting(removeParty(s, "p1"), "n1", true).ok).toBe(true);
    });
});

describe("copying cards", () => {
    it("keeps the participants of a copied email, the same cards or their copies", () => {
        const s = plan(1, 2);
        // Only the email: the copy takes part with the same contacts.
        const alone = pasteCards(s, copyCards(s, ["n1"]), { x: 0, y: 200 }).scenario;
        expect(alone.parties?.map((p) => [p.from, p.to, p.column])).toEqual([
            ["n1", "n2", "to"],
            ["n3", "n2", "to"],
        ]);
        // Email and contacts together: the copied email takes the copied contacts.
        const both = pasteCards(s, copyCards(s, ["n1", "n2"]), { x: 0, y: 200 }).scenario;
        expect(both.parties?.map((p) => [p.from, p.to])).toEqual([
            ["n1", "n2"],
            ["n3", "n4"],
        ]);
    });

    it("does not make the original email a participant-holder of the copy of a contact", () => {
        const s = plan(1, 1);
        const copied = pasteCards(s, copyCards(s, ["n2"]), { x: 0, y: 200 }).scenario;
        expect(copied.parties).toEqual(s.parties);
    });
});

describe("which records take part", () => {
    it("is every record of the participant card for every activity with mode all, in turn with mode turn", () => {
        const all = plan(2, 3);
        expect(partyPairs(all, all.parties?.[0] as never)).toEqual([
            { from: 1, to: 1 },
            { from: 1, to: 2 },
            { from: 1, to: 3 },
            { from: 2, to: 1 },
            { from: 2, to: 2 },
            { from: 2, to: 3 },
        ]);
        const turn = plan(4, 3, "turn");
        expect(partyPairs(turn, turn.parties?.[0] as never).map((p) => p.to)).toEqual([1, 2, 3, 1]);
    });
});

describe("the order of the cards", () => {
    it("creates the participants before the activity, whatever order they were added in", () => {
        const levels = buildPlan(plan(1, 1)).map((level) => level.map((step) => step.nodeId));
        expect(levels).toEqual([["n2"], ["n1"]]);
    });

    it("does not count the participants into the number of activities", () => {
        expect(
            buildPlan(plan(5, 3))
                .flat()
                .find((step) => step.nodeId === "n1")?.total,
        ).toBe(5);
    });
});

describe("the layout", () => {
    it("puts the participants left of the activity when the plan is tidied up", () => {
        const tidy = tidyUp(plan(1, 1));
        const x = (id: string) => tidy.nodes.find((n) => n.id === id)?.position.x ?? 0;
        expect(x("n2")).toBeLessThan(x("n1"));
    });

    it("moves an activity next to the card that was just made its participant", () => {
        const s = ok(addParty(setNodeX(plan(1, 1), "n1", 0), { from: "n1", to: "n2", column: "cc", mode: "all" }, tables));
        const moved = moveBesidePartner(s, "n1", "n2");
        expect(moved.nodes.find((n) => n.id === "n1")?.position.x).toBeGreaterThan(s.nodes.find((n) => n.id === "n2")?.position.x ?? 0);
    });
});

describe("what the plan check says", () => {
    it("finds nothing wrong with a complete plan", () => {
        expect(validateScenario(plan(2, 3), tables, [])).toEqual([]);
    });

    it("reports a link that the environment does not accept, as it can be in an imported file", () => {
        const s = plan(1, 1);
        const wrongColumn: Scenario = { ...s, parties: [{ id: "p1", from: "n1", to: "n2", column: "nothing", mode: "all" }] };
        expect(validateScenario(wrongColumn, tables, [])).toEqual([{ nodeId: "n1", code: "unknown-party-column", column: "nothing" }]);
        const wrongTable: Scenario = {
            ...addNode(s, "new_anfrage", { x: 0, y: 300 }).scenario,
            parties: [{ id: "p1", from: "n1", to: "n3", column: "to", mode: "all" }],
        };
        expect(validateScenario(wrongTable, tables, [])).toContainEqual({ nodeId: "n1", code: "party-target", column: "to" });
    });

    it("reports an activity whose table has no relationship that carries its participants", () => {
        const mail = tables.email as TableDetail;
        const without = { ...tables, email: { ...mail, referencedBy: mail.referencedBy.filter((r) => r.table !== "activityparty") } };
        expect(validateScenario(plan(1, 1), without, [])).toContainEqual({ nodeId: "n1", code: "unknown-party-column", column: "to" });
    });

    it("reports a list that would need more parties than a run may write", () => {
        const s = plan(2, 2);
        const big = setCount(setCount(s, "n1", 100), "n2", 101);
        expect(validateScenario(big, tables, []).map((i) => i.code)).toContain("too-many-parties");
    });
});

describe("a list that holds one participant", () => {
    const sender = (s: Scenario, to: string) => ok(addParty(s, { from: "n1", to, column: "from", mode: "all" }, tables));
    const crowded = (s: Scenario) => validateScenario(s, tables, []).filter((i) => i.code === "party-single");

    it("reports a sender card that stands for several records, however it got into the plan", () => {
        const s = sender(setCount(plan(1, 1), "n2", 3), "n2");
        expect(crowded(s)).toEqual([{ nodeId: "n1", code: "party-single", column: "from" }]);
    });

    it("reports two cards in the sender list, as it can be in an imported file", () => {
        let s = addNode(plan(1, 1), "contact", { x: 300, y: 300 }).scenario;
        s = sender(s, "n2");
        const twice: Scenario = { ...s, parties: [...(s.parties ?? []), { id: "p9", from: "n1", to: "n3", column: "from", mode: "all" }] };
        expect(crowded(twice)).toHaveLength(1);
        // A new sender takes the place of both.
        const single = ok(addParty(addNode(twice, "account", { x: 0, y: 300 }).scenario, { from: "n1", to: "n4", column: "from", mode: "all" }, tables));
        expect(single.parties?.filter((p) => p.column === "from").map((p) => p.to)).toEqual(["n4"]);
    });

    it("is found without listing the pairs of a link far above the limit", () => {
        const huge = sender(setCount(setCount(plan(1, 1), "n1", 10_000), "n2", 10_000), "n2");
        const started = Date.now();
        expect(crowded(huge)).toHaveLength(1);
        expect(Date.now() - started).toBeLessThan(1000);
    });

    it("accepts one sender for every email, whether one record or several take turns", () => {
        expect(crowded(sender(setCount(plan(3, 1), "n2", 1), "n2"))).toEqual([]);
        const turns = ok(addParty(setCount(plan(5, 1), "n2", 2), { from: "n1", to: "n2", column: "from", mode: "turn" }, tables));
        expect(crowded(turns)).toEqual([]);
        // Several recipients are no problem in a list for many.
        expect(crowded(plan(2, 4))).toEqual([]);
    });
});

describe("plans in files", () => {
    it("keep the links of a collection and read them back", () => {
        const s = plan(2, 3, "turn");
        const parsed = parseCollection(serializeCollection(createCollection("Mails", [s])));
        if (!parsed.ok) throw new Error(parsed.error);
        expect(parsed.collection.scenarios[0]?.parties).toEqual(s.parties);
    });

    it("refuse a link to a card that is not in the plan", () => {
        const collection = createCollection("Mails", [plan(1, 1)]);
        const scenario = collection.scenarios[0] as Scenario;
        const broken = serializeCollection({
            ...collection,
            scenarios: [{ ...scenario, parties: [{ id: "p1", from: "n1", to: "n9", column: "to", mode: "all" }] }],
        });
        const result = parseCollection(broken);
        expect(result).toMatchObject({ ok: false, error: "invalid-content" });
        expect(result.ok ? "" : result.detail).toContain("parties[0]");
    });
});

describe("the lists on an activity card", () => {
    const row = (s: Scenario, column: string, shown: string[] = [column]) => partyRows(s, "n1", tables, shown).find((r) => r.column === column);

    it("are the ones the user put there and the ones that hold a card already, always in the order of the table", () => {
        const s = plan(1, 1);
        expect(partyRows(s, "n1", tables, ["cc", "from"]).map((r) => [r.column, r.links.map((l) => l.to)])).toEqual([
            ["cc", []],
            ["from", []],
            ["to", ["n2"]],
        ]);
        expect(partyRows(s, "n1", tables, ["to", "cc"]).map((r) => r.column)).toEqual(["cc", "to"]);
        // A lookup the user opened is none, and a card that is no activity has none.
        expect(partyRows(s, "n1", tables, ["regardingobjectid"]).map((r) => r.column)).toEqual(["to"]);
        expect(partyRows(s, "n2", tables, ["to"])).toEqual([]);
    });

    it("keep a row for a list the environment does not know, so that its cards can be taken off", () => {
        const s = plan(1, 1);
        const parties = (s.parties ?? []).map((p) => ({ ...p, column: "gone" }));
        expect(partyRows({ ...s, parties }, "n1", tables, [])).toMatchObject([{ column: "gone", list: null, candidates: [] }]);
    });

    it("take every card that can take part and is not in the list yet", () => {
        let s = addNode(plan(1, 1), "account", { x: 300, y: 200 }).scenario;
        s = addNode(s, "new_anfrage", { x: 300, y: 400 }).scenario;
        expect(row(s, "cc")?.candidates.map((n) => n.id)).toEqual(["n2", "n3"]);
        expect(row(s, "to")?.candidates.map((n) => n.id)).toEqual(["n3"]);
    });

    it("take one card only where the list holds one party, the sender", () => {
        let s = addNode(plan(1, 1), "account", { x: 300, y: 200 }).scenario;
        expect(row(s, "from")?.candidates).toHaveLength(2);
        s = ok(addParty(s, { from: "n1", to: "n2", column: "from", mode: "all" }, tables));
        expect(row(s, "from")?.candidates).toEqual([]);
        // Another card takes the place of the first, as a lookup does, and the records take part as before.
        s = setPartyMode(s, row(s, "from")?.links[0]?.id ?? "", "turn");
        s = ok(addParty(s, { from: "n1", to: "n3", column: "from", mode: "all" }, tables));
        expect(row(s, "from")?.links).toMatchObject([{ to: "n3", mode: "turn" }]);
        expect(row(s, "to")?.links.map((l) => l.to)).toEqual(["n2"]);
    });

    it("are what a link between two cards has to choose from, whichever way it was drawn", () => {
        const s = addNode(plan(1, 1), "new_anfrage", { x: 300, y: 200 }).scenario;
        const chosen = (plan: Scenario, source: string, target: string) => {
            const options = linkOptions(plan, source, target, tables);
            expect(new Set(options.map((o) => `${o.from} ${o.to}`)).size).toBeLessThan(2);
            return options[0] && { from: options[0].from, to: options[0].to, columns: options.map((o) => o.column) };
        };
        // The contact is among the recipients already; the sender Dataverse fills itself is no choice.
        const all = { from: "n1", to: "n2", columns: ["regardingobjectid", "bcc", "cc", "from"] };
        expect(chosen(s, "n1", "n2")).toEqual(all);
        expect(chosen(s, "n2", "n1")).toEqual(all);
        // A bound lookup is no choice any more.
        const bound = ok(connect(s, { from: "n1", column: "regardingobjectid", to: "n2" }, tables.email?.lookups ?? []));
        expect(chosen(bound, "n2", "n1")).toEqual({ ...all, columns: ["bcc", "cc", "from"] });
        // An inquiry takes part in nothing, and an existing email takes nobody in.
        expect(linkOptions(s, "n3", "n2", tables).some((o) => o.list)).toBe(false);
        expect(chosen(s, "n1", "n3")).toBeUndefined();
        const mail = addNode(emptyScenario(), "email", { x: 0, y: 0 }).scenario;
        const existing = ok(markExisting(addNode(mail, "contact", { x: 300, y: 0 }).scenario, "n1", true));
        expect(chosen(existing, "n1", "n2")).toBeUndefined();
    });

    it("lose their cards when the column is taken off, the other lists do not", () => {
        const s = ok(addParty(plan(1, 1), { from: "n1", to: "n2", column: "cc", mode: "all" }, tables));
        expect(disconnect(s, "n1", "to").parties?.map((p) => p.column)).toEqual(["cc"]);
        expect(disconnect(disconnect(s, "n1", "to"), "n1", "cc")).not.toHaveProperty("parties");
    });
});

describe("a run", () => {
    it("writes the recipients with the email, in the list they were chosen for", async () => {
        const { result, writer, events } = await run(plan(2, 3));
        expect(events.filter((e) => e.outcome === "failed" || e.outcome === "skipped")).toEqual([]);
        expect(result).toMatchObject({ created: 5, failed: 0, skipped: 0 });
        const mails = [...writer.records].filter(([, r]) => r.table === "email").map(([id]) => id);
        expect(mails).toHaveLength(2);
        for (const id of mails)
            expect(partiesOf(writer, id)).toEqual([
                [2, "contact"],
                [2, "contact"],
                [2, "contact"],
            ]);
        // Three distinct contacts per email.
        for (const id of mails) expect(new Set((writer.parties.get(id) ?? []).map((p) => p.id)).size).toBe(3);
    });

    it("hands the participants out in turn when asked to", async () => {
        const { writer } = await run(plan(4, 2, "turn"));
        const mails = [...writer.records].filter(([, r]) => r.table === "email").map(([id]) => id);
        const taken = mails.map(
            (id) =>
                writer.parties
                    .get(id)
                    ?.map((p) => p.id)
                    .join() ?? "",
        );
        expect(new Set(taken).size).toBe(2);
        expect(mails.every((id) => writer.parties.get(id)?.length === 1)).toBe(true);
    });

    it("takes the sender from the From list, not from the Sender lookup", async () => {
        let s = plan(1, 1);
        s = addNode(s, "account", { x: 300, y: 200 }).scenario;
        s = ok(addParty(s, { from: "n1", to: "n3", column: "from", mode: "all" }, tables));
        const { writer } = await run(s);
        const [mail] = [...writer.records].filter(([, r]) => r.table === "email");
        expect(mail && partiesOf(writer, mail[0])).toEqual([
            [2, "contact"],
            [1, "account"],
        ]);
        expect(Object.keys(mail?.[1].values ?? {}).filter((k) => k.includes("emailsender"))).toEqual([]);
    });

    it("can use a record that already exists as the sender", async () => {
        let s = plan(1, 1);
        s = ok(markExisting(addNode(s, "systemuser", { x: 300, y: 300 }).scenario, "n3", true));
        s = ok(setExistingFilter(s, "n3", tables.systemuser?.columns.find((c) => c.logicalName === "fullname") as ColumnInfo, "Anna Admin"));
        s = ok(addParty(s, { from: "n1", to: "n3", column: "from", mode: "all" }, tables));
        const { writer, result } = await run(s);
        expect(result.failed).toBe(0);
        const [mail] = [...writer.records].filter(([, r]) => r.table === "email");
        expect(mail && partiesOf(writer, mail[0])).toContainEqual([1, "systemuser"]);
    });

    it("creates emails with recipients one by one, because a batch cannot hold the parties", async () => {
        const { writer } = await run(plan(3, 1));
        expect(writer.requests.filter((r) => r.table === "email").map((r) => r.method)).toEqual(["create", "create", "create"]);
    });

    it("skips an email whose recipient could not be created", async () => {
        const writer = createFakeDataverseWriter();
        writer.failNext("contact", "A plug-in refused the contact.");
        const events: RunEvent[] = [];
        const result = await executeRun(plan(2, 1), tables, writer, { seed: 1, now, client: createFakeDataverseClient(), onEvent: (e) => events.push(e) });
        expect(result).toMatchObject({ created: 0, failed: 1, skipped: 2 });
        expect(events.filter((e) => e.nodeId === "n1").map((e) => e.outcome)).toEqual(["skipped", "skipped"]);
    });

    it("hands out a pool of existing records as senders, one after the other", async () => {
        const ids = [1, 2, 3].map((n) => `00000000-0000-4000-8000-00000000b${String(n).padStart(3, "0")}`);
        const environment = {
            ...demoEnvironment,
            records: {
                ...demoEnvironment.records,
                contact: [...(demoEnvironment.records?.contact ?? []), ...ids.map((contactid) => ({ contactid, lastname: "Pool" }))],
            },
        };
        const lastname = tables.contact?.columns.find((c) => c.logicalName === "lastname") as ColumnInfo;
        let s = ok(markExisting(addNode(emptyScenario(), "contact", { x: 0, y: 0 }).scenario, "n1", true));
        s = ok(setPool(ok(setExistingFilter(s, "n1", lastname, "Pool")), "n1", 3, "turn"));
        s = setCount(addNode(s, "email", { x: 300, y: 0 }).scenario, "n2", 4);
        s = ok(addParty(s, { from: "n2", to: "n1", column: "from", mode: "turn" }, tables));
        const writer = createFakeDataverseWriter(environment);
        const result = await executeRun(s, tables, writer, { seed: 1, now, client: createFakeDataverseClient(environment) });
        expect(result.failed).toBe(0);
        const senders = [...writer.records].filter(([, r]) => r.table === "email").map(([id]) => writer.parties.get(id)?.find((p) => p.mask === 1)?.id);
        expect(senders).toEqual([ids[0], ids[1], ids[2], ids[0]]);
    });

    it("creates what is missing when a failed run is continued, with the right participants and nothing twice", async () => {
        const writer = createFakeDataverseWriter();
        writer.failNext("contact", "A plug-in refused the contact.");
        const s = plan(2, 1);
        const first: RunEvent[] = [];
        const options = { seed: 1, now, client: createFakeDataverseClient() };
        await executeRun(s, tables, writer, { ...options, onEvent: (e) => first.push(e) });
        expect(first.filter((e) => e.nodeId === "n1").map((e) => e.outcome)).toEqual(["skipped", "skipped"]);
        const done = first.filter((e): e is CreatedEvent => e.outcome === "created");
        const result = await executeRun(s, tables, writer, {
            ...options,
            resume: { done: new Map(done.map((e) => [recordKey(e), e.id])), statusOnly: new Map(), made: new Map() },
        });
        expect(result).toMatchObject({ created: 3, failed: 0, skipped: 0 });
        const contact = [...writer.records].find(([, r]) => r.table === "contact")?.[0];
        const mails = [...writer.records].filter(([, r]) => r.table === "email");
        expect(mails).toHaveLength(2);
        for (const [id] of mails)
            expect(
                writer.parties
                    .get(id)
                    ?.filter((p) => p.mask === 2)
                    .map((p) => p.id),
            ).toEqual([contact]);
        expect(writer.records.size).toBe(3);
    });
});
