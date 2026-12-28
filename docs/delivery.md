# Delivery

The team installs the tools from a private marketplace inside PPTB and gets updates there. That needs an address with a list and an archive per tool. Both
are served as files by Cloudflare Workers, which cost nothing at this size. Only the icons come from GitHub. How to deploy and what to set up stands in the
[README](../README.md#share-the-tools-with-your-team).

## One address for tools that know nothing of each other

Each tool is deployed on its own, so a deployment of one can never bring an unfinished state of another. But the team should add one address, once. A small
worker in front joins the lists while somebody asks:

```mermaid
sequenceDiagram
    participant P as PPTB of a developer
    participant M as pptb-marketplace
    participant T as testdata-designer
    participant C as command-toolkit
    participant L as plugin-toolkit
    P->>M: GET /key/registry.json
    par the same path to every tool
        M->>T: /key/registry.json
        T-->>M: its list, one tool
    and
        M->>C: /key/registry.json
        C-->>M: 404, nothing under this key
    and
        M->>L: /key/registry.json
        L-->>M: its list, one tool
    end
    M-->>P: one list with two tools
    P->>M: GET /key/name-version.tar.gz
    M->>T: passed on to the tool that lists this file
    T-->>M: the archive
    M-->>P: the archive
```

- **The front worker does not know the key.** It passes the path on. With a wrong key no tool has a list, and so nobody gets anything.
- **A broken tool is left out and does not take the others with it.** The log then names the tool, never the address, because the key is in it.
- PPTB cannot sign in to a marketplace, so the address is all that protects the files. The key has at least 32 letters and digits because PPTB hides only words
  of that length in its own logs.

## The icon comes from GitHub

The list names a picture for each tool, so that PPTB shows it before the installation. PPTB loads pictures only from GitHub and a few other hosts, not from
Cloudflare. So the list contains the address of `icon.png` in this repository.

- **The address names the packed commit, not `main`.** Otherwise a merge would change the icon for the team without a deployment.
- **PPTB keeps the address for the installed tool.** The repository has to stay public, or the icon is missing there too.
- It is a PNG, because PPTB draws an SVG from GitHub in one colour only.

## Versions nobody has to think of

The last number of a version is the number of commits on `main`. PPTB offers an update when a version is higher, so every deployment after a merge is one, and
nobody can forget to raise it.

```mermaid
flowchart TB
    merge["Merge into main"] -- "nothing happens<br/>for the team" --> main["main"]
    owner["The owner starts<br/>the workflow Deploy"] --> check
    main --> check["Check"] --> pack["Pack<br/>version = commits of main"] --> put["Put online"] --> look["Read the marketplace<br/>until it lists the version"]
    look -- "listed" --> team["The team sees the update"]
    look -- "not after a minute" --> fail["The workflow fails"]
```

What follows from it:

- **The history of `main` must never be rewritten.** With fewer commits the next version would be lower, and nobody would get it.
- The commits of all tools count, so the numbers of one tool have gaps.
- A build server often fetches only the newest commit. The script notices that and fetches the rest first, or the count would start again at 1.
- The first two numbers come from the `package.json` of the tool and are raised by hand.

## In the code

| What                                | Where                                                                                                                            |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Packs a tool and counts its version | [marketplace.mjs](../scripts/marketplace.mjs)                                                                                    |
| Joins the lists                     | [worker.mjs](../scripts/pptb-marketplace/worker.mjs), [wrangler.jsonc](../scripts/pptb-marketplace/wrangler.jsonc)               |
| The workflow                        | [deploy.yml](../.github/workflows/deploy.yml)                                                                                    |
| Tests                               | [marketplace.test.ts](../scripts/tests/marketplace.test.ts), [pptbMarketplace.test.ts](../scripts/tests/pptbMarketplace.test.ts) |
