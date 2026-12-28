/** Names that stand for what is another one in every run. */
export const ANY_DATE = "<date>";
/** How the name of a new record begins. */
export const NEW_RECORD = "<new record";

export const hasStandIn = (text: string): boolean => text.includes(ANY_DATE) || text.includes(NEW_RECORD);
