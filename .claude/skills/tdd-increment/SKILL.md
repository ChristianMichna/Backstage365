---
name: tdd-increment
description: Build one feature slice of the Testdata Designer test-first, from approved plan to green checks and PR. Use when starting any new feature or behaviour change.
---

# TDD increment

All paths and commands are those of `tools/testdata-designer`.

1. **Confirm the plan.** The slice must be described in the architecture doc and approved. If it is not, stop and
   write the plan first (scope, ports touched, Web API queries, UI states, tests).
2. **Write failing tests first** (or delegate to the `test-author` agent):
   - integration test through the public entry point against the fake environment,
   - contract assertion for every new Web API query in `tests/contract/dataverseContract.ts`,
   - property test where the input space is large,
   - UI test by role and visible text (`locale="de"`) for every new visible state (loading, empty, error, ready).
   Run them and check they fail for the expected reason.
3. **Implement the smallest change** that makes them pass, layer by layer: core, adapters (pptb and fake), app
   store, ui. Keep core pure.
4. **Refactor** while green. Remove dead code (`npm run knip`).
5. **Check everything:** `npm run check`. If a live environment is available, also
   `DATAVERSE_URL=… npm run test:contract:live`.
6. **Update docs:** architecture doc if ports or models changed, DESIGN.md if tokens or components changed.
7. **Open a draft PR** with a summary of behaviour, tests and anything still open, and take it through the steps under "Pull
   requests" in the root `CLAUDE.md`. Fix every must-fix and should-fix finding, or answer why not.
