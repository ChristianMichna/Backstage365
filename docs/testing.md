# Testing

**The problem.** The tools change real environments, but the tests cannot use one: it is slow, nobody may break it, and CI has no account for it. Tests against
a made-up Dataverse in turn are only as good as that one.

**The idea.** Test the whole tool through its public entrances against a Dataverse in memory, and have one suite of tests make sure that this Dataverse answers like the real
one.

## Which kind of test?

```mermaid
flowchart LR
    q{"What could break?"}
    q -- "a feature" --> i["Integration test<br/>a store or the AI entrance<br/>with the fake"]
    q -- "something for all inputs,<br/>such as: order never matters" --> p["Property test<br/>hundreds of generated cases"]
    q -- "what the user sees or presses" --> u["UI test<br/>roles and visible text"]
    q -- "what Dataverse answers" --> c["Contract test<br/>fake and real environment"]
    q -- "code in the sandbox" --> n["Test in C#<br/>helper/Tests"]
    q -- "what the real app shows" --> r["Recorded answer of the app<br/>as a file"]
```

| Kind        | Folder                               | Runs                                                                              |
| ----------- | ------------------------------------ | --------------------------------------------------------------------------------- |
| Integration | `tests/integration`                  | In every pull request that touches the tool                                       |
| Property    | `tests/properties`                   | The same. With [fast-check](https://fast-check.dev/). The Plugin Toolkit has none |
| UI          | `tests/ui`                           | The same. In a simulated browser, with German texts                               |
| Contract    | `tests/contract`                     | The same against the fake, and by hand against an environment                     |
| Helper      | `helper/Tests` of the Plugin Toolkit | The same. Runs the woven samples on the machine                                   |
| Shared      | `scripts/tests`                      | In every pull request. A moved file breaks a link of this wiki                    |

Most tests are integration tests. They do what a user would do, such as "load, change the text, publish", and look at the result. So the code inside can be rebuilt
without touching them. There are no mocks of our own functions.

## The fake

The fake is an implementation of the doors in `core/ports.ts`, like the one for PPTB. It keeps rows, understands the addresses the core builds, and refuses what
Dataverse refuses. It is also what `npm run dev` shows.

A query the fake does not know is an error. That way nobody forgets the second half of the work:

```mermaid
sequenceDiagram
    participant D as Developer
    participant S as Contract suite
    participant F as Fake
    participant E as Real environment
    D->>S: assertion for the new query
    S->>E: by hand, once
    E-->>S: the real answer
    D->>F: teach it that answer
    S->>F: in every pull request
```

## Against a real environment

Only against a Dev environment nobody minds. In the folder of the tool:

```bash
DATAVERSE_URL=https://yourorg.crm4.dynamics.com npm run test:contract:live
```

| Tool              | Signs in with                                                                                  | What it does there                                                                                                                                                 |
| ----------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Testdata Designer | Azure CLI, a code (`DATAVERSE_AUTH=devicecode`) or an app registration, see its `.env.example` | Reads, and creates a few records it deletes again                                                                                                                  |
| Command Toolkit   | A code to confirm in the browser                                                               | Needs the lab table `cmdkit_lab`. Only reads, unless `DATAVERSE_PUBLISH=1` is set. Then it publishes, puts the table back and leaves the page for trial runs there |
| Plugin Toolkit    | A code to confirm in the browser                                                               | Installs the helper, registers a sample plug-in and takes it away again                                                                                            |

Behind a proxy, set `NODE_USE_ENV_PROXY=1`. A confirmed code is good for one work session. What is kept for that, and where, is on the page
[Security and data](security.md#the-one-exception).

## What CI does

```mermaid
flowchart LR
    ready["Pull request<br/>marked as ready"] --> t{"What has changed?"}
    t -- "tools/testdata-designer" --> a["Check"]
    t -- "tools/command-toolkit" --> b["Code"] & b2["Tests<br/>in several parts"]
    t -- "tools/plugin-toolkit" --> c["Helper, C#"] & c2["Window"]
    t -- "whatever it is" --> d["Shared files,<br/>also this wiki"]
```

A change of `package.json`, the lock file, the settings of Prettier and Stylelint or `validate-manifest.mjs` starts everything.

Everything runs on Linux. That nothing depends on Windows in the C# part is therefore tested, that nothing breaks only on Windows is not.

## Writing one

- Name the behaviour, not the function: "keeps the change when the import is refused".
- UI tests find things like a person does: by role and visible text. No class names and no test ids.
- No test that repeats the implementation. If it can only fail when somebody changes that line, it proves nothing.
- A bug gets a test that fails without the correction.

## In the code

| What                   | Where                                                                                                                                                                                         |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fake                   | [Testdata Designer](../tools/testdata-designer/src/adapters/fake), [Command Toolkit](../tools/command-toolkit/src/adapters/fake), [Plugin Toolkit](../tools/plugin-toolkit/src/adapters/fake) |
| Contract               | [Testdata Designer](../tools/testdata-designer/tests/contract), [Command Toolkit](../tools/command-toolkit/tests/contract), [Plugin Toolkit](../tools/plugin-toolkit/tests/contract)          |
| Recorded answers       | [fixtures](../tools/command-toolkit/tests/fixtures) of the Command Toolkit                                                                                                                    |
| Samples for the helper | [Samples](../tools/plugin-toolkit/helper/Samples)                                                                                                                                             |
| CI                     | [workflows](../.github/workflows)                                                                                                                                                             |
