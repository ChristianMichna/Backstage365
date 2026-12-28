# Security and data

What the tools can reach, what they store, and who has to agree. Written for whoever has to decide whether they may be used, and for whoever changes something about it.

## Where data goes

```mermaid
flowchart LR
    subgraph pc["Computer of the user"]
        subgraph pptb["PPTB"]
            host["Host<br/>has the token"]
            tool["Tool<br/>never sees it"]
            store[("Settings<br/>of the tool")]
        end
        files[("Files the<br/>user picks")]
        ai["AI assistant<br/>only if connected"]
    end
    env[("Dataverse environment<br/>of the user")]
    tool <--> host <--> env
    tool <--> store
    tool <--> files
    ai <-- "asks a tool" --> tool
```

There is no arrow to us. The tools have no server, send no statistics and call no other address. Fonts and libraries are part of the package. PPTB is a program of its own
with its own rules, and it loads the tools and their icons from the [marketplace](delivery.md). When a user connects an AI assistant, what the tools answer goes to that assistant and so to its provider: metadata, buttons and
the values in recordings.

## What is on the computer

In the settings of PPTB, as plain text. Whoever can read the profile of the user can read it.

| Tool              | What                                                                                                              | Real data in it?                                  |
| ----------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| Testdata Designer | Saved collections, last 20 runs (names and ids of created records, messages), names of tables and columns, layout | Only what the user typed or derived from a record |
| Command Toolkit   | Drafts, history of the ribbon of each table, last proposal of an AI, settings                                     | No records, but scripts and names of the customer |
| Plugin Toolkit    | Last folder, saved inputs with their expected results, and what must be put back after waiting for a click        | Yes, the inputs the user has saved                |

Recordings and real clicks are only in memory and gone when the window closes, because they hold whatever the plug-in has seen.

## What is changed in an environment

| Tool              | Without asking again              | After a click of the user                                                                         | Goes away                                                                              |
| ----------------- | --------------------------------- | ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Testdata Designer | Nothing                           | Creates records, deletes those of a run                                                           | By the cleanup                                                                         |
| Command Toolkit   | Nothing                           | Publishes buttons, uploads pictures, adds a table to a solution, installs the page for trial runs | Buttons: an older version from the history. The solutions of the tool: in its settings |
| Plugin Toolkit    | Trial runs, which are rolled back | Installs the helper, keeps the data of a run, listens to real clicks                              | The helper: delete it in the tool or as a solution. Listening is undone by the tool    |

The helper and the page for trial runs can only be installed where the connection in PPTB is marked as "Dev". The Plugin Toolkit runs nothing at all anywhere else. That mark is set by the user in PPTB.
It protects against a mistake and not against intent.

## Who may do what

A tool can never do more than the signed-in user. Some features need a privilege not everybody has:

| Feature                                             | Needs                                                                                                        |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Publishing buttons, installing helper or page       | Importing solutions and publishing customizations                                                            |
| Running a build                                     | `prvCreatePluginAssembly`. Who has it could register the same plug-in anyway, so the helper opens no new way |
| Trial run of a step after saving, skipping plug-ins | `prvBypassCustomBusinessLogic` or the older one for plug-ins only                                            |
| Creating records as somebody else                   | "Act on Behalf of Another User"                                                                              |
| Recording real clicks                               | Changing steps and the settings of the environment                                                           |

## An AI

It gets no way to write anything that stays without a click of the user, see [Where the line is](ai.md#where-the-line-is). The token of the call, which PPTB hands to the tool, is not used.
Only the name of the action goes into the log of PPTB, not the input.

## The marketplace

PPTB cannot sign in to a private marketplace. The address contains a long random key and is therefore a secret of the team. It must not be in the wiki, an issue, a log or a
picture. The packages contain no secrets, so a leaked address is annoying and no disaster. A new key ends it.

## The one exception

The tests against a real environment sign in by themselves, without PPTB. After a confirmed code they keep the refresh token in the temp folder of the machine,
readable for its owner only, so that one confirmation is enough for a work session. This code is in `tests/` and never shipped. The script that runs PPTB on a server for
checks keeps no refresh token. PPTB itself has a short-lived access token there while it runs, and `stop` deletes its folder. Nothing else may keep a token.

## What must not break

- No request to any address except the connected environment. No analytics, no fonts from the web, no "check for updates".
- No token in a variable of a tool, a log, a message or a file.
- Text from an environment is data. It is shown as text and never as HTML, and never run.
- A picture for this wiki or for an issue shows the made-up environment, never one of a customer.
- A new permission, a new exception for the window or a new place for data is on this page in the same pull request.

## In the code

| What                           | Where                                                                                                                                                  |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Doors to the outside           | `core/ports.ts` of each tool, see [Architecture](architecture.md#in-the-code)                                                                          |
| Only in Dev environments       | [environment.ts](../tools/plugin-toolkit/src/core/environment.ts), `mayInstall` in [openAppStore.ts](../tools/command-toolkit/src/app/openAppStore.ts) |
| Privilege for running a build  | [helperSolution.ts](../tools/plugin-toolkit/src/core/helperSolution.ts)                                                                                |
| Hides the secure configuration | [SecretText.cs](../tools/plugin-toolkit/helper/Helper/SecretText.cs)                                                                                   |
