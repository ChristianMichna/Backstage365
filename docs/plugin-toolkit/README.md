# Plugin Toolkit

Runs the plug-in build on the disk of a developer in a real Dev environment, without registering it, and shows afterwards what every line did. By default
Dataverse rolls everything back.

![A run that has failed: the inputs on the left, the code with the values beside the lines on the right, variables and calls below](../images/plugin-toolkit-window.png)

## The window

| Area               | What it is for                                                                                                                                      |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Top left           | The build that runs, with the time it was built. A click leads to the project and the helper                                                        |
| Bar with the class | What runs: a Custom API, a registered step, or a class nothing calls yet                                                                            |
| Left, inputs       | What it gets: parameters, a record and its changes, or a real click. Below them the saved inputs                                                    |
| Right, code        | The source with what each line has done beside it. The error stands above it, with the line where it began                                          |
| Bar above the code | Goes through the finished run like a debugger, also backwards, and from breakpoint to breakpoint. Below it the methods that are open at that moment |
| Bottom             | What the run has changed, the variables, the calls to Dataverse with request, answer and duration, and the trace                                    |
| "Earlier runs"     | The runs of the class in view. Two of the same Custom API or step can be compared                                                                   |

## From a build to an answer

```mermaid
flowchart TB
    folder["Folder of the project"] --> build["Newest build"]
    build --> targets["What can run<br/>Custom APIs, steps, classes"]
    targets --> input["Inputs"]
    click["Real click in the app"] --> input
    saved[("Saved inputs")] --> input
    input --> run["Trial run in the sandbox"]
    run --> rec["Recording"]
    rec --> look["Line by line,<br/>forwards and backwards"]
    rec --> compare["Compare with<br/>an earlier run"]
    rec --> check["Same result<br/>as expected?"]
    look -- "correct the code,<br/>build again" --> build
```

| Step                                                | Page                                      |
| --------------------------------------------------- | ----------------------------------------- |
| Finding the build, the callers and the right inputs | [Builds and inputs](builds-and-inputs.md) |
| Running it in the environment without traces        | [Trial run](trial-run.md)                 |
| What stands around a step                           | [Playing a step](steps.md)                |
| Taking the inputs from a click in the app           | [Real clicks](real-clicks.md)             |
| How the lines get into the answer                   | [Recording](recording.md)                 |
| The language window and helper speak                | [Protocol](protocol.md)                   |
| Two runs side by side, wrong names in the code      | [Comparing and checking](comparing.md)    |
| What an AI can do here                              | [AI connection](../ai.md)                 |

## Two halves

The tool has a part in the window and one in the environment. The second one, the helper, is a plug-in in C# that runs other plug-ins.

```mermaid
flowchart TB
    subgraph window["Window, TypeScript"]
        workspace["workspaceStore<br/>environment, helper, project, build"]
        desk["deskStore<br/>what is in view and entered"]
        runs["runStore<br/>runs of this window"]
        capture["captureStore<br/>waits for real clicks"]
        cases["caseStore<br/>saved inputs"]
    end
    subgraph env["Environment, C#"]
        api["plugkit_Run"] --> runner["Runner"]
        runner --> weaver["Weaver and recorder"]
        runner --> step["StepRun, RealCall"]
        api --> names["NameFinder"]
        listen["Listen<br/>only while somebody waits"]
    end
    workspace --> runs
    desk -- "inputs" --> runs
    runs -- "build and inputs" --> api
    capture -- "listen" --> api
    capture -- "calls" --> runs
    cases --> workspace
```

- **A run always uses the newest build.** Before each start the tool looks at the disk. So "build, start" is the whole loop, and no step in between can be
  forgotten. "Refresh" only shows the code earlier, see [Builds and inputs](builds-and-inputs.md#after-a-new-build).
- **The window belongs to one environment.** PPTB can give an open window another connection. Every single request checks that first, and refuses when it is
  another one. Otherwise a run meant for one environment could end in the next.
- **Runs are in memory and nowhere else**, because recordings hold real data. The window keeps the last 20, or two rounds of all saved inputs. The runs of real
  clicks count apart, so that they cannot push out what the user has tried.

## What it leaves where

| Place                         | What                                                                                                                                     |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| The environment               | The helper, a managed solution "Plugin Toolkit". While somebody waits for a click also a step, notes and two settings                    |
| The settings of PPTB, on disk | The last folder, the language, the look, saved inputs with their expected results, and what has to be put back after waiting for a click |
| The folder of the project     | Nothing. The tool only reads there                                                                                                       |

## In the code

| What                     | Where                                                                                                                  |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Wiring the stores        | [App.tsx](../../tools/plugin-toolkit/src/ui/App.tsx)                                                                   |
| Project, build, helper   | [workspaceStore.ts](../../tools/plugin-toolkit/src/app/workspaceStore.ts)                                              |
| What is in view          | [deskStore.ts](../../tools/plugin-toolkit/src/app/deskStore.ts), [work.ts](../../tools/plugin-toolkit/src/app/work.ts) |
| Runs                     | [runStore.ts](../../tools/plugin-toolkit/src/app/runStore.ts)                                                          |
| Bound to one environment | [boundHost.ts](../../tools/plugin-toolkit/src/app/boundHost.ts)                                                        |
| The helper               | [helper/Helper](../../tools/plugin-toolkit/helper/Helper)                                                              |
| Every detail             | [README of the tool](../../tools/plugin-toolkit/README.md)                                                             |
