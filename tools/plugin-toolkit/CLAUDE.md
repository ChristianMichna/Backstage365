# D365 Plugin Toolkit

A Power Platform ToolBox (PPTB) tool that runs local plug-in code directly in a Dev environment and shows what every line did. Plan, measurements and
decisions live in the concept (Claude Doc, German): https://claude.ai/artifact/BzkVKxDkrTVksuA5XD16J3. Read it before larger changes. The approved mockups:
https://claude.ai/artifact/Ji7fMw5Zy8yKtLLfVyZAbC.

`npm run check` runs everything CI runs for the window, `dotnet test helper/Tests` the tests of the helper. `DATAVERSE_URL=… npm run test:contract:live` runs the
contract against a real environment.

## Layers of the window (enforced by eslint-plugin-boundaries)

- `src/core/` pure TypeScript: talking to the helper, finding a build, reading a recording. No DOM, no host globals, no `fetch`. Reaches the outside only
  through `src/core/ports.ts`.
- `src/adapters/` port implementations. `pptb/` is the host, `node/` the disk for a run without a window, `fake/` a small company in memory for tests and
  `npm run dev`. Its recordings are written by the helper (`helper/Tests/DemoTests.cs`). May import `core`.
- `src/app/` framework-free stores (zustand vanilla). May import `core`.
- `src/ui/` React window, texts (`i18n/`) and look (`theme/`, the only place for colours). May import `core` and `app`, never `adapters`.
- `src/main.tsx` wires the adapters into the window: PPTB in the build, the demo in `npm run dev`.
- A run with breakpoints is `src/core/debug.ts` (the talk with `helper/Local`) and `src/app/debugStore.ts`. Its result is a normal run in `runStore`. The version of
  the program in `pptb.config.json` is always the one of the helper.
- `src/headless.ts` is the entry for an AI (PPTB's MCP server), declared in `pptb.config.json`. What it can do lives in `src/core/agent/`.
- `virtual:helper` (`scripts/helperFile.ts`) is the built helper with its version. `src/core/helperSolution.ts` packs it into the solution the tool installs.

## The helper (`helper/`, C#)

- `Helper/` is the plug-in behind the Custom API `plugkit_Run`, one signed file for .NET Framework 4.6.2. It gets a build with the call, puts a call of the
  recorder before every line (`Weaver.cs`, Mono.Cecil), runs it in the transaction of the call and answers with the recording. A trial run ends with an error on
  purpose, because only that rolls everything back.
- `Local/` runs the sources of the helper on the computer of the user (.NET 8), so that a run can stop at a breakpoint. The window talks to it over JSON-RPC
  (`Rpc.cs`), and passes its calls on to the helper in the environment (`Calls.cs`), which takes everything back. PPTB starts it only as a public package of
  nuget.org: `publish-local.yml` in the public repository D365-Plugin-Toolkit publishes it, after its `helper/` was
  replaced with this one, only when the owner says so, because a version can never be changed or deleted there. Never put the SDK of Microsoft into it, its licence does not
  allow that. `PACKAGE.md` is what customers read about it, so keep it true.
- `Samples/` are builds the way a user has them. A new kind of code gets a sample there first.
  `Samples/Corrected` is Sales after a correction, to compare two runs.
- `Tests/` runs the sources of the helper under modern .NET, against a few rows in memory. `dotnet test helper/Tests` needs
  `dotnet build -c Release helper/Samples/Sales` once before.
- Raise the last number of `HelperVersion` in `helper/Directory.Build.props` with every change of the helper. Environments keep the one they have until the
  user updates it, so the window must work with every helper from `OLDEST` in `src/core/helper.ts` on, and a helper with every older window of the same first
  number. What an old helper lacks is left out, and the window says there that a new one has it. Raise `OLDEST` only when nothing works otherwise: that stops
  every user until they have updated.

The rules in the root `CLAUDE.md` say how we work.

## Rules that must not be broken

- **Recording never changes what the code does.** The recorder reads fields and never properties, and walks through no sequence that is not there yet.
- **Nothing stays unless the user says so.** A run is a trial with rollback by default. Only the user starts a run that keeps its data, never an AI.
- Waiting for a real call changes settings of the environment and puts a step of the helper there (`src/core/capture.ts`). They are noted before they are
  changed, and always put back. That step never makes the change of a user fail.
- **Dev environments only.** The tool refuses every connection that PPTB does not call a Dev environment.
- The Custom API asks for the privilege to create plug-in assemblies. Whoever has it could register the code anyway.
- Recordings hold real data. They stay on the user's computer, except for the parts an AI of the user asks for. On the way through PPTB they are packed so
  that no log or telemetry can read them.
- Licences: only what may be given away for free. No copyleft in the tool, and not Microsoft's own debugger, which may only run in Microsoft's products.
