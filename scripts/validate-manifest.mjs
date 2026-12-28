// Runs pptb-validate in the folder of a tool and fails on every error except an unreachable repository or readmeUrl: none can be reached while the repository
// is private, and a new readmeUrl points at main, so it is not there yet on a branch.
import { spawnSync } from "node:child_process";

const result = spawnSync("npx", ["pptb-validate"], { encoding: "utf8", shell: process.platform === "win32" });
const output = `${result.stdout}${result.stderr}`;
process.stdout.write(output);

const errors = output.split("\n").filter((line) => /❌|Unexpected error/.test(line));
const blocking = errors.filter((line) => !/(repository URL|readmeUrl) is not accessible/.test(line));
if (blocking.length || (result.status !== 0 && errors.length === 0)) process.exit(1);
