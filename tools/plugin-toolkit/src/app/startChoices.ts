/** What the user has chosen for the window, kept on their computer. The window waits for it, so it never waits long. */
import type { LocalStore } from "../core/ports";
import { within } from "./within";

const KEYS = { language: "language", appearance: "appearance" };
const START_LIMIT_MS = 1_000;

/** Null when there is none in time. */
async function answerOf(ask: () => Promise<unknown>, timeLimitMs: number): Promise<unknown> {
    try {
        return await within(timeLimitMs, ask());
    } catch {
        return null;
    }
}

/** The language as it was kept. An older or newer version of the tool may have written one this one does not speak. */
export const startLanguage = (localStore: LocalStore, timeLimitMs = START_LIMIT_MS): Promise<unknown> =>
    answerOf(() => localStore.get(KEYS.language), timeLimitMs);

/** Whether the window starts dark: as the user has left it, or like the ToolBox when they never picked a look. */
export async function startDark(localStore: LocalStore, loadHostLook: () => Promise<"light" | "dark">, timeLimitMs = START_LIMIT_MS): Promise<boolean> {
    const kept = await answerOf(() => localStore.get(KEYS.appearance), timeLimitMs);
    const look = kept === "light" || kept === "dark" ? kept : await answerOf(loadHostLook, timeLimitMs);
    return look === "dark";
}

export const keepLanguage = (localStore: LocalStore, language: string) => localStore.set(KEYS.language, language);
export const keepLook = (localStore: LocalStore, isDark: boolean) => localStore.set(KEYS.appearance, isDark ? "dark" : "light");
