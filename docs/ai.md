# AI connection

PPTB has a server for the Model Context Protocol (MCP). An assistant such as Claude Code connects to it and finds every tool there as one function with an
`action`. The question for each tool was not what an AI could do, but what it may do without somebody agreeing.

## Where the line is

```mermaid
flowchart LR
    ai["AI assistant"] --> mcp["MCP server of PPTB"]
    subgraph headless["headless.ts, without a window"]
        read["Testdata Designer<br/>describe, check"]
        propose["Command Toolkit<br/>read, check, propose"]
        trial["Plugin Toolkit<br/>list, check, run, test,<br/>recording, compare"]
    end
    subgraph window["Window, with the user"]
        confirm["Testdata Designer<br/>run, cleanup"]
        accept["Command Toolkit<br/>take over a proposal, publish"]
        keep["Plugin Toolkit<br/>install the helper, keep data,<br/>real clicks"]
    end
    env[("Dataverse")]
    mcp --> read & propose & trial & confirm
    propose -. "leaves a proposal" .-> accept
    read -- "reads" --> env
    propose -- "reads" --> env
    trial -- "writes, rolled back at the end" --> env
    confirm -- "after a click" --> env
    accept -- "after a click" --> env
    keep -- "after a click" --> env
```

**An AI can keep nothing in an environment without the user.** Each tool gets there in its own way:

- **Testdata Designer:** `run` and `cleanup` open the window with everything filled in. The user confirms like for a plan of their own, and only then the AI
  gets its answer. That can take minutes, so the assistant needs a long timeout. What the user has not allowed in the settings, such as
  [new business units](testdata-designer/designing.md#business-units), is a problem for a plan of an AI too, and the AI cannot change a setting.
- **Command Toolkit:** the AI never gets a way to write. `propose` leaves a plan in the settings on the computer. The window shows it next to the draft, the
  user takes over what they want, and publishes or not.
- **Plugin Toolkit:** the AI may run code, because Dataverse rolls a [trial run](plugin-toolkit/trial-run.md) back. It cannot ask for a run that keeps its data,
  and it works only in Dev environments. What no transaction covers cannot be taken back: calls of other services and writes to elastic or virtual tables, see
  the [limits](plugin-toolkit/trial-run.md#limits). The description of the tool tells the AI so.

## Answers an AI can work with

- **Plain data in English, never the formats of Dataverse.** An assistant that writes RibbonDiffXml by itself makes mistakes nobody sees. It names a button and
  what shall change, and the core makes the XML with the same steps as the window.
- **A plan of the Command Toolkit names the state it was made for** (`version`, from the published ribbon and the draft). When either has changed since, the
  proposal is outdated instead of overwriting something.
- **Errors say what to change.** The AI corrects itself with them, so they name the wrong field, table or column.
- **A recording is read in pieces.** `run` answers with a summary and a number, and `recording` gives a few steps or one call at a time. The last runs are kept
  in memory, and nowhere else.

## In the code

| What                              | Where                                                                                                                                                                                                                           |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What an AI can call, by tool      | `src/core/agent/` of the [Testdata Designer](../tools/testdata-designer/src/core/agent), the [Command Toolkit](../tools/command-toolkit/src/core/agent) and the [Plugin Toolkit](../tools/plugin-toolkit/src/core/agent)        |
| What the AI is told about it      | `pptb.config.json` of the [Testdata Designer](../tools/testdata-designer/pptb.config.json), the [Command Toolkit](../tools/command-toolkit/pptb.config.json) and the [Plugin Toolkit](../tools/plugin-toolkit/pptb.config.json) |
| The window that waits for a click | [agentSession.ts](../tools/testdata-designer/src/app/agentSession.ts)                                                                                                                                                           |
| Proposals                         | [proposals.ts](../tools/command-toolkit/src/core/agent/proposals.ts), [applyPlan.ts](../tools/command-toolkit/src/core/agent/applyPlan.ts)                                                                                      |
