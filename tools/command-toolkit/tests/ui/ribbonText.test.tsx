/** The words for rules that few bars have, so no other test meets them. */
import { expect, it } from "vitest";
import type { Check } from "../../src/core/ribbon/conditions";
import { messagesFor } from "../../src/ui/i18n";
import { checkText } from "../../src/ui/ribbonText";

const isActivity = (expected: boolean, inverted: boolean): Check => ({ kind: "tableProperty", of: "primary", property: "IsActivity", expected, inverted });
const may = (privilege: string, inverted = false): Check => ({ kind: "privilege", privilege, table: null, inverted });
const other = (name: string, inverted = false): Check => ({ kind: "other", name, inverted });

it.each<[Check, string]>([
    [isActivity(true, false), "Table is an activity"],
    [isActivity(false, false), "Not: Table is an activity"],
    [isActivity(true, true), "Not: Table is an activity"],
    // Two opposites cancel each other out.
    [isActivity(false, true), "Table is an activity"],
    [may("DocumentGeneration"), "User may create documents from templates"],
    [may("GoOffline2", true), "Not: User has the privilege “GoOffline2”"],
    // What it asks for is not known, so neither is the opposite.
    [other("SkuRule"), "Depends on the edition of Dynamics 365"],
    [other("SkuRule", true), "Depends on the edition of Dynamics 365"],
])("%o reads “%s”", (check, text) => {
    expect(checkText(check, messagesFor("en").checks)).toBe(text);
});
