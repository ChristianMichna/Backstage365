/** What the user lets plans do. A setting of the tool, never part of a plan: a plan from somebody else or from an AI cannot allow itself anything. */
export interface PlanRules {
    /** Plans may create business units. They stay in the environment's hierarchy and take part in its security, so most people never want new ones. */
    createBusinessUnits: boolean;
}

export const DEFAULT_RULES: PlanRules = { createBusinessUnits: false };

/** The preference that keeps `createBusinessUnits`. */
export const CREATE_BUSINESS_UNITS_KEY = "createBusinessUnits";

/** The rules from what is saved under that key; anything but a saved yes is a no. */
export const rulesFrom = (saved: unknown): PlanRules => ({ createBusinessUnits: saved === true });

/** True when a card of the table can only stand for a record that exists already. */
export const onlyExisting = (table: string, rules: PlanRules): boolean => table === "businessunit" && !rules.createBusinessUnits;
