/** Both looks have every colour, and what is written in them can be read (WCAG 2.2 AA). */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (file: string) => readFileSync(new URL(`../../src/ui/${file}`, import.meta.url), "utf8");
const rolesOf = (css: string) => new Map([...css.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, role = "", value = ""]) => [role, value.trim()]));

const light = rolesOf(read("theme/studio.css"));
/** The dark one only holds what differs. */
const dark = new Map([...light, ...rolesOf(read("theme/graphit.css"))]);

/** Each text with the surfaces it stands on. */
const TEXTS: Array<[text: string, surfaces: string[]]> = [
    ["text", ["background", "surface", "surface-raised", "surface-active", "accent-surface"]],
    ["text-strong", ["surface-active"]],
    ["text-secondary", ["background", "surface", "surface-raised", "accent-surface"]],
    ["accent-text", ["background", "surface", "surface-raised", "accent-surface"]],
    ["on-accent", ["accent-fill"]],
    ["good", ["surface", "good-surface"]],
    ["warn", ["surface", "surface-raised", "warn-surface"]],
    ["bad", ["surface", "surface-raised", "bad-surface"]],
    ["code-tag", ["surface", "good-surface", "bad-surface", "good-mark", "bad-mark"]],
    ["code-attribute", ["surface", "good-surface", "bad-surface", "good-mark", "bad-mark"]],
    ["code-value", ["surface", "good-surface", "bad-surface", "good-mark", "bad-mark"]],
    ["app-text", ["app-surface", "app-selected"]],
    ["app-warn", ["app-surface", "app-selected"]],
    ["app-header-text", ["app-header"]],
    ["app-header-warn", ["app-header"]],
];
/** Lines and marks that say something. */
const MARKS: Array<[mark: string, surfaces: string[]]> = [
    ["accent", ["background", "surface", "surface-raised"]],
    ["line-off", ["background", "surface"]],
    ["app-own", ["app-surface"]],
    ["app-gone", ["app-surface"]],
    ["app-header-own", ["app-header"]],
    ["app-header-gone", ["app-header"]],
];

function luminance(hex: string) {
    const full = hex.length === 4 ? hex.replace(/[^#]/g, "$&$&") : hex;
    const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((at) => {
        const part = parseInt(full.slice(at, at + 2), 16) / 255;
        return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(one: string, other: string) {
    const [darker = 0, lighter = 0] = [luminance(one), luminance(other)].sort((a, b) => a - b);
    return (lighter + 0.05) / (darker + 0.05);
}

describe.each([
    ["light", light],
    ["dark", dark],
])("the %s look", (_name, roles) => {
    const tooWeak = (pairs: typeof TEXTS, least: number) =>
        pairs.flatMap(([front, backs]) =>
            backs
                .map((back) => ({ pair: `${front} on ${back}`, ratio: contrast(roles.get(front)!, roles.get(back)!) }))
                .filter(({ ratio }) => !(ratio >= least))
                .map(({ pair, ratio }) => `${pair}: ${ratio.toFixed(2)}`),
        );

    it("keeps texts readable", () => {
        expect(tooWeak(TEXTS, 4.5)).toEqual([]);
    });

    it("keeps lines and marks visible", () => {
        expect(tooWeak(MARKS, 3)).toEqual([]);
    });
});

it("has a light and a dark value for every colour of the window", () => {
    const used = new Set([...read("app.css").matchAll(/var\(--([\w-]+)/g)].map(([, role = ""]) => role));
    const sameInBoth = /^(app|brand|font)/;
    const ofDark = rolesOf(read("theme/graphit.css"));
    expect([...ofDark.keys()].filter((role) => !light.has(role))).toEqual([]);
    expect([...light.keys()].filter((role) => used.has(role) && !ofDark.has(role) && !sameInBoth.test(role))).toEqual([]);
});
