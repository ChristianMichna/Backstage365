/** What the user wants to see of the tool. It is kept on their computer, for every environment. */
import { createStore } from "zustand/vanilla";
import type { LocalStore } from "../core/ports";
import { messageOf } from "../core/errors";
import { within } from "./within";

/** What only shows when the user wants it. Whatever a ribbon holds stays in it either way. */
export const FEATURES = ["languages", "combining", "actions", "trial", "technicalNames", "classicButtons", "noAnswer"] as const;
export type Feature = (typeof FEATURES)[number];

const KEYS = { features: "settings", language: "language", appearance: "appearance" };

const START_LIMIT_MS = 1_000;

/** Null when there is none in time. */
async function answerOf(ask: () => Promise<unknown>, timeLimitMs: number): Promise<unknown> {
    try {
        return await within(timeLimitMs, ask());
    } catch {
        return null;
    }
}

/** The language the window starts in, as the user has left it. Null when they never picked one, or the computer does not tell: the window waits for this. */
export async function startLanguage(localStore: LocalStore, timeLimitMs = START_LIMIT_MS): Promise<string | null> {
    const kept = await answerOf(() => localStore.get(KEYS.language), timeLimitMs);
    return typeof kept === "string" ? kept : null;
}

/** Whether the window starts dark: as the user has left it, or like the ToolBox when they never picked a look. */
export async function startDark(localStore: LocalStore, loadHostLook: () => Promise<"light" | "dark">, timeLimitMs = START_LIMIT_MS): Promise<boolean> {
    const kept = await answerOf(() => localStore.get(KEYS.appearance), timeLimitMs);
    const look = kept === "light" || kept === "dark" ? kept : await answerOf(loadHostLook, timeLimitMs);
    return look === "dark";
}

export interface SettingsState {
    /** "all" also takes in what a later version adds. */
    features: "all" | readonly Feature[];
    /** The one the window speaks. Null for the default. */
    language: string | null;
    isDark: boolean;
    /** Why the computer does not keep the choice. */
    failure: string | null;
    load(): Promise<void>;
    show(features: SettingsState["features"]): void;
    toggle(feature: Feature): void;
    speak(language: string): void;
    darken(isDark: boolean): void;
}

export const isShown = ({ features }: Pick<SettingsState, "features">, feature: Feature) => features === "all" || features.includes(feature);

/** What an older or newer version of the tool has written may name other features. */
function featuresIn(kept: unknown): SettingsState["features"] {
    const features = typeof kept === "object" && kept !== null && "features" in kept ? kept.features : null;
    if (features === "all") return "all";
    return Array.isArray(features) ? FEATURES.filter((feature) => features.includes(feature)) : [];
}

export function createSettingsStore(localStore: LocalStore, { language = null, isDark = false }: Partial<Pick<SettingsState, "language" | "isDark">> = {}) {
    let saving = Promise.resolve();
    let isChosen = false;
    return createStore<SettingsState>()((set, get) => {
        const keep = (key: string, value: unknown) => {
            // One after the other, so that the last choice is the one that stays.
            saving = saving.then(async () => {
                try {
                    await localStore.set(key, value);
                    set({ failure: null });
                } catch (error) {
                    set({ failure: messageOf(error) });
                }
            });
        };
        return {
            features: [],
            language,
            isDark,
            failure: null,
            async load() {
                try {
                    const features = featuresIn(await localStore.get(KEYS.features));
                    // The user may have been faster.
                    if (!isChosen) set({ features });
                } catch (error) {
                    if (!isChosen) set({ failure: messageOf(error) });
                }
            },
            show(features) {
                isChosen = true;
                set({ features });
                keep(KEYS.features, { features });
            },
            toggle(feature) {
                const features = FEATURES.filter((each) => isShown(get(), each) !== (each === feature));
                get().show(features.length === FEATURES.length ? "all" : features);
            },
            speak(language) {
                set({ language });
                keep(KEYS.language, language);
            },
            darken(isDark) {
                set({ isDark });
                keep(KEYS.appearance, isDark ? "dark" : "light");
            },
        };
    });
}
