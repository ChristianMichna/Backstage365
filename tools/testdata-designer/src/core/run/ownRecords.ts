/**
 * The user a run creates its records as, and the business unit of that user: what a required lookup to a user or a business
 * unit gets when its card leaves it empty (see ownRecordOf). Both are read in one query, only when a card needs them.
 */
import { messageOf } from "../errors";
import type { OwnRecord, TableDetail } from "../metadata";
import { ownLookups, type PlanNode, type Scenario } from "../plan";
import type { DataverseClient } from "../ports";
import type { UnresolvedRecord } from "./existing";

/** Where the id of each stands in the row of the user, and the entity set it is bound through. */
export const OWN_RECORDS: Readonly<Record<OwnRecord, { column: string; entitySet: string }>> = {
    businessunit: { column: "_businessunitid_value", entitySet: "businessunits" },
    systemuser: { column: "systemuserid", entitySet: "systemusers" },
};

/** The query for the user with this id, or for the signed-in user; answers one row with both columns of OWN_RECORDS. */
export function ownRecordsUrl(userId?: string): string {
    const filter = userId === undefined ? "Microsoft.Dynamics.CRM.EqualUserId(PropertyName='systemuserid')" : `systemuserid eq ${userId}`;
    return `systemusers?$select=systemuserid,_businessunitid_value&$filter=${filter}`;
}

/** The bindings of the lookups a card leaves to the user; `idOf` gives the id, which generated code knows only when it runs. */
export function ownBindings(scenario: Scenario, node: PlanNode, detail: TableDetail, idOf: (own: OwnRecord) => string): Record<string, string> {
    return Object.fromEntries(
        ownLookups(scenario, node, detail).map(({ lookup, own }) => [
            `${String(lookup.targets[0]?.navigationProperty)}@odata.bind`,
            `/${OWN_RECORDS[own].entitySet}(${idOf(own)})`,
        ]),
    );
}

/** The ids of the user and the business unit when a card needs them, or the cards that cannot be created without. */
export async function resolveOwnRecords(
    scenario: Scenario,
    tables: Readonly<Record<string, TableDetail>>,
    client: DataverseClient | undefined,
    userId: string | undefined,
): Promise<{ ids: ReadonlyMap<OwnRecord, string>; unresolved: UnresolvedRecord[] }> {
    const ids = new Map<OwnRecord, string>();
    const cards = scenario.nodes.filter((node) => {
        const detail = tables[node.table];
        return detail && ownLookups(scenario, node, detail).length > 0;
    });
    if (cards.length === 0) return { ids, unresolved: [] };
    try {
        if (!client) throw new Error("There is no connection to look up the user and the business unit.");
        const { value } = (await client.getJson(ownRecordsUrl(userId))) as { value?: Array<Record<string, unknown>> };
        for (const own of ["businessunit", "systemuser"] as const) {
            const id = value?.[0]?.[OWN_RECORDS[own].column];
            if (typeof id !== "string") throw new Error("Dataverse did not say who the user is and which business unit the user belongs to.");
            ids.set(own, id);
        }
        return { ids, unresolved: [] };
    } catch (error) {
        return { ids, unresolved: cards.map((node) => ({ nodeId: node.id, message: messageOf(error) })) };
    }
}
