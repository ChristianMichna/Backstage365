# Backstage365 wiki

How the three tools work inside, above all where they do something unusual. It is for whoever changes the code or wants to know why it looks the way it does.
How to use a tool stands in its own README, and which rules a change has to follow in the `CLAUDE.md` files.

## The map

```mermaid
flowchart TB
    subgraph pc["Computer of the developer"]
        subgraph pptb["Power Platform ToolBox (PPTB)"]
            td["Testdata Designer"]
            ct["Command Toolkit"]
            pt["Plugin Toolkit"]
        end
        local["Local program<br/>D365PluginToolkit.Local"]
        browser["Browser with the real app"]
    end
    subgraph env["Dataverse environment"]
        api["Web API"]
        ribbon["Ribbon and modern commands"]
        page["Page for trial runs<br/>cmdkit_open"]
        helper["Helper<br/>Custom API plugkit_Run"]
    end
    td -- "metadata, records" --> api
    ct -- "reads, checks, publishes, proves" --> ribbon
    ct -. "opens" .-> browser
    browser -- "loads the app through" --> page
    pt -- "build and inputs" --> helper
    pt <-- "breakpoints" --> local
```

The page and the helper come into an environment only when the user installs them, each as a managed solution that can be deleted again. Both only go into Dev
environments. The local program starts only for a run with breakpoints.

## Pages

**All tools**

| Page                            | What it explains                                                                  |
| ------------------------------- | --------------------------------------------------------------------------------- |
| [Architecture](architecture.md) | Layers, ports, the fake environment and the contract that keeps it honest         |
| [AI connection](ai.md)          | What an AI may do in each tool, and where the user has to agree                   |
| [Delivery](delivery.md)         | How a version gets from `main` to the team: one marketplace address for all tools |

**Plugin Toolkit:** runs local plug-in code in a real environment

| Page                                                  | What it explains                                                                         |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| [Trial run](plugin-toolkit/trial-run.md)              | Running a build nobody has registered, and ending it with an error so that nothing stays |
| [Recording](plugin-toolkit/recording.md)              | How every line and variable gets into the recording: the build is rewritten on its way   |
| [Playing a step](plugin-toolkit/steps.md)             | What the helper does in the place of Dataverse, so that a step finds what it expects     |
| [Breakpoints](plugin-toolkit/breakpoints.md)          | Code that stops on the computer while its data lives in transactions that are gone       |
| [Real clicks](plugin-toolkit/real-clicks.md)          | Catching what Dataverse gives a plug-in when somebody clicks in the app                  |
| [Comparing and checking](plugin-toolkit/comparing.md) | Where two runs went different ways, and wrong names found without running the code       |

**Command Toolkit:** edits and publishes the buttons of the command bar

| Page                                                 | What it explains                                                                  |
| ---------------------------------------------------- | --------------------------------------------------------------------------------- |
| [Reading the bar](command-toolkit/reading.md)        | Two sources, one of them undocumented, and a preview tested against the real app  |
| [Drafts](command-toolkit/drafts.md)                  | One model for classic and modern buttons, and own versions of Microsoft's buttons |
| [Publishing](command-toolkit/publishing.md)          | Three imports, one transaction, and why "published" is proven and not reported    |
| [Trial run in the app](command-toolkit/trial-run.md) | The real app running with every write cut off                                     |

**Testdata Designer:** creates chains of test records

| Page                                              | What it explains                                                                       |
| ------------------------------------------------- | -------------------------------------------------------------------------------------- |
| [From plan to records](testdata-designer/plan.md) | Levels, combinations of parents, and values that are the same in preview and run       |
| [The run](testdata-designer/run.md)               | Batches that fall back to single requests, throttling, statuses, going on after a stop |
| [Cleaning up](testdata-designer/cleanup.md)       | Finding every record of a run again without changing the schema                        |
| [Metadata](testdata-designer/metadata.md)         | What the tool reads about a table, and how it shows it at once the next time           |
| [Plan as code](testdata-designer/code-export.md)  | The same run as JavaScript, TypeScript or C#                                           |

## How this wiki stays true

- **A page changes in the pull request that changes what it describes.** The reviewer of every pull request looks for that.
- **One place for one fact.** A page explains why something is the way it is and what must not break. Details that only the code can tell stay in the code, and
  the page links to the file.
- **Every page ends with the files it is about.** A test (`scripts/tests/docs.test.ts`) fails when one of them has moved or when a page is missing in this
  index.
- **A page nobody needs any more is deleted.** Its history stays in git.
- **Diagrams are [Mermaid](https://mermaid.js.org/) in the text**, so that a change of them can be read in the pull request. GitHub draws them.
- Say "measured" only for what was tried in a real environment. Dataverse does many things its documentation does not say.
- A new page is worth it for a mechanism somebody would otherwise have to find out from several files. It tells the problem first, then the idea with a diagram,
  then the rules and the limits.

Plans, measurements and decisions from the beginning are in the German concepts: [Testdata Designer](https://claude.ai/artifact/BVZWS88ker9SWnMG8QAiMN),
[Command Toolkit](https://claude.ai/artifact/KXYPHjnY4P8joNmFxtu4sr), [Plugin Toolkit](https://claude.ai/artifact/BzkVKxDkrTVksuA5XD16J3). Where they and this
wiki differ, the wiki is newer.
