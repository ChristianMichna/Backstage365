/**
 * Linking two cards without naming a column (a line drawn from card to card, a suggestion in the inspector): which lookups
 * the store offers for the pair, and what it links when there is only one way. Read from the demo environment's metadata.
 */
import { describe, expect, it } from "vitest";
import { createFakeDataverseClient } from "../../src/adapters/fake/fakeDataverseClient";
import { createPlanStore } from "../../src/app/planStore";
import { createTableDetails } from "../../src/app/tableDetails";
import { en } from "../../src/ui/i18n/en";
import { memoryFiles } from "../support/memoryFiles";

async function plan(...tables: string[]) {
    const store = createPlanStore(createTableDetails(createFakeDataverseClient()), memoryFiles(null).files, en.defaults);
    for (const table of tables) await store.getState().addTable(table);
    const offered = (from: string, to: string) =>
        store
            .getState()
            .linkOptions(from, to)
            .map((o) => `${o.from}.${o.column} -> ${o.to}`);
    const links = () => store.getState().scenario.edges.map((e) => `${e.from}.${e.column} -> ${e.to}`);
    return { store, offered, links };
}

describe("linking two cards", () => {
    it("offers every free lookup of the first card, the required one first", async () => {
        const { store, offered } = await plan("contact", "new_anfrage");
        expect(offered("n2", "n1")).toEqual(["n2.new_kundeid -> n1", "n2.new_ansprechpartnerid -> n1", "n2.new_vermittlerid -> n1"]);
        store.getState().connect("n2", "new_kundeid", "n1");
        expect(offered("n2", "n1")).toEqual(["n2.new_ansprechpartnerid -> n1", "n2.new_vermittlerid -> n1"]);
    });

    it("links the other way round when only the other card has a lookup that fits", async () => {
        const { store, offered, links } = await plan("contact", "new_anfrage");
        expect(offered("n1", "n2")).toEqual(offered("n2", "n1"));
        expect(store.getState().connectAny("n1", "n2")).toBe(true);
        expect(links()).toEqual(["n2.new_kundeid -> n1"]);
    });

    it("offers nothing that would form a loop, for a card with itself or for tables without a lookup to each other", async () => {
        const { store, offered } = await plan("account", "contact", "pricelevel");
        expect(offered("n2", "n2")).toEqual([]);
        expect(offered("n2", "n3")).toEqual([]);
        store.getState().connectAny("n2", "n1");
        expect(offered("n1", "n2").every((o) => o.startsWith("n2."))).toBe(true);
        expect(store.getState().connectAny("n2", "n2")).toBe(false);
        expect(store.getState().problem?.code).toBe("self-reference");
    });

    it("says why two cards cannot be linked", async () => {
        const { store } = await plan("account", "contact", "new_anfrage", "pricelevel");
        const refused = (from: string, to: string) => {
            expect(store.getState().connectAny(from, to)).toBe(false);
            return store.getState().problem?.code;
        };
        expect(refused("n1", "n4")).toBe("no-free-lookup");
        store.getState().connect("n2", "parentcustomerid", "n1");
        // Linked already; that the account's own lookup would close a circle is not what the user asked about.
        expect(refused("n1", "n2")).toBe("already-associated");
        store.getState().useExisting("n2", true);
        store.getState().remove("n1");
        store.getState().useExisting("n3", true);
        expect(refused("n2", "n3")).toBe("existing-record");
    });

    it("names a loop that goes through other cards", async () => {
        const { store } = await plan("account", "contact", "account", "contact");
        store.getState().connect("n1", "primarycontactid", "n2");
        store.getState().connect("n2", "parentcustomerid", "n3");
        store.getState().connect("n3", "primarycontactid", "n4");
        expect(store.getState().connectAny("n4", "n1")).toBe(false);
        expect(store.getState().problem?.code).toBe("cycle");
    });

    it("does not claim that there is no lookup while a table of either card could not be read", async () => {
        const details = createTableDetails(createFakeDataverseClient());
        const get = details.get.bind(details);
        let failing = "new_anfrage";
        details.get = (table) => (table === failing ? Promise.reject(new Error("offline")) : get(table));
        const store = createPlanStore(details, memoryFiles(null).files, en.defaults);
        await store.getState().addTable("contact");
        await store.getState().addTable("new_anfrage");
        expect(store.getState().connectAny("n1", "n2")).toBe(false);
        expect(store.getState().problem?.code).toBe("metadata-missing");
        // The contact's own lookup would do, but whether the account has one as well is not known.
        const half = createPlanStore(details, memoryFiles(null).files, en.defaults);
        await half.getState().addTable("contact");
        failing = "account";
        await half.getState().addTable("account");
        expect(half.getState().linkOptions("n1", "n2")).toEqual([]);
    });

    it("lets a card for an existing record only be pointed to", async () => {
        const { store, offered } = await plan("contact", "new_anfrage");
        store.getState().useExisting("n2", true);
        expect(offered("n2", "n1")).toEqual([]);
        store.getState().useExisting("n2", false);
        store.getState().useExisting("n1", true);
        expect(offered("n1", "n2")[0]).toBe("n2.new_kundeid -> n1");
    });
});

