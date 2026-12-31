/** The languages of the tool. A new one is a file like `de.ts` and a line here; the compiler lists what is missing. */
import { createContext, use } from "react";
import { tagOf } from "../languageName";
import { de } from "./de";
import { en, type Messages } from "./en";

export type { Messages } from "./en";

export const CATALOGS = { en, de } satisfies Record<string, Messages>;
export type Locale = keyof typeof CATALOGS;

export const MessagesContext = createContext<Messages>(en);
export const useMessages = () => use(MessagesContext);
export const messagesFor = (locale: Locale): Messages => CATALOGS[locale];

const isLocale = (tag: string): tag is Locale => Object.hasOwn(CATALOGS, tag);

/** The words for the things the tool writes into an environment, by the code of one of its languages. */
export function messagesOfCode(code: string | undefined, otherwise: Messages): Messages {
    const tag = code === undefined ? undefined : tagOf(code);
    return tag !== undefined && isLocale(tag) ? CATALOGS[tag] : otherwise;
}

/** The language the user has picked when the tool speaks it, else English, whatever the system speaks. */
export const localeOf = (language: string | null): Locale => (language !== null && isLocale(language) ? language : "en");
