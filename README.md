# Backstage365

Three tools for the Power Platform ToolBox (PPTB), made for developers of Dynamics 365 and Dataverse. Each is built, checked and released on its own.

| Tool                                              | What it does                                                                                  |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| [D365 Testdata Designer](tools/testdata-designer) | Designs chains of test records by drag and drop, creates them in one click and cleans them up |
| [D365 Command Toolkit](tools/command-toolkit)     | Edits, checks and publishes the buttons in the command bar                                    |
| [D365 Plugin Toolkit](tools/plugin-toolkit)       | Runs local plug-in code directly in a Dev environment and shows what every line did           |

## Development

Needs Node 22.13 or newer, and the .NET SDK 8 or newer for the Plugin Toolkit. Install once, here in the root folder. Everything else happens in the folder of
a tool:

```bash
npm ci
cd tools/testdata-designer
npm run dev     # the window with demo data in the browser
npm run check   # what CI checks, except the audit and the helper of the Plugin Toolkit
```

How the tools work inside, with diagrams, stands in the [wiki](docs/README.md).

To load a tool into the ToolBox, run `npm run build` in its folder and add that folder as a local tool.

The tools moved here from repositories of their own, with their history. A `#12` of the Command Toolkit or the Plugin Toolkit from before the move leads to
the pull request in the old repository.

## Share the tools with your team

The ToolBox desktop app can read a private marketplace, so a team installs the tools without the public one. Everyone adds one source, once: Settings, Marketplace,
Add private source, with the address `https://pptb-marketplace.<account>.workers.dev/<key>/registry.json`. Then all tools show up in the Tools Marketplace, also
those that are added later, and new versions appear as an update badge. The VS Code extension of the ToolBox only knows the public marketplace.

Everything is on Cloudflare Workers (free plan). Every tool has a worker with its files (`wrangler.jsonc` in its folder), and the worker `pptb-marketplace`
(`scripts/pptb-marketplace/`) is the one address for all of them: it asks the worker of every tool and joins their lists.

**Send a new version to the team:** start the workflow [Deploy](.github/workflows/deploy.yml) on GitHub (Actions, Deploy, Run workflow) and choose the tool. It checks
and packs the newest `main`, puts it online and fails when the marketplace does not list it afterwards. A merge alone changes nothing for the team, and the other
tools stay as they are. The last number of a version counts the commits of `main`, those of the other tools too, so a tool can jump from 0.2.210 to 0.2.225. To go
from 0.2 to 0.3, change `version` in its `package.json`.

The workflow needs three secrets of the repository:

| Secret                  | What it is                                                                                                   |
| ----------------------- | ------------------------------------------------------------------------------------------------------------ |
| `CLOUDFLARE_API_TOKEN`  | A token made from Cloudflare's template "Edit Cloudflare Workers". It can change every worker of the account |
| `CLOUDFLARE_ACCOUNT_ID` | The id of the account, in the address of the Cloudflare dashboard                                            |
| `MARKETPLACE_KEY`       | At least 32 random letters and digits: the part of the team's address before `/registry.json`                |

The ToolBox cannot sign in to a private marketplace. Whoever knows the address can read the files, so the key in it is a secret of the team. With a new key, deploy
every tool again: from then on the old address stops working.

**Change an icon:** change the SVG in `public/icons/` of the tool, then render `icon.png` next to its README from it, 240 x 240 with a transparent background. PPTB
shows the SVG when the tool was loaded from a folder, and `icon.png` in the marketplace and after an installation from there. It loads that picture from GitHub, from
the commit that was deployed, so this repository has to be public for it.

**Add a tool:** give it a `wrangler.jsonc` and an `icon.png` like the others, add it to `options` in the workflow and to `services` in
`scripts/pptb-marketplace/wrangler.jsonc`. Deploy the tool first and then `pptb-marketplace`, whose deployment fails when a worker is missing. If a tool is
missing in the list, the log of `pptb-marketplace` in the Cloudflare dashboard says what is broken. No line there means that the tool has published nothing
under this key.

## License

Proprietary, all rights reserved. Only people the owner gives the tools to may use them, see [LICENSE](LICENSE).
