import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "..", "..");
const docs = join(root, "docs");
const pages = readdirSync(docs, { recursive: true, encoding: "utf8" })
    .filter((name) => name.endsWith(".md"))
    .map((name) => join(docs, name));

/** The files and folders of the repository a page links to, without the heading after a #. Links into the web are left out. */
function linksOf(page: string): string[] {
    const targets = [...readFileSync(page, "utf8").matchAll(/\]\(([^)\s#]+)[^)\s]*\)/g)].map(([, target]) => target!);
    return targets.filter((target) => !/^https?:/.test(target)).map((target) => join(dirname(page), target));
}

describe("The wiki in docs/", () => {
    it("links only to files that exist, so that a page about moved or deleted code is noticed", () => {
        const broken = pages.flatMap((page) =>
            linksOf(page)
                .filter((target) => !existsSync(target))
                .map((target) => `${relative(root, page)} -> ${relative(root, target)}`),
        );
        expect(broken).toEqual([]);
    });

    it("lists every page in its index", () => {
        const listed = linksOf(join(docs, "README.md"));
        const missing = pages.filter((page) => page !== join(docs, "README.md") && !listed.includes(page));
        expect(missing.map((page) => relative(root, page))).toEqual([]);
    });
});
