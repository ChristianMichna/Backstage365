# Power Platform ToolBox

The tools live in the [Power Platform ToolBox](https://www.powerplatformtoolbox.com/), PPTB for short. It signs in, holds the connections and shows each tool in
a window. This page collects what we had to learn about it. All of it belongs into `src/adapters/pptb`, and nothing else in a tool should have to know it, with
one exception: [sending a request again](#a-request-that-was-never-sent) has to stand above the check of the connection in two tools.

```mermaid
flowchart LR
    subgraph pptb["PPTB on the computer"]
        subgraph frame["Window of a tool, closed off"]
            page["dist/index.html"]
        end
        host["Host<br/>signs in, holds the token"]
        mcp["MCP server"]
        node["dist/headless.cjs<br/>no window"]
        store[("Settings of the tool")]
        disk[("Folder of the user")]
    end
    ai["AI assistant"] --> mcp --> node
    page -- "dataverseAPI, toolboxAPI" --> host
    node -- "the same objects" --> host
    host -- "with token" --> dv[("Dataverse")]
    host --- store & disk
    node -- "reads" --> disk
```

## Two builds of every tool

| Build               | For            | Special about it                                                                                                                          |
| ------------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `dist/index.html`   | The window     | PPTB loads it from files into a closed-off frame, where modules cause trouble. So it is one classic script, placed at the end of the page |
| `dist/headless.cjs` | Calls of an AI | Runs in Node without a page. PPTB loads it once and keeps it, so a new build needs a restart of PPTB or another folder                    |

A window may load only its own files. Exceptions are declared in `package.json` (`cspExceptions`) and shown to the user. The Command Toolkit has the only one:
the font with Microsoft's icons from the user's own environment.

## What surprises

| PPTB …                                                                                        | So we …                                                                                                                   |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| cannot cancel a request                                                                       | stop waiting after a limit and ignore the late answer, in the Command Toolkit and the Plugin Toolkit                      |
| can give an open window another connection                                                    | check the connection before every step that writes, in two tools before every read too, and refuse when it is another one |
| asks the user when a request to read has a header of its own, and refuses it without a window | never add one to a query                                                                                                  |
| looks for the id of a new record under `<table>id`, which activities do not have              | ask for the name of the id column and read it from the answer                                                             |
| hands a refused transaction back like a good answer                                           | look at the status of every answer in it                                                                                  |
| passes a relative `@odata.id` in a body on, and Dataverse refuses it                          | put the address of the environment in front                                                                               |
| offers no transactions and no batches in its extension for VS Code                            | send single records there, and say that modern buttons need the desktop app                                               |
| does not find a listener again when it shall be removed (1.2.9)                               | keep it and let it do nothing                                                                                             |
| has one place for its objects when an AI makes two calls at once                              | compare the connection with the one the call has named, in the Plugin Toolkit                                             |
| says only "Request failed:" when it could not connect to the environment                      | send the request again, see [below](#a-request-that-was-never-sent)                                                       |
| lets a tool read files only below the folder the user has chosen, while the window is open    | ask for the folder again after a restart, with the last one suggested                                                     |
| shows links in the browser and profile of the connection                                      | open every page through it, so that the user is signed in there                                                           |

In a call of an AI there is no folder the user has chosen. The Plugin Toolkit then reads below the one the assistant names, with Node and not through PPTB.

## A request that was never sent

PPTB sends each request with Node. When a server has more than one address, for example one for IPv4 and one for IPv6, Node tries them one after the other and
gives each try but the last 250 ms. On a computer without IPv6 a single slow connect is enough: the IPv4 address is given up, the IPv6 one cannot be reached, and
the error for both together has no message. So the user reads `Dataverse queryData failed: Request failed:` and nothing after it.

Nothing has left the computer then. So all three tools send the request again, a write too, after a short pause and three times in all. A failure that has a name,
such as a lost connection, may have reached Dataverse and is not treated like this. The same goes for the words behind an error code of Dataverse, which a
plug-in can write. A change is never tried again in another environment than the first, and neither is a read of the Command Toolkit. Only PPTB
itself could give Node more time.

## Settings

Each tool has a store for small values on the computer. It is not shared between computers and not sorted by environment. So the keys contain the address of the
environment where it matters. There is no lock and no message when another window writes. What has to survive that is read again just before each write, see
[Collections and runs](testdata-designer/collections.md#saving-next-to-another-window).

All three tools start light or dark like PPTB until the user picks a look.

## Versions

`features.minAPI` in `package.json` says which PPTB a tool needs: 1.2.2 for the Testdata Designer and the Command Toolkit, 1.2.9 for the Plugin Toolkit, which
reads files. When something is missing in an older one, the tool says so or does without it.

## Trying a tool in the real PPTB

- By hand: `npm run build`, then add the folder of the tool as a local tool.
- From a script: `npm run pptb` in the Testdata Designer connects to a running PPTB through its debug port. No window comes to the front.
- Without any computer: `scripts/cloud-pptb/` of the Testdata Designer builds PPTB from its source and starts it on a Linux server.

The [README of the Testdata Designer](../tools/testdata-designer/README.md#checking-in-the-real-toolbox-test-support) has the commands.

## In the code

| What               | Where                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Adapters           | [Testdata Designer](../tools/testdata-designer/src/adapters/pptb), [Command Toolkit](../tools/command-toolkit/src/adapters/pptb), [Plugin Toolkit](../tools/plugin-toolkit/src/adapters/pptb)                                                                                                                                                                                                                                                        |
| Build for a window | `fixHtmlForPPTB` in [vite.config.ts](../tools/testdata-designer/vite.config.ts) of each tool                                                                                                                                                                                                                                                                                                                                                         |
| Build for an AI    | [vite.headless.config.ts](../tools/testdata-designer/vite.headless.config.ts), `agents.headlessEntry` in [pptb.config.json](../tools/testdata-designer/pptb.config.json)                                                                                                                                                                                                                                                                             |
| Sending again      | [governor.ts](../tools/testdata-designer/src/core/governor.ts), [sendAgain.ts](../tools/command-toolkit/src/adapters/pptb/sendAgain.ts) of the Command Toolkit, [sendAgain.ts](../tools/plugin-toolkit/src/core/sendAgain.ts) of the Plugin Toolkit, above the check of the connection in [boundHost.ts](../tools/plugin-toolkit/src/app/boundHost.ts), so that every try looks again, and in [headless.ts](../tools/plugin-toolkit/src/headless.ts) |
| Time limits        | [within.ts](../tools/plugin-toolkit/src/app/within.ts)                                                                                                                                                                                                                                                                                                                                                                                               |
