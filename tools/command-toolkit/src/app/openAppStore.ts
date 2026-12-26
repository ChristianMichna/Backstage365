/** "See it in the app" and the trial run: which app, and for a trial run whether the environment gets the page that it needs. */
import { createStore, type StoreApi } from "zustand/vanilla";
import { loadApps, type App, type AppsOfTable } from "../core/apps";
import { appUrl, hasPage, installPage, trialUrl, type Trial } from "../core/openApp";
import type { DataverseActions, DataverseClient, Environment, OpenPage } from "../core/ports";
import type { Table } from "../core/solutions";
import { checkConnection } from "./connection";
import { failureOf, type Loadable } from "./ribbonStore";
import { TIME_LIMIT_MS, within } from "./within";

type Failure = ReturnType<typeof failureOf>;

/** On the way to the app, with the questions the user has to answer first. */
interface Question {
    /** False as long as there may be nothing to ask. */
    isAsked: boolean;
    table: Table;
    environment: Environment;
    /** The button to try. Null when the user only wants to see the app. */
    trial: Trial | null;
    /** The apps to choose from. */
    apps: Loadable<AppsOfTable>;
    /** Whether the page for trial runs is there, if it is needed. The user decides whether the environment gets it, and only one for development can. */
    page: "ready" | "missing" | "installing" | "impossible";
    /** Whether the browser is being asked to open the app. */
    isOpening: boolean;
    /** Why the last step did not work. */
    failure: Failure | null;
}

export interface OpenAppState {
    question: Question | null;
    /** Opens the app at once when there is nothing to ask. */
    look: (table: Table, environment: Environment, trial?: Trial | null) => Promise<void>;
    install: () => Promise<void>;
    open: (app: App) => Promise<void>;
    close: () => void;
}

export interface OpenAppHost {
    client: DataverseClient;
    actions: DataverseActions;
    openPage: OpenPage;
    loadEnvironment: () => Promise<Environment | null>;
    timeLimitMs?: number;
}

/** The owner's rule: the tool brings nothing of its own into other environments. */
export const mayInstall = ({ stage }: Environment) => stage === "Dev";

export function createOpenAppStore(host: OpenAppHost): StoreApi<OpenAppState> {
    const { timeLimitMs = TIME_LIMIT_MS } = host;
    const client: DataverseClient = { getJson: (url) => within(timeLimitMs, host.client.getJson(url)) };

    return createStore<OpenAppState>((set, get) => {
        /** Only the last question counts. The user may have closed it meanwhile. */
        const change = (of: Question, by: Partial<Question>) => {
            const { question } = get();
            if (question?.table !== of.table) return false;
            set({ question: { ...question, ...by } });
            return true;
        };
        const onlyApp = ({ apps }: Question) => (apps.status === "ready" && apps.value.apps.length === 1 ? apps.value.apps[0] : undefined);
        const openOnly = async () => {
            const { question } = get();
            const app = question && onlyApp(question);
            if (app) await get().open(app);
        };

        return {
            question: null,
            async look(table, environment, trial = null) {
                const question: Question = {
                    isAsked: false,
                    isOpening: false,
                    table: { ...table },
                    environment,
                    trial,
                    apps: { status: "loading" },
                    page: "ready",
                    failure: null,
                };
                set({ question });
                const load = async () => {
                    await checkConnection(host, timeLimitMs, environment);
                    const [{ apps, isTableInApp }, isThere] = await Promise.all([loadApps(client, table), trial === null || hasPage(client)]);
                    // A button that only one app shows can only be tried in that.
                    const onlyIn = trial?.onlyInApp ?? null;
                    return { apps: onlyIn === null ? apps : apps.filter(({ name }) => name === onlyIn), isTableInApp, isThere };
                };
                const apps = await load().then((value) => ({ status: "ready" as const, value }), failureOf);
                const isReady = apps.status !== "ready" || apps.value.isThere;
                const page = isReady ? "ready" : mayInstall(environment) ? "missing" : "impossible";
                const isAsked = page !== "ready" || apps.status !== "ready" || apps.value.apps.length !== 1;
                if (change(question, { apps, page, isAsked }) && !isAsked) await openOnly();
            },
            async install() {
                const { question } = get();
                if (question?.page !== "missing") return;
                change(question, { page: "installing", failure: null });
                try {
                    // The user may have given the connection another stage.
                    const environment = await checkConnection(host, timeLimitMs, question.environment);
                    if (!mayInstall(environment)) {
                        change(question, { environment, page: "impossible" });
                        return;
                    }
                    await installPage(host.actions);
                } catch (error) {
                    change(question, { page: "missing", failure: failureOf(error) });
                    return;
                }
                if (change(question, { page: "ready" })) await openOnly();
            },
            async open(app) {
                const { question } = get();
                if (!question || question.isOpening || question.page !== "ready") return;
                const { environment, table, trial } = question;
                change(question, { isOpening: true, failure: null });
                try {
                    await host.openPage(trial ? trialUrl(environment.url, app, table, trial) : appUrl(environment.url, app, table));
                    if (get().question?.table === table) set({ question: null });
                } catch (error) {
                    change(question, { isAsked: true, isOpening: false, failure: failureOf(error) });
                }
            },
            close: () => set({ question: null }),
        };
    });
}
