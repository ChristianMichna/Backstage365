/** Bringing a picture from the user's computer into the environment, as the icon of a button. It is there at once and does not wait for a publish. */
import { createStore, type StoreApi } from "zustand/vanilla";
import type { DataverseClient, DataverseWriter, Environment } from "../core/ports";
import type { IconOwner } from "../core/ribbon/restyling";
import { uploadIcon } from "../core/webResources";
import { checkConnection, onlyThere } from "./connection";
import { failureOf, type Loadable, type RibbonState } from "./ribbonStore";
import { TIME_LIMIT_MS, within } from "./within";

type LabelledButton = IconOwner & { label: string };

export interface UploadState {
    /** The last file and its button, with the name of its web resource. */
    upload: { file: string; button: LabelledButton; result: Loadable<string> } | null;
    /** @param environment The one the window was opened for. */
    uploadIcon: (button: LabelledButton, file: Pick<File, "name" | "arrayBuffer">, environment: Environment | null | undefined) => Promise<void>;
    /** The user has seen why it did not work. */
    dismiss: () => void;
}

export interface UploadHost {
    client: DataverseClient;
    actions: DataverseWriter;
    loadEnvironment: () => Promise<Environment | null>;
    timeLimitMs?: number;
}

export function createUploadStore(host: UploadHost, ribbons: Pick<StoreApi<RibbonState>, "getState">): StoreApi<UploadState> {
    const { timeLimitMs = TIME_LIMIT_MS } = host;
    const client: DataverseClient = { getJson: (url) => within(timeLimitMs, host.client.getJson(url)) };
    const actions: DataverseWriter = {
        execute: (name, parameters) => within(timeLimitMs, host.actions.execute(name, parameters)),
        create: (table, row) => within(timeLimitMs, host.actions.create(table, row)),
    };

    return createStore<UploadState>((set, get) => ({
        upload: null,
        async uploadIcon(button, file, environment) {
            const state = ribbons.getState();
            const { solution, table } = state;
            if (!solution || !table || state.own.status !== "ready" || get().upload?.result.status === "loading") return;
            const finish = (result: Loadable<string>) => set({ upload: { file: file.name, button, result } });
            finish({ status: "loading" });
            const replaces = state.iconNow(button);
            try {
                const content = new Uint8Array(await file.arrayBuffer());
                const check = () => checkConnection(host, timeLimitMs, environment);
                const reads: DataverseClient = { getJson: onlyThere(check, (url) => client.getJson(url)) };
                const writes: DataverseWriter = {
                    execute: onlyThere(check, (action, parameters) => actions.execute(action, parameters)),
                    create: onlyThere(check, (into, row) => actions.create(into, row)),
                };
                const name = await uploadIcon(reads, writes, solution, { name: file.name, content });
                await ribbons.getState().takePicture(name, table, button, replaces);
                finish({ status: "ready", value: name });
            } catch (error) {
                finish(failureOf(error));
            }
        },
        dismiss: () => set(({ upload }) => (upload?.result.status === "loading" ? {} : { upload: null })),
    }));
}
