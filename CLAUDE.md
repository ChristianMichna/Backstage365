# Backstage365

Three Power Platform ToolBox (PPTB) tools in one repository: `tools/testdata-designer`, `tools/command-toolkit` and `tools/plugin-toolkit`. Each has its own
`CLAUDE.md` with its architecture and its product rules. Read it before you change anything in the folder.

- Run `npm ci` here, in the root folder: all tools share one `package-lock.json`. Run every other command in the folder of the tool, such as `npm run check`.
- `scripts/` holds what builds and serves the packages of all tools. `npm run check` in the root folder checks it, and the format of everything outside `tools/`.
- `docs/` is the wiki: how the mechanisms work and why, with diagrams. Read the page of a mechanism before you change it.
- The tools share no code of their windows, on purpose: they look and work too differently, and a change for one must not break another.
- A merge does not reach the team. The workflow `Deploy` does, and only the owner decides when it runs.
- The history of `main` counts the versions of the tools. Never rewrite it.

## How we work

- **Plan first.** Larger changes are planned in the architecture doc of the tool and approved before code is written, UI changes as mockups.
- **Test first, meaningful tests only.** Write the failing test before the code, through public entry points. No tests that restate the implementation or mock
  internals. UI tests use roles and visible text (German), never CSS classes or test ids. Every new Web API query gets an assertion in the contract suite, which
  runs against the fake and a live environment, so that they cannot drift apart.
- **KISS and clean code.** Nothing "for later". Code, comments and docs are English; UI texts come in German and English, and the tools start in English.
- **The wiki stays true.** A pull request that changes a mechanism also changes its page in `docs/`, diagrams included. A new unusual mechanism gets a page. How a
  page is made stands at the end of [docs/README.md](docs/README.md).
- **Checks run in the cloud and never take over the owner's screen.**

## Pull requests

Open a pull request as a draft. It is merged when all of this is done, in this order:

1. **Look.** A change of the look or layout follows the `no-slop-ui` skill. A fresh `design-critic` agent judges it, one run is enough. Its `MUST` findings are fixed.
2. **Average user.** What a user sees in `npm run dev`, texts and errors included, is tried by a fresh `average-user` agent. It runs in cloud sessions only: open
   its window with `node .claude/average-user/window.cjs <url>` in the background, then give it the goal of the pull request in everyday words, without naming a
   button or a way. For the Plugin Toolkit, begin with "You write plug-ins." Fix a `BLOCKS` the pull request caused and try again, at most three runs. If the
   third still has one, the owner decides. A `BLOCKS` that was there before does not hold up the merge: tell the owner. The description names the result.
3. **Review.** A fresh `code-reviewer` agent accepts it, never a review by hand. It only reports; the implementer fixes the findings, and a new fresh reviewer
   checks again until it accepts.
4. **CI.** Bring the branch up to date with `main` and mark the pull request as ready. CI starts only then, for the tools it touches, and does not run again after
   the merge.

## Security

No backend, no telemetry, no external endpoints, fonts self-hosted. The tools never read, log or store tokens; all Dataverse access goes through PPTB. The only
exception is test support, never shipped: the device-code sign-in of the live contract test keeps its refresh token in the temp folder of the machine, for its
owner only, so that one confirmation covers a work session. The owner chose this on 2026-12-16 over a stored password or secret. Nothing else may keep a token.
