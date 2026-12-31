# Recipes

Steps for changes that come up again and again. A change of code starts with a failing test and ends with `npm run check`, so that is not repeated.

## Ask Dataverse something new

1. Try the address in a browser that is signed in to a Dev environment: `/api/data/v9.2/…`. Ask only for the columns you need.
2. Add an assertion for it to the contract suite, in `tests/contract` of the tool. It fails, because the fake does not know the query.
3. Build the address in `src/core`, never in an adapter or the window, and turn the answer into a type of ours there.
4. Teach the fake the answer.
5. Run the contract against a [real environment](testing.md#against-a-real-environment).

The Command Toolkit and the Plugin Toolkit stop waiting for a query after 30 seconds, although the request itself may go on. If the number of rows depends on
the environment, limit it or load it in pages.

## Write something new to Dataverse

As above, and in addition:

- It needs a door for writing in `core/ports.ts`. Code that only reads does not get it.
- PPTB can give the window another connection. The Plugin Toolkit and the Testdata Designer look before each request whether it is still the same one.
  The Command Toolkit does so for work that takes several requests, such as a publish (`app/connection.ts`), and looks once where there is one. Use the way
  that is there.
- Think of the answer that never comes. The write may have happened, and the window has to say so.
- Write down on [Security and data](security.md#what-is-changed-in-an-environment) what it leaves.

## Change or add a text

Both languages are in `src/ui/i18n`: `en.ts` and `de.ts`. They share one type, so a missing text does not compile. In the Command Toolkit this type is written
out at the top of `en.ts`. The tests read the German ones.

## Give an AI a new action

1. Test it through the entrance an AI uses, like the other tests of the agent in `tests/integration`.
2. Write it in `src/core/agent`. It returns plain data, and errors say what to change.
3. Describe it in `pptb.config.json`. That text is what an assistant gets to know. The Testdata Designer also has a skill for assistants in `agent-skill/`,
   which has to say the same.
4. Add it to the overview for users (`AiGuide.tsx`), and to the picture in [AI connection](ai.md#where-the-line-is).
5. If it writes something that stays, it needs a click of the user in the window.

## Command Toolkit: a new kind of condition

```mermaid
flowchart LR
    f["fixtures<br/>what the app sends<br/>for this rule"] --> r["conditions.ts<br/>read it from XML<br/>and from the app"]
    r --> p["preview.ts<br/>is it met?"]
    r --> e["conditionEditing.ts<br/>which rule and group<br/>write it"]
    r --> m["modernRules.ts<br/>can a modern<br/>button have it?"]
    e --> w["ConditionEditor.tsx<br/>ask the user"]
    r --> t["i18n<br/>say it in words"]
```

Reading comes first, because a rule nobody can edit is still shown. Look in the real app how it behaves: when it is not met, and when it has no answer.

## Command Toolkit: change the page for trial runs

The page is in the environments of the users, so a change needs a new number: raise `VERSION` in [openApp.ts](../tools/command-toolkit/src/core/openApp.ts). The
tool then installs the new page the next time somebody starts a trial run, after asking. Everything in `src/helper` may only import from `src/helper`.

## Plugin Toolkit: change the helper

1. Change the code in `helper/Helper` and add a test in `helper/Tests`. If it needs other code to run, add it to `helper/Samples`.
2. Raise the last number of `HelperVersion` in [Directory.Build.props](../tools/plugin-toolkit/helper/Directory.Build.props).
3. If the recording changes, write the demo data anew: `UPDATE_DEMO=1 dotnet test helper/Tests`.
4. Make sure that the window still works with the older helpers, see [When either side changes](plugin-toolkit/protocol.md#when-either-side-changes).

## Testdata Designer: a new kind of value

1. Give the setting a shape in [model.ts](../tools/testdata-designer/src/core/plan/model.ts) and let
   [collection.ts](../tools/testdata-designer/src/core/plan/collection.ts) read it strictly.
2. Let [fieldSyntax.ts](../tools/testdata-designer/src/core/plan/fieldSyntax.ts) read and write what is typed.
3. Make the value in [setting.ts](../tools/testdata-designer/src/core/generate/setting.ts), with the random numbers it is given.
4. Check in [validation.ts](../tools/testdata-designer/src/core/plan/validation.ts) that it fits the column.
5. Offer it in [valueSuggestions.ts](../tools/testdata-designer/src/ui/valueSuggestions.ts), so that nobody has to know how it is typed.
6. Describe it for an AI in `pptb.config.json` and `agent-skill/`, and in the table on [Values](testdata-designer/values.md#the-box).

An older version of the tool refuses a file with the new kind, so the README of the tool has to say so.

## A new tool

The [README](../README.md#share-the-tools-with-your-team) has the steps for the delivery. In the repository it also needs a folder in `tools/` with a
`CLAUDE.md`, a workflow like those of the others, an overview page here and its place on the [map](README.md#the-map).

## Take the pictures of this wiki again

After a change of the look. They come from the made-up environments, so they never show real data. Names and run ids of the Testdata Designer are different each
time. The script needs Playwright, which our cloud sessions have:

```bash
cd tools/command-toolkit && npm run dev -- --port 5182     # leave it running
node docs/images/take.cjs command-toolkit http://localhost:5182     # in the root folder
```

The script is [take.cjs](images/take.cjs). It clicks through the tool like the texts on the pages say. When it stops, a button has another name now. Look at
every picture before you commit it.

## Write a page

Copy the shape of a page of the same kind, see [How this wiki stays true](README.md#how-this-wiki-stays-true). Draw the diagram first. If that does not work,
the idea is not clear yet. Add it to the index in `docs/README.md`, or a test fails.
