// Stop: before Claude ends a turn, type-check and run the tests related to changed files.
// Exit code 2 keeps Claude working on the failures. stop_hook_active prevents endless loops.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { toolFolder } from "./tool-folder.mjs";

const input = JSON.parse(readFileSync(0, "utf8"));
if (input.stop_hook_active) process.exit(0);

const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
const run = (cwd, cmd, args) => execFileSync(cmd, args, { cwd, stdio: "pipe", encoding: "utf8", shell: process.platform === "win32" });
let changed = [];
try {
    const tracked = run(root, "git", ["diff", "--name-only", "HEAD"]);
    const untracked = run(root, "git", ["ls-files", "--others", "--exclude-standard"]);
    changed = `${tracked}\n${untracked}`
        .split("\n")
        .map((f) => f.trim())
        .filter((f) => /^tools\/[^/]+\/(src|tests)\/.*\.(ts|tsx|css)$/.test(f));
} catch {
    process.exit(0);
}

for (const [folder, files] of Map.groupBy(changed, toolFolder)) {
    const tool = resolve(root, folder);
    try {
        run(tool, "npx", ["tsc", "-p", "tsconfig.json"]);
    } catch (error) {
        console.error(`Type errors in ${folder}:\n${String(error.stdout || error.stderr)}`);
        process.exit(2);
    }
    const related = files.map((file) => relative(folder, file));
    try {
        run(tool, "npx", ["vitest", "related", "--run", "--project", "core", "--project", "ui", "--passWithNoTests", ...related]);
    } catch (error) {
        console.error(`Related tests of ${folder} fail:\n${String(error.stdout || error.stderr).slice(-6000)}`);
        process.exit(2);
    }
}
