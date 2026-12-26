/**
 * The page the tool brings into a development environment for trial runs. It belongs to the same address as the app, so it can do what the tool
 * cannot: look on while the app runs.
 */
import { TEXTS } from "./texts";
import { startTrial } from "./trial";

const message = document.getElementById("message");
const say = (text: string) => {
    if (message) message.textContent = text;
};

/** Dataverse lets a page have no parameter but this one. */
const asked = new URLSearchParams(new URLSearchParams(location.search).get("data") ?? "");
const language = asked.get("language") === "de" ? "de" : "en";
const texts = TEXTS[language];
const get = (name: string, shape: RegExp) => {
    const value = asked.get(name) ?? "";
    return shape.test(value) ? value : "";
};
const ID = /^[0-9a-f-]{36}$/i;
const PLACES = ["form", "view", "subgrid", "top"] as const;
const app = get("app", ID);
const table = get("table", /^\w+$/);
const record = get("record", ID);
const place = PLACES.find((each) => each === asked.get("place")) ?? "view";
const button = asked.get("button");

document.documentElement.lang = language;
if (!app || !button || (!table && asked.has("table"))) say(texts.about);
else {
    const page = record ? `entityrecord&etn=${table}&id=${record}` : `entitylist&etn=${table}`;
    // The bar at the very top belongs to no table.
    const url = `/main.aspx?appid=${app}${table && `&pagetype=${page}`}`;
    // These are only looked up and shown. One with a mistake in it has to stay, so that the page can say that it never started.
    const list = (name: string) => (asked.get(name) ?? "").split(",").filter(Boolean);
    void startTrial({ url, button, label: asked.get("label") || button, place, rules: list("rules"), actions: list("actions") }, texts);
}
