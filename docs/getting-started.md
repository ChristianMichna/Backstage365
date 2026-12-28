# Getting started

From a fresh clone to a first change, in about a quarter of an hour. Nothing here needs an environment or an account.

## 1. See the tools

You need Node 22.13 or newer. The Plugin Toolkit also needs the .NET SDK 8 or newer, on any system.

```bash
npm ci                             # once, in the root folder
cd tools/command-toolkit           # or testdata-designer, plugin-toolkit
npm run dev                        # open the address it prints
```

For the Plugin Toolkit, run `npm run helper` in its folder before that. It builds the part that later runs in the environment, and the window brings it along.

What you see in the browser is the complete tool with a made-up environment behind it. Everything can be clicked, published and deleted, and a reload brings the
environment back to its beginning. What the tool itself has saved stays, such as collections and drafts, until you clear the data of the page. All pictures in
this wiki were taken this way.

## 2. Find the place

```mermaid
flowchart LR
    q{"What do you want to change?"}
    q -- "a text" --> i["src/ui/i18n<br/>English and German"]
    q -- "how something looks" --> u["src/ui"]
    q -- "what happens after a click" --> a["src/app<br/>a store per topic"]
    q -- "what is sent to Dataverse,<br/>or what it means" --> c["src/core"]
    q -- "what an AI can do" --> g["src/core/agent"]
    q -- "how PPTB is asked" --> p["src/adapters/pptb"]
```

All three tools have these folders. [Architecture](architecture.md) says why, and the overview of each tool shows which store is behind which part of the
window: [Testdata Designer](testdata-designer/README.md), [Command Toolkit](command-toolkit/README.md), [Plugin Toolkit](plugin-toolkit/README.md).

## 3. Change something

Write the failing test first. `npm run test:watch` in the folder of the tool runs the ones that are affected while you write. [Testing](testing.md) helps to
choose the kind of test, and [Recipes](how-to.md) has the steps for changes that come up again and again.

At the end run `npm run check` in the folder of the tool. It is what CI runs for the tool, except for the audit of the packages and the checks of the C# part.
Run it in the root folder too: that finds links of this wiki that your change has broken.

## 4. Try it in the ToolBox

```bash
npm run build
```

Then add the folder of the tool as a local tool in PPTB. After another build, load it again there. [Power Platform ToolBox](host.md) tells what is different in
there.

## 5. Open a pull request

As a draft first. CI starts when it is marked as ready, for the tools it touches and for the shared files. The order of the reviews is in
[CLAUDE.md](../CLAUDE.md#pull-requests). A merge changes nothing for the users: that takes a [deployment](delivery.md), started by the owner.

## Where to go next

| You want to                                | Read                                         |
| ------------------------------------------ | -------------------------------------------- |
| Understand what is behind one of the tools | Its overview, then the page of the mechanism |
| Know what Dataverse really does            | [Facts about Dataverse](dataverse.md)        |
| Know why it is not built in another way    | [Decisions](decisions.md)                    |
| Understand a word                          | [Glossary](glossary.md)                      |
