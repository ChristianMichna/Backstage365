# Facts about Dataverse

What Dataverse and the model-driven app really do, where the documentation is silent or says something else. Everything here was measured in a Dev environment
in December 2026 unless it says otherwise. Microsoft can change it, and the [contract tests](testing.md#against-a-real-environment) are how we would notice.

## Command bar

| Fact                                                                                                                            | What follows                                                              |
| ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| An import takes most broken ribbons without an error                                                                            | The tool [checks](command-toolkit/drafts.md#the-check) everything itself  |
| What is missing in the ribbon of an import is deleted                                                                           | An unread part is an error and never left out                             |
| An import adds and changes texts, but never removes a language                                                                  | [More than one import](command-toolkit/publishing.md#up-to-three-imports) |
| The servers take a new state over one after the other. Most need 1 to 2 seconds, a single one kept old texts for 15 to 20       | The [proof](command-toolkit/publishing.md#the-proof) looks several times  |
| A browser that has shown the bar before keeps the old one after a reload. Service worker and local storage must both be emptied | "See it in the app" says so                                               |
| Commands with `Mscrm.HideOnModern` or `Mscrm.HideOnCommandBar` never reach the app, and neither does a button without a command | Named as not visible, not as missing                                      |
| In a list only the `Sequence` of the button counts. Own ones stand behind those of Microsoft with the same number               | [Order](command-toolkit/buttons.md#the-order-in-the-bar)                  |
| Display and enable rules both hide a button in today's app                                                                      | [Conditions](command-toolkit/conditions.md)                               |

## Plug-ins

| Fact                                                                                                                                                | What follows                                                                |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| An error of a Custom API rolls back everything it has done, and its text comes back complete, 5 MB were fine                                        | The [trial run](plugin-toolkit/trial-run.md)                                |
| A request with a build of 10 MB goes through                                                                                                        | The build travels with each run                                             |
| After an update, some servers run the old version of an assembly for a while                                                                        | [Protocol](plugin-toolkit/protocol.md#when-either-side-changes)             |
| A write that was refused inside the database ends the whole transaction, also when the plug-in catches the error: a missing record, a duplicate key | Whatever comes after it fails too, so the first error is the one to look at |
| A refused read, an unknown column, a wrong type or a text that is too long does not end it                                                          |                                                                             |
| The sandbox runs in UTC and with the culture `en-US`                                                                                                | A plug-in that writes numbers and dates as text sees that here too          |
| A step on Delete runs as SYSTEM from PreOperation on, unless it names a user. `InitiatingUserId` is the caller                                      | [Playing a step](plugin-toolkit/steps.md)                                   |
| A new record has its id before PreValidation. Owner, status, user and times are in `Target` from PreOperation on                                    | The same                                                                    |
| Dataverse keeps the list of steps for some seconds. A deleted one can still run                                                                     | A real click right after a change of steps can still meet the old ones      |
| The trace log needs 0.5 to 28 seconds until it has a call                                                                                           | A step of the helper listens in addition                                    |

## Records

| Fact                                                                                                                                                                                                                                      | What follows                                                                                 |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| A batch for a standard table is one transaction. One wrong record refuses all                                                                                                                                                             | [Batches that fall back](testdata-designer/run.md#batches-that-fall-back)                    |
| A new record always begins in the first status. Some statuses can only be reached with an action of their own                                                                                                                             | [Reaching a status](testdata-designer/run.md#reaching-a-status)                              |
| The lookup "Sender" of an email is taken without an error and not saved                                                                                                                                                                   | Not offered. The sender is the participant "From"                                            |
| Emails with participants are refused in a batch, and a completed activity takes none any more                                                                                                                                             | They are created one by one, with the participants in the same request                       |
| A business unit without the unit above it, a security role or a user without a business unit is refused. The form of Dynamics fills these in, the Web API does not. For a team Dataverse fills in the business unit and the administrator | [A lookup that is left empty](testdata-designer/values.md#a-lookup-that-is-left-empty)       |
| A business unit is deleted only when it is disabled. Disabling one also disables the units below it. A bulk-delete job deletes disabled ones, also when they are nested                                                                   | The [cleanup](testdata-designer/cleanup.md#two-ways-to-delete) disables them first           |
| A new user is refused for many reasons, such as an access mode without a matching licence or "synced with the directory" without an account in Entra ID                                                                                   | A card for an existing user is the safe way                                                  |
| Limits for one user: 6,000 requests in five minutes and 52 or more at the same time, for each server. This is [documented](https://learn.microsoft.com/power-apps/developer/data-platform/api-limits)                                     | [Staying within the limits](testdata-designer/run.md#staying-within-the-limits-of-dataverse) |

## Metadata and solutions

| Fact                                                                                          | What follows                                                         |
| --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| The length, range and options of a column come only with a query for its type                 | [What is asked](testdata-designer/metadata.md#what-is-asked)         |
| Only one solution is installed or removed at a time. Another one is refused with `0x80071151` | "Dataverse is installing another solution"                           |
| Importing something whose deletion was imported but not published fails with `0x80048031`     | Seen when a publish had broken off. Publishing the table first helps |

## Adding a fact

Only what was seen in a real environment, with what follows from it. If the tools depend on it, it also needs an assertion in the contract suite. When a fact
changes, change the line. The old one stays in git.
