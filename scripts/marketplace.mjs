// Runs in the folder of a built tool. Writes marketplace/<MARKETPLACE_KEY>/ with the archive the ToolBox installs and the registry.json that lists it. `wrangler deploy` puts it on Cloudflare.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * @typedef {object} Manifest
 * @property {string} name
 * @property {string} version
 * @property {string} displayName
 * @property {string} description
 * @property {string} license
 * @property {{ name: string }[]} contributors
 * @property {Record<string, unknown>} features
 * @property {string[]} files
 * @property {{ readmeUrl: string }} configurations
 */

/** @returns {Manifest} */
function readManifest() {
    const parsed = /** @type {unknown} */ (JSON.parse(readFileSync("package.json", "utf8")));
    return /** @type {Manifest} */ (parsed);
}

/** @param {string[]} args */
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();

/**
 * The version of package.json with the number of commits as its last number: every newer commit is an update, and nobody has to raise it.
 * @param {string} version
 */
function versionOfCommit(version) {
    if (!/\d$/.test(version)) throw new Error(`The version ${version} in package.json has to end in a number.`);
    // A build server may fetch only the newest commit. The count would start again at 1, and the ToolBox would offer no update.
    if (git("rev-parse", "--is-shallow-repository") === "true") git("fetch", "--quiet", "--unshallow", "origin");
    return version.replace(/\d+$/, git("rev-list", "--count", "HEAD"));
}

/**
 * The address of icon.png next to the README. The ToolBox loads pictures only from GitHub and a few other hosts, not from Cloudflare, and shows an SVG from there
 * without its colours. It names the packed commit: with `main` in it, a merge would change the icon for the team without a deployment.
 * @param {string} readmeUrl
 */
function iconOfCommit(readmeUrl) {
    const branch = "/refs/heads/main/";
    if (!readmeUrl.includes(branch)) throw new Error(`The readmeUrl ${readmeUrl} in package.json has to contain ${branch}.`);
    return new URL("icon.png", readmeUrl.replace(branch, `/${git("rev-parse", "HEAD")}/`)).href;
}

const key = process.env.MARKETPLACE_KEY ?? "";
// The ToolBox cannot sign in to a private marketplace, so the address is all that keeps others out. It also logs the address, for some users to its makers,
// and hides only words of 32 or more characters there.
if (!/^[a-zA-Z0-9]{32,}$/.test(key)) throw new Error("Set MARKETPLACE_KEY to at least 32 random letters and digits. It becomes a part of the address.");
if (!existsSync("dist/index.html")) throw new Error("dist/index.html is missing. Run `npm run build` first.");
// The list shows this picture before the installation, and the ToolBox keeps its address for the installed tool. A dead address leaves the tool without its icon.
if (!existsSync("icon.png")) throw new Error("icon.png is missing. It is the icon of the tool in the marketplace, next to its README.");

const source = readManifest();
const manifest = { ...source, version: versionOfCommit(source.version) };
const archive = `${manifest.name}-${manifest.version}.tar.gz`;
const target = join("marketplace", key);
rmSync("marketplace", { recursive: true, force: true });
mkdirSync(target, { recursive: true });

const staging = mkdtempSync(join(tmpdir(), "marketplace-"));
try {
    for (const entry of [...source.files, "LICENSE"]) cpSync(entry, join(staging, entry), { recursive: true });
    writeFileSync(join(staging, "package.json"), JSON.stringify(manifest, null, 4));
    execFileSync("tar", ["-czf", join(target, archive), "-C", staging, "."]);
} finally {
    rmSync(staging, { recursive: true, force: true });
}

const { name: id, displayName: name, description, version, license, features } = manifest;
const authors = manifest.contributors.map((contributor) => contributor.name);
const icon = iconOfCommit(manifest.configurations.readmeUrl);
const tool = { id, name, description, authors, version, icon, downloadUrl: archive, license, features, status: "active" };
writeFileSync(join(target, "registry.json"), JSON.stringify({ tools: [tool] }, null, 4));
console.log(`Packed ${archive}.`);
