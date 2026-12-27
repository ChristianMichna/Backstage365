# D365 tools for the Power Platform ToolBox

Three tools for developers of Dynamics 365 and Dataverse, in one repository. Each is built, checked and released on its own.

| Tool                                          | What it does                                                                                  |
| --------------------------------------------- | --------------------------------------------------------------------------------------------- |
| [Testdata Designer](tools/testdata-designer)  | Designs chains of test records by drag and drop, creates them in one click and cleans them up |
| [D365 Command Toolkit](tools/command-toolkit) | Edits, checks and publishes the buttons in the command bar                                    |
| [D365 Plugin Toolkit](tools/plugin-toolkit)   | Runs local plug-in code directly in a Dev environment and shows what every line did           |

## Development

Needs Node 22.13 or newer, and the .NET SDK 8 or newer for the Plugin Toolkit. Install once, here in the root folder. Everything else happens in the folder of
a tool:

```bash
npm ci
cd tools/testdata-designer
npm run dev     # the window with demo data in the browser
npm run check   # everything CI checks
```

To load a tool into the ToolBox, run `npm run build` in its folder and add that folder as a local tool.

The tools moved here from repositories of their own, with their history. A `#12` of the Command Toolkit or the Plugin Toolkit from before the move leads to
the pull request in the old repository.

## License

MIT, see [LICENSE](LICENSE).
