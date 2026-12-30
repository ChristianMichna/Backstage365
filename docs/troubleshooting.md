# Troubleshooting

By what somebody sees. Each entry says what is behind it and where to go on. The tools try to explain most of this on their own. If a message does not help, it
is a better idea to improve the message than to add a line here.

## Setting up

| You see                                          | Behind it                                                   | What helps                                                  |
| ------------------------------------------------ | ----------------------------------------------------------- | ----------------------------------------------------------- |
| `npm run dev` of the Plugin Toolkit misses a DLL | The helper is not built yet, and the window brings it along | `npm run helper` in the folder of the tool                  |
| Live contract test cannot reach the environment  | Node ignores the proxy                                      | `NODE_USE_ENV_PROXY=1`                                      |
| CI does not start                                | The pull request is a draft                                 | Mark it as ready                                            |
| PPTB still shows the old version after a build   | It has loaded the old one                                   | Load the tool again there. For calls of an AI, restart PPTB |

## All tools

| You see                                                               | Behind it                                                                  | What helps                                                                                             |
| --------------------------------------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| "… failed: Request failed:" with nothing after it                     | PPTB could not connect, three times in a row. Nothing was sent             | Try again. If it stays, look at the network and the VPN. [Why](host.md#a-request-that-was-never-sent)  |
| "Dataverse is installing … another solution"                          | Only one solution at a time (`0x80071151`), whoever has started it         | Wait a minute                                                                                          |
| No answer within 30 seconds, in the Command Toolkit or Plugin Toolkit | The [limit](host.md#what-surprises) for a query. The request may still run | Try again. If it stays, look for a query without `$select` or a filter                                 |
| The window belongs to another environment than the connected one      | PPTB has given the window a new one while it was open                      | Connect the old environment again, or open the tool anew. In the Testdata Designer save the plan first |
| An AI gets no answer from `run` or `cleanup` of the Testdata Designer | The window waits for the user, and the client gives up earlier             | Raise the time limit of the client to several minutes, see [AI connection](ai.md)                      |
| The marketplace shows no update                                       | A merge deploys nothing                                                    | [Delivery](delivery.md): the workflow "Deploy" has to run                                              |

## Testdata Designer

| You see                                                    | Behind it                                                                            | What helps                                                 |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| "Start run" does nothing                                   | A sentence beside it says why, mostly a problem in the plan                          | The tab "Problems" selects the card                        |
| Records are skipped                                        | The record they point to was not created                                             | Look at the first refused one, then "Continue run"         |
| Many refusals with "Test limits" on                        | That is what they are for: a plug-in or rule does not take such a value              | Set a value for this column, or correct the plug-in        |
| More records than expected                                 | Several links with "for each" [multiply](testdata-designer/plan.md#how-many-records) | Change a link to "in turn"                                 |
| "The table has no writable text column for the run prefix" | Without a prefix nobody finds the records again                                      | [Which column?](testdata-designer/cleanup.md#which-column) |
| A new column is missing                                    | The saved metadata is shown until the new one has arrived                            | Wait a moment, or open the tool again                      |

## Command Toolkit

| You see                                                   | Behind it                                                                                                                                                    | What helps                                                                                                                                     |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Published and proven, but the browser shows the old bar   | The app keeps the bar in the browser, and a reload is not enough                                                                                             | Clear the data of the site, as the tool describes after a publish                                                                              |
| "A part of this ribbon cannot be read"                    | The XML holds something the tool does not know. It would be [deleted](command-toolkit/reading.md#a-part-that-cannot-be-read-is-an-error) by the next publish | Look at the named part. If it is valid, the tool has to learn it                                                                               |
| "Published, but the app does not show everything"         | The data of the app cannot tell about this part, such as a rule nobody uses                                                                                  | Nothing. Sending it again proves nothing either                                                                                                |
| Somebody else has changed the ribbon                      | The environment is not in the state the draft began with                                                                                                     | [Whose change is it?](command-toolkit/drafts.md#whose-change-is-it)                                                                            |
| The button is there in the preview and missing in the app | The preview cannot answer every condition. It marks what it has assumed                                                                                      | Choose the record and the user in [the preview](command-toolkit/reading.md#the-preview). For a function of your own, try the button in the app |
| A function does not work in the trial run                 | It looks for something in `top`, but the app runs in a frame here. Or it opens a new tab, which the trial run stops                                          | [Limits of the trial run](command-toolkit/trial-run.md#limits)                                                                                 |

## Plugin Toolkit

| You see                                    | Behind it                                                                                  | What helps                                                                      |
| ------------------------------------------ | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| "Dataverse still answers with the old one" | Not every server has the new helper yet                                                    | A minute                                                                        |
| No lines, only calls                       | There is no PDB beside the DLL                                                             | Build with debug symbols                                                        |
| No value beside a line                     | It is not certain which line it belongs to, or the 20 seconds for reading values were over | The tab "Variables" has every recorded one                                      |
| Dataverse would not call this step         | None of the columns in the filter has changed                                              | Change one of them, or run it all the same                                      |
| A real click does not arrive               | Dataverse has not taken over the listening yet                                             | Click again after half a minute. [Limits](plugin-toolkit/real-clicks.md#limits) |
| A trial run has left something             | Calls of other services and elastic or virtual tables are in no transaction                | [Limits of the trial run](plugin-toolkit/trial-run.md#limits)                   |
| Saved inputs are "not there any more"      | The step or Custom API is gone, or there are several that fit                              | [Saved inputs](plugin-toolkit/builds-and-inputs.md#saved-inputs)                |
