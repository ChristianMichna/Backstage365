/**
 * "From a record": reads an existing record and its lookups and replaces the plan on the canvas with a plan like it
 * (see core/derive). Reading and checking happen before the canvas is touched, so a failed attempt leaves the plan alone.
 */
import { createStore } from "zustand/vanilla";
import { readAgentPlan } from "../core/agent";
import { derivePlanFromRecord, findRecords, type DeriveRequest, type FoundRecords } from "../core/derive";
import { messageOf } from "../core/errors";
import type { TableDetail } from "../core/metadata";
import type { DataverseClient } from "../core/ports";
import type { PlanStore } from "./planStore";
import type { TableDetails } from "./tableDetails";

export interface DeriveState {
    status: "idle" | "running" | "failed" | "done";
    /** Why no plan was made: the record is gone, or the text of the error that came from the environment or the plan reader. */
    error: { kind: "gone" } | { kind: "message"; text: string } | null;
    /** The records to choose from: the ones of the table whose `column` contains `text`. */
    find(table: TableDetail, column: string, text: string): Promise<FoundRecords>;
    /** Reads the plan from the record and puts it on the canvas; "done" once it is there. */
    derive(request: DeriveRequest): Promise<void>;
    /** Back to idle. An attempt that is still reading is given up and leaves the canvas alone. */
    reset(): void;
}

export type DeriveStore = ReturnType<typeof createDeriveStore>;

export function createDeriveStore(client: DataverseClient, details: TableDetails, plan: PlanStore) {
    /** The attempt that counts; the answers of an earlier one are dropped. */
    let attempt = 0;
    return createStore<DeriveState>()((set, get) => ({
        status: "idle",
        error: null,
        find: (table, column, text) => findRecords(client, table, column, text),
        async derive(request) {
            if (get().status === "running") return;
            const mine = ++attempt;
            const fail = (error: DeriveState["error"]) => {
                if (mine === attempt) set({ status: "failed", error });
            };
            set({ status: "running", error: null });
            try {
                const derived = await derivePlanFromRecord(client, (table) => details.get(table), request);
                if (mine !== attempt) return;
                if (!derived) return fail({ kind: "gone" });
                const read = readAgentPlan(derived.plan);
                if (!read.ok) return fail({ kind: "message", text: read.error });
                await plan.getState().loadPlan(derived.name, read.scenario);
                if (mine === attempt) set({ status: "done" });
            } catch (error) {
                fail({ kind: "message", text: messageOf(error) });
            }
        },
        reset() {
            attempt++;
            set({ status: "idle", error: null });
        },
    }));
}
