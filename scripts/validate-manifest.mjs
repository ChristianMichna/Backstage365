// Runs pptb-validate in the folder of a tool and fails on every error except two:
// - An unreachable repository or readmeUrl. None can be reached while the repository is private, and a new readmeUrl points at main, so it is not there yet on a branch.
// - Our license. The public marketplace of PPTB takes only open source, but our tools are proprietary and reach the team through a private one.
import { spawnSync } from "node:child_process";

const result = spawnSync("npx", ["pptb-validate"], { encoding: "utf8", shell: process.platform === "win32" });
const output = `${result.stdout}${result.stderr}`;
process.stdout.write(output);

const errors = output.split("\n").filter((line) => /❌|Unexpected error/.test(line));
const accepted = /(repository URL|readmeUrl) is not accessible|License "SEE LICENSE IN LICENSE" is not in the approved list/;
const blocking = errors.filter((line) => !accepted.test(line));
if (blocking.length || (result.status !== 0 && errors.length === 0)) process.exit(1);
