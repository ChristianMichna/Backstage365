# D365 Testdata Designer

A Power Platform ToolBox (PPTB) tool for Dynamics 365 CE / Dataverse. Developers design chains of test records
linked by lookups (drag and drop), run them in one click and clean them up later with a bulk-delete job that
matches the run prefix in the primary name column (`TDG-<RunID>-`).

The full architecture lives in the "Architektur" Claude Doc (https://claude.ai/artifact/BVZWS88ker9SWnMG8QAiMN).
Product truth is in `PRODUCT.md`, the visual system in `DESIGN.md`. Read them before larger changes.

Its old name, `dataverse-testdata-designer`, stays the `name` in `package.json` and that of its Cloudflare worker. PPTB takes it as the id of the tool: with another
one the team would get a second tool, without the saved collections.

## Commands

| Task                                             | Command                                                                                                                                               |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Everything CI runs                               | `npm run check`                                                                                                                                       |
| Tests (core + ui)                                | `npm test` · `npm run test:core` · `npm run test:ui` · `npm run test:watch`                                                                           |
| Contract against a real environment              | `DATAVERSE_URL=https://org.crm4.dynamics.com npm run test:contract:live`; sign-in via `az login`, or `DATAVERSE_AUTH=devicecode` (see `.env.example`) |
| Types / lint / styles / format                   | `npm run typecheck` · `npm run lint` · `npm run lint:styles` · `npm run format`                                                                       |
| Dead code                                        | `npm run knip`                                                                                                                                        |
| Check in the real PPTB without taking the screen | `npm run pptb -- launch\|targets\|snapshot\|shot` (CDP, see README "Checking in the real ToolBox")                                                    |
| Dev server with the demo environment             | `npm run dev`                                                                                                                                         |
| Build + PPTB manifest check                      | `npm run build && npm run validate`                                                                                                                   |
| Restore third-party agent skills                 | `npm run skills:install` in the root folder                                                                                                           |

## Layers (enforced by eslint-plugin-boundaries)

- `src/core/` pure TypeScript: metadata model, search, plan model, generators, executor, `export` (the plan as JavaScript, TypeScript or C# for end-to-end tests), and `agent` (the use
  cases an AI gets through MCP: read a plan, describe tables, check a plan, read a cleanup request). No DOM, no host
  globals, no `fetch`. Talks to the outside only through the ports in `src/core/ports.ts`.
- `src/adapters/` port implementations: `pptb/` (host APIs) and `fake/` (in-memory Dataverse for tests and the
  dev server). May import `core`.
- `src/app/` framework-free stores (zustand vanilla) that orchestrate core use cases. May import `core`.
- `src/ui/` React components, CSS and themes. May import `core` and `app`, never `adapters`.
- `src/main.tsx` is the composition root and wires adapters into the app. `src/headless.ts` is the second one, for
  automated runs by AI agents (PPTB MCP); `vite.headless.config.ts` builds it to `dist/headless.cjs`, `pptb.config.json`
  declares the contract.

## How we work

The rules in the root `CLAUDE.md` apply. For this tool also:

- Tests go through `loadTableCatalog`, the stores and rendered components against the fake environment (render `App` with `locale="de"`). Property tests
  (fast-check) cover search and generators.
- Use the `tdd-increment` skill for a new feature slice.
- Check UI behaviour with headless Playwright against `npm run dev`. For the real PPTB, attach over CDP with `npm run pptb` (needs PPTB started once with the debug
  port, so ask Christian to close it first). Remote Control only for what neither covers (e.g. a first sign-in).

## Product rules that must not be broken

- Generic for any table: never special-case customer table names. Metadata decides everything.
- A table can have any number of lookups, including several to the same target table. The same table may appear
  as several plan nodes with an alias. Edges are unique by (from node, lookup column).
- Every statecode/statuscode must be settable, including special transitions (salesorder fulfill/cancel, quote
  win/close, opportunity win/lose, incident close, lead qualify) and EnforceStateTransitions.
- Plans are exportable/importable collection files. They are never stored in this repo.

## Design and theming

- Own design "Soft Studio" (see `DESIGN.md`; chosen 2026-12-19, it replaced "Werkbank Kompakt"). Not Fluent UI. The `no-slop-ui` skill says how to avoid generic AI-UI
  patterns. Follow it for all UI work, together with the modern-web-guidance skill; the impeccable skill and `npm run design:scan` are a second opinion.
- Colors, fonts, radii and shadows only via semantic role variables (`var(--accent)` …). Raw values live only in
  `src/ui/theme/themes/*.css`; stylelint blocks color literals elsewhere.
- A new theme = one CSS file + one entry in `src/ui/theme/themes.ts`. `tests/theme/themes.test.ts` checks that
  every role exists and that text contrast meets WCAG AA.
- UI text comes in German and English; code, comments and docs are English. The tool starts in English for
  everyone (owner's decision, 2026-12-16), whatever the system language is; a language the user saved in the
  `language` preference wins when the tool speaks it.
- No literal UI text in components: every text lives in the catalogs in `src/ui/i18n/` (`en.ts` defines the shape,
  `de.ts` must satisfy it) and is read with `useMessages()`. A new language = one file like `de.ts` + one line in
  `src/ui/i18n/index.ts`; the compiler lists what is missing. Keep metadata from Dataverse (table and column names) as it is.

## PPTB specifics

- Use the pptb-tool-dev skill for host APIs. `window.dataverseAPI.queryData(url)` runs a GET relative to
  `api/data/v9.x/` and works in the desktop app and the VS Code extension.
- The VS Code extension has no `executeBatch`; the executor must fall back to single requests.
- Live checks in the cloud: `scripts/cloud-pptb/cloud-pptb.mjs` runs PPTB itself (see README, "Live check without a desktop"). Sign-in is a device code the owner enters once; never ask for credentials in chat. While it runs, PPTB holds a short-lived access token in its own store under `/tmp` (no refresh token); `stop` deletes it.
- Build output is an IIFE bundle without module scripts (see `fixHtmlForPPTB` in `vite.config.ts`).
