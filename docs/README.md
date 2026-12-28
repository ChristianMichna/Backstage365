# Backstage365 wiki

Three tools for developers of Dynamics 365 and Dataverse, and how they work inside: what they are made of, why they are made that way, and what must not break.

| [Testdata Designer](testdata-designer/README.md)                                                    | [Command Toolkit](command-toolkit/README.md)                                                                  | [Plugin Toolkit](plugin-toolkit/README.md)                                                          |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| [![Cards with links on a canvas](images/testdata-designer-window.png)](testdata-designer/README.md) | [![A button with its conditions and its click](images/command-toolkit-window.png)](command-toolkit/README.md) | [![Code with the values of every line](images/plugin-toolkit-window.png)](plugin-toolkit/README.md) |
| Creates chains of test records and cleans them up                                                   | Edits and publishes the buttons of the command bar                                                            | Runs local plug-in code in a real environment                                                       |

## I want to …

| …                                                                            | Start with                                 |
| ---------------------------------------------------------------------------- | ------------------------------------------ |
| see the tools and change something                                           | [Getting started](getting-started.md)      |
| understand one of the tools                                                  | Its overview, one click on a picture above |
| do something others have done before, such as a new query, text or AI action | [Recipes](how-to.md)                       |
| know which test to write                                                     | [Testing](testing.md)                      |
| find out why something does not work                                         | [Troubleshooting](troubleshooting.md)      |
| tell somebody what the tools do with their data                              | [Security and data](security.md)           |
| know what Dataverse really does                                              | [Facts about Dataverse](dataverse.md)      |
| know why it is not built in another way                                      | [Decisions](decisions.md)                  |
| look up a word                                                               | [Glossary](glossary.md)                    |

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
```

The page and the helper come into an environment only when the user installs them, each as a managed solution that can be deleted again. Both only go into Dev
environments.

## All pages

**Beginning**

| Page                                  | What it is for                                         |
| ------------------------------------- | ------------------------------------------------------ |
| [Getting started](getting-started.md) | From a clone to a first change, without an environment |
| [Recipes](how-to.md)                  | Steps for changes that come up again and again         |
| [Testing](testing.md)                 | Which kind of test, the fake, the real environment, CI |
| [Troubleshooting](troubleshooting.md) | By what somebody sees                                  |

**All tools**

| Page                                  | What it explains                                                                  |
| ------------------------------------- | --------------------------------------------------------------------------------- |
| [Architecture](architecture.md)       | Layers, ports, the fake environment and the contract that keeps it honest         |
| [Power Platform ToolBox](host.md)     | The program around the tools, and what surprises about it                         |
| [AI connection](ai.md)                | What an AI may do in each tool, and where the user has to agree                   |
| [Security and data](security.md)      | Where data goes, what is stored, which privileges are needed                      |
| [Delivery](delivery.md)               | How a version gets from `main` to the team: one marketplace address for all tools |
| [Decisions](decisions.md)             | What we chose, what else was possible, and what it costs                          |
| [Facts about Dataverse](dataverse.md) | Measured, because no documentation says so                                        |
| [Glossary](glossary.md)               | Words of Microsoft and of our own                                                 |

**Testdata Designer**

| Page                                                     | What it explains                                                                       |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| [Overview](testdata-designer/README.md)                  | The window, the way from an idea to records, the stores                                |
| [Designing a plan](testdata-designer/designing.md)       | Cards and links, one way to change them, and how they are laid out                     |
| [Values](testdata-designer/values.md)                    | Where a value comes from, short forms, extreme values, and why nobody gets mail        |
| [From plan to records](testdata-designer/plan.md)        | Levels, combinations of parents, and values that are the same in preview and run       |
| [The run](testdata-designer/run.md)                      | Batches that fall back to single requests, throttling, statuses, going on after a stop |
| [Cleaning up](testdata-designer/cleanup.md)              | Finding every record of a run again without changing the schema                        |
| [Collections and runs](testdata-designer/collections.md) | Saving without losing what another window or a newer version has saved                 |
| [Metadata](testdata-designer/metadata.md)                | What the tool reads about a table, and how it shows it at once the next time           |
| [Plan as code](testdata-designer/code-export.md)         | The same run as JavaScript, TypeScript or C#                                           |

**Command Toolkit**

| Page                                                          | What it explains                                                                  |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| [Overview](command-toolkit/README.md)                         | The window, the way of a change, the stores                                       |
| [Reading the bar](command-toolkit/reading.md)                 | Two sources, one of them undocumented, and a preview tested against the real app  |
| [Buttons and clicks](command-toolkit/buttons.md)              | Order, menus, functions with their parameters, and changing what Microsoft made   |
| [Conditions](command-toolkit/conditions.md)                   | From a question to the right rule, and what happens when a rule has no answer     |
| [Icons and languages](command-toolkit/icons-and-languages.md) | Showing the real icons, and texts in several languages                            |
| [Modern commands](command-toolkit/modern.md)                  | The same button in another form, and the bar of the whole app                     |
| [Drafts](command-toolkit/drafts.md)                           | One model for classic and modern buttons, and own versions of Microsoft's buttons |
| [Publishing](command-toolkit/publishing.md)                   | Three imports, one transaction, and why "published" is proven and not reported    |
| [Trial run in the app](command-toolkit/trial-run.md)          | The real app running with every write cut off                                     |

**Plugin Toolkit**

| Page                                                     | What it explains                                                                             |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| [Overview](plugin-toolkit/README.md)                     | The window, the way from a build to an answer, the two halves                                |
| [Builds and inputs](plugin-toolkit/builds-and-inputs.md) | Finding the newest build and what calls it, and inputs that mean what they say               |
| [Trial run](plugin-toolkit/trial-run.md)                 | Running a build nobody has registered, and ending it with an error so that nothing stays     |
| [Protocol](plugin-toolkit/protocol.md)                   | What window and helper say to each other, and how both can change                            |
| [Recording](plugin-toolkit/recording.md)                 | Rewriting a build so that it records every line, and going through that like with a debugger |
| [Playing a step](plugin-toolkit/steps.md)                | What the helper does in the place of Dataverse, so that a step finds what it expects         |
| [Real clicks](plugin-toolkit/real-clicks.md)             | Catching what Dataverse gives a plug-in when somebody clicks in the app                      |
| [Comparing and checking](plugin-toolkit/comparing.md)    | Where two runs went different ways, and wrong names found without running the code           |

## How this wiki stays true

- **A page changes in the pull request that changes what it describes.** The reviewer of every pull request looks for that.
- **One place for one fact.** A page explains why something is the way it is and what must not break. Details that only the code can tell stay in the code, and
  the page links to the file.
- **Every page about a mechanism ends with the files it is about.** A test (`scripts/tests/docs.test.ts`) fails when one of them has moved or when a page is
  missing in this index.
- **A page nobody needs any more is deleted.** Its history stays in git.
- **Diagrams are [Mermaid](https://mermaid.js.org/) in the text**, so that a change of them can be read in the pull request. GitHub draws them.
- Say "measured" only for what was tried in a real environment. Dataverse does many things its documentation does not say.
- **A page is of one kind.** Mixing them makes a page nobody finishes:

| Kind        | Answers                     | Here                                      |
| ----------- | --------------------------- | ----------------------------------------- |
| Tutorial    | How do I begin?             | Getting started                           |
| Recipe      | How do I do this one thing? | Recipes, Troubleshooting                  |
| Explanation | How does it work, and why?  | The pages of the mechanisms, Decisions    |
| Reference   | What exactly?               | Protocol, Facts about Dataverse, Glossary |

- **Pictures come from the made-up environments** and are taken by a [script](how-to.md#take-the-pictures-of-this-wiki-again), never from a real one.
- A new page is worth it for a mechanism somebody would otherwise have to find out from several files. It tells the problem first, then the idea with a diagram,
  then the rules and the limits.

Plans, measurements and decisions from the beginning are in the German concepts: [Testdata Designer](https://claude.ai/artifact/BVZWS88ker9SWnMG8QAiMN),
[Command Toolkit](https://claude.ai/artifact/KXYPHjnY4P8joNmFxtu4sr), [Plugin Toolkit](https://claude.ai/artifact/BzkVKxDkrTVksuA5XD16J3). Where they and this
wiki differ, the wiki is newer.
