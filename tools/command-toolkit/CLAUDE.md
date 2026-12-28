# D365 Command Toolkit

A Power Platform ToolBox (PPTB) tool that replaces the Ribbon Workbench. Plan, measurements and decisions live in the architecture concept (Claude Doc,
German): https://claude.ai/artifact/KXYPHjnY4P8joNmFxtu4sr. Read it before larger changes.

`npm run check` runs everything CI runs except `npm run audit:prod`. `DATAVERSE_URL=… npm run test:contract:live` runs the contract against a real environment.

## Layers (enforced by eslint-plugin-boundaries)

- `src/core/` pure TypeScript: XML, ribbon model, loading. No DOM, no host globals, no `fetch`. Reaches the outside only through `src/core/ports.ts`.
- `src/adapters/` port implementations. `pptb/` is the host, `fake/` an in-memory Dataverse for tests and `npm run dev`. May import `core`.
- `src/app/` framework-free stores (zustand vanilla). May import `core`.
- `src/ui/` React window, texts (`i18n/`) and look (`theme/`, the only place for colours). May import `core` and `app`, never `adapters`.
- `src/helper/` the page the tool brings into a Dev environment for a trial run: it runs the app without saving. It is built into one
  text (`virtual:helper-page`, `scripts/helperPage.ts`) and imports nothing of the tool. Raise `VERSION` in `src/core/openApp.ts` when it changes.
- `src/headless.ts` is the entry for an AI (PPTB's MCP server), declared in `pptb.config.json`. What it can do lives in `src/core/agent/`.
- `src/main.tsx` wires the adapters into the window: PPTB in the build, demo data in `npm run dev`.

## How we work

The rules in the root `CLAUDE.md` apply. For this tool also:

- Tests go through public entry points such as `createRibbonStore`, with property tests where the input space is large.
- `tests/fixtures/realApp.json` holds what the real app showed; the preview must match it.

## Rules that must not be broken

- **A corrupt ribbon is never published.** Dataverse accepts most broken ribbons without an error, so the tool must check everything itself. A part the tool
  cannot read or does not know is an error, never something to leave out: whatever is missing from an import is deleted.
- **"Published" means proven:** the change was found in the environment, the solution and the data of the app.
- No query may keep the user waiting longer than 30 seconds, and only what the user looks at is loaded.
- An AI may propose changes to the draft. Only the user publishes or rolls back.
- Modern commands (`appactions`) are parts of the same draft, marked with `modern`. They go out as changes of rows in one transaction, never in the import:
  all of them arrive or none. A classic command never gets a rule of a modern one, nor the other way round.
- No solution exports.
- `GetClientMetadata` is undocumented. Nothing but the bar and the proof that a change reached the app may depend on it.
- Command Bar Studio is AGPL: never copy code from it.
