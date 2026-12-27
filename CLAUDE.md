# D365 tools

Three Power Platform ToolBox (PPTB) tools in one repository. Each folder in `tools/` is a tool with its own `CLAUDE.md`, whose rules are binding there. Read it
before you change anything in the folder: `tools/testdata-designer`, `tools/command-toolkit`, `tools/plugin-toolkit`.

- Run `npm ci` here, in the root folder: all tools share one `package-lock.json`. Run every other command in the folder of the tool, such as `npm run check`.
- The tools share no code of their windows, on purpose: they look and work too differently, and a change for one must not break another.
- Open a pull request as a draft and mark it as ready after the review has accepted it. CI starts only then, and only for the tools it touches. Nothing runs
  again after the merge, so bring the branch up to date with `main` before that.
- The history of `main` counts the versions of the tools. Never rewrite it.
