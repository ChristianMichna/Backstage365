# Architecture

The three tools share no code, but one shape. Whoever knows one of them finds the way in the others.

## Where a tool runs

A tool is a folder with a built web page (`dist/index.html`) and a manifest. The Power Platform ToolBox (PPTB) shows the page in a window of its own and gives
it a few objects: calls to Dataverse for the connection the user has chosen, files, and settings on the computer. PPTB signs in and adds the token to each call.
The tools never see it, and there is no server of ours anywhere.

Every tool has a second entrance, `src/headless.ts`: PPTB loads it without a window when an AI calls the tool. See [AI connection](ai.md).

## Layers

```mermaid
flowchart TB
    main["main.tsx and headless.ts<br/>wire everything together"]
    ui["ui<br/>React window, texts, look"]
    app["app<br/>stores without a framework"]
    core["core<br/>pure TypeScript, knows Dataverse"]
    ports{{"core/ports.ts<br/>the only doors to the outside"}}
    pptb["adapters/pptb<br/>the host"]
    fake["adapters/fake<br/>Dataverse in memory"]
    main --> ui & app & core & pptb & fake
    ui --> app --> core
    ui --> core
    core --- ports
    pptb -. "implements" .-> ports
    fake -. "implements" .-> ports
```

An arrow means "may import". Between the layers ESLint fails on every other one (`eslint-plugin-boundaries`). The adapters may import the types and helpers of
the whole core, and the two entry files are free to import everything. The Command Toolkit has one more folder, `src/helper`, for the page of its
[trial run](command-toolkit/trial-run.md). It may import only itself.

- **The core builds every address itself.** A port only takes a finished one, such as `EntityDefinitions?$select=LogicalName`, and gives back what came. All
  knowledge about Dataverse is therefore in one layer, and the adapters stay thin.
- **Reading and writing are different doors.** Code that only gets a `DataverseClient` cannot change anything, whatever mistake is in it.
- **The stores need no browser.** Most tests drive them directly, without a window.
- **Only `main.tsx` and `headless.ts` choose an adapter.** That is why `npm run dev` can show the whole tool in a plain browser with a made-up environment.

## A fake that cannot drift

Nearly all tests run against a Dataverse in memory. A fake is only worth something as long as it answers like the real thing, and nobody notices when it stops
doing so. So one suite of assertions runs against both:

```mermaid
flowchart LR
    suite["Contract suite<br/>tests/contract"]
    fake["Fake<br/>every pull request"]
    live["Real environment<br/>test:contract:live, by hand"]
    suite --> fake & live
    live -- "answers differently" --> fix["Correct the fake first,<br/>then the tool"]
    fix --> suite
```

The addresses are the same because the core builds them. A new query therefore needs an assertion there. The live run can sign in with a code the owner confirms
in a browser. That is the only place in the repository that keeps a token, for one session, and it is never shipped. The one of the Testdata Designer can also
use the sign-in of the Azure CLI or an app registration.

Some things only the real app can tell, such as which buttons it shows for a certain record. The Command Toolkit keeps what was seen there as a file and tests
its preview against that, see [Reading the bar](command-toolkit/reading.md).

## In the code

|                   | Testdata Designer                                               | Command Toolkit                                               | Plugin Toolkit                                               |
| ----------------- | --------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------ |
| Doors             | [ports.ts](../tools/testdata-designer/src/core/ports.ts)        | [ports.ts](../tools/command-toolkit/src/core/ports.ts)        | [ports.ts](../tools/plugin-toolkit/src/core/ports.ts)        |
| Window            | [main.tsx](../tools/testdata-designer/src/main.tsx)             | [main.tsx](../tools/command-toolkit/src/main.tsx)             | [main.tsx](../tools/plugin-toolkit/src/main.tsx)             |
| Without a window  | [headless.ts](../tools/testdata-designer/src/headless.ts)       | [headless.ts](../tools/command-toolkit/src/headless.ts)       | [headless.ts](../tools/plugin-toolkit/src/headless.ts)       |
| Rules for imports | [eslint.config.js](../tools/testdata-designer/eslint.config.js) | [eslint.config.js](../tools/command-toolkit/eslint.config.js) | [eslint.config.js](../tools/plugin-toolkit/eslint.config.js) |
| Contract          | [tests/contract](../tools/testdata-designer/tests/contract)     | [tests/contract](../tools/command-toolkit/tests/contract)     | [tests/contract](../tools/plugin-toolkit/tests/contract)     |
