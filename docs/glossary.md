# Glossary

Words that mean something special here, or that Microsoft uses in more than one way.

## Dataverse and Dynamics 365

| Word              | Meaning                                                                                                                      |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Alternate key     | Columns that identify a record besides its id                                                                                |
| Bulk delete job   | Dataverse deletes everything a query finds, in the background                                                                |
| Classic command   | A button in the RibbonDiffXml of a table. The old and still common way                                                       |
| Modern command    | A button that is a row of the table `appaction`. Made for the command designer of Microsoft                                  |
| Custom API        | An operation somebody adds to Dataverse, with parameters. A plug-in does the work                                            |
| Display rule      | Condition of a classic command that decides whether the button belongs here                                                  |
| Enable rule       | Condition that decides whether it can be used right now. Today's app hides the button in both cases                          |
| Image             | Copy of a record that Dataverse gives a plug-in: from before the change (pre) or after it (post)                             |
| Managed           | Installed and not meant to be changed. The other kind, unmanaged, is what developers work on                                 |
| Plug-in           | C# class that Dataverse runs when something happens                                                                          |
| Plug-in trace log | Table with traces and errors of plug-ins. With the profiler setting of a step also with its input                            |
| Publish           | Makes a saved change visible in the app. Importing alone does not do it                                                      |
| Ribbon            | The older name of the command bar. All its files still have it                                                               |
| RibbonDiffXml     | The changes of one table to the ribbon of Microsoft, as XML in a solution                                                    |
| Sandbox           | Closed-off process in which Dataverse runs plug-ins. No files, and an end after two minutes                                  |
| Solution          | Package of customizations                                                                                                    |
| Stage             | When a plug-in runs: PreValidation (10) before the transaction, PreOperation (20) before saving, PostOperation (40) after it |
| Step              | Registration of a plug-in: on which message, table, stage and columns                                                        |
| Target            | What a plug-in gets: the record with the columns that change, or a reference to it                                           |
| Web resource      | File in Dataverse, for example a script, a page or an icon                                                                   |

## Backstage365

| Word       | Meaning                                                                                                                      | Page                                                                         |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Card       | One kind of record in a plan, with a number                                                                                  | [Designing](testdata-designer/designing.md)                                  |
| Contract   | Tests that run against the fake and a real environment                                                                       | [Testing](testing.md)                                                        |
| Draft      | Changes to buttons that are not published yet. On this computer only                                                         | [Drafts](command-toolkit/drafts.md)                                          |
| Fake       | Dataverse in memory, for tests and `npm run dev`                                                                             | [Testing](testing.md#the-fake)                                               |
| Governor   | Slows a run down before Dataverse locks the user out                                                                         | [The run](testdata-designer/run.md)                                          |
| Guard      | Script that stops every write in the real app during a trial run                                                             | [Trial run in the app](command-toolkit/trial-run.md)                         |
| Helper     | Solution of the Plugin Toolkit in an environment. Runs builds nobody has registered                                          | [Protocol](plugin-toolkit/protocol.md)                                       |
| Host, PPTB | Power Platform ToolBox, the program the tools run in                                                                         | [Power Platform ToolBox](host.md)                                            |
| Port       | Interface the core uses to reach the outside                                                                                 | [Architecture](architecture.md)                                              |
| Proof      | Looking up after publishing whether the change is in the environment, the solution and the app                               | [Publishing](command-toolkit/publishing.md)                                  |
| Recording  | What every line of a plug-in did, with values and calls                                                                      | [Recording](plugin-toolkit/recording.md)                                     |
| Run prefix | `TDG-` and five characters at the beginning of a name. Finds the records of a run again                                      | [Cleaning up](testdata-designer/cleanup.md)                                  |
| Trial run  | In the Plugin Toolkit: runs a build and rolls everything back. In the Command Toolkit: the real app with every write stopped | [here](plugin-toolkit/trial-run.md) and [here](command-toolkit/trial-run.md) |
| Weaving    | Writing calls of the recorder into a build before it runs                                                                    | [Recording](plugin-toolkit/recording.md)                                     |