describe("where a card lands that was added without a place", () => {
    it("keeps room for a link between two columns, so linking does not move the card", async () => {
        const { store } = await plan("account", "contact");
        const [first, second] = store.getState().scenario.nodes.map((n) => n.position);
        expect((second?.x ?? 0) - ((first?.x ?? 0) + 300)).toBeGreaterThanOrEqual(100);
        store.getState().connectAny("n2", "n1");
        expect(store.getState().scenario.nodes[1]?.position).toEqual(second);
    });

    it("never lands on another card, also when that one grew or an earlier one was removed", async () => {
        const { store } = await plan("account", "contact");
        store.getState().setCardSizes({ n1: { width: 300, height: 400 }, n2: { width: 300, height: 60 } });
        await store.getState().addTable("lead");
        store.getState().remove("n2");
        await store.getState().addTable("task");
        const [account, ...others] = store.getState().scenario.nodes;
        for (const other of others) {
            const besides = Math.abs(other.position.x - (account?.position.x ?? 0)) >= 300;
            expect(besides || other.position.y >= (account?.position.y ?? 0) + 400).toBe(true);
        }
        const places = store.getState().scenario.nodes.map((n) => `${String(n.position.x)}/${String(n.position.y)}`);
        expect(new Set(places).size).toBe(places.length);
    });

    it("leaves the cards above room to grow, also while their metadata is still on its way", async () => {
        const store = createPlanStore(createTableDetails(createFakeDataverseClient()), memoryFiles(null).files, en.defaults);
        await Promise.all(["salesorder", "account", "contact", "opportunity"].map((table) => store.getState().addTable(table)));
        const places = store.getState().scenario.nodes.map((n) => n.position);
        for (const a of places)
            for (const b of places) {
                if (a === b || Math.abs(a.x - b.x) >= 300) continue;
                // A card with its head and four rows.
                expect(Math.abs(a.y - b.y)).toBeGreaterThanOrEqual(160);
            }
    });

    it("keeps the same room for a card that is added for a lookup", async () => {
        const { store } = await plan("account", "new_anfrage", "lead");
        store.getState().setCardSizes(Object.fromEntries(["n1", "n2", "n3"].map((id) => [id, { width: 300, height: 60 }])));
        // The new contact belongs left of the request, where the account and the lead stand already.
        await store.getState().connectNew("n2", "new_kundeid", "contact");
        const [account, , lead, contact] = store.getState().scenario.nodes.map((n) => n.position);
        for (const other of [account, lead]) expect(Math.abs((contact?.y ?? 0) - (other?.y ?? 0))).toBeGreaterThanOrEqual(160);
    });

    it("leaves a gap alone that the card would outgrow once its required lookups show", async () => {
        const { store } = await plan("account", "contact", "lead", "task");
        store.getState().setCardSizes(Object.fromEntries(["n1", "n2", "n3", "n4"].map((id) => [id, { width: 300, height: 60 }])));
        store.getState().remove("n2");
        await store.getState().addTable("salesorder");
        const order = store.getState().scenario.nodes.at(-1);
        const task = store.getState().scenario.nodes.find((n) => n.id === "n4");
        const besides = Math.abs((order?.position.x ?? 0) - (task?.position.x ?? 0)) >= 300;
        expect(besides || (order?.position.y ?? 0) >= (task?.position.y ?? 0) + 60).toBe(true);
    });
});
