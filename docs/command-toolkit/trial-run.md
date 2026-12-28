# Trial run in the app

**The problem.** Whether a button works shows only in the app: its JavaScript runs there, with the form, the grid and all other scripts. But a click there
really wins the opportunity or sends the mail.

**The idea.** Run the real app, and cut off everything that writes before the first script of the app has run. The user clicks the button in the app and sees
beside it which functions ran, what they returned and what they would have saved.

The tool cannot do that from its own window, because a browser keeps pages of different addresses apart. So a small page comes into the environment as a web
resource. It has the same address as the app and may look into it.

```mermaid
flowchart TB
    subgraph tab["Tab in the browser, address of the environment"]
        page["Page of the tool<br/>cmdkit_/open.html"]
        subgraph frame["Frame"]
            app["The real app"]
            guard["Guard"]
        end
        panel["Panel<br/>functions, results, writes"]
    end
    page -- "writes the app into it" --> frame
    app -- "every request" --> guard
    guard -. "made-up answer to a write" .-> app
    guard -- "reports" --> panel
    guard -- "only reads" --> dv[("Dataverse")]
```

## Being there first

A guard that comes after the first script is too late: the script could have kept the original `fetch`. A frame that just loads the app gives no moment in
between. So the page does not let the frame load the app. It writes the app into it.

```mermaid
sequenceDiagram
    participant P as Page
    participant F as Frame
    participant D as Dataverse
    P->>D: fetch the HTML of the app as text
    D-->>P: HTML
    P->>F: limit the empty page with a content security policy
    P->>F: open its document for writing
    P->>F: set the address to the one of the app
    P->>F: put the guard into the window
    P->>F: write the HTML
    Note over F: only now the first script of the app runs,<br/>and it finds the guarded functions
    F->>D: reads go through the guard
```

The content security policy closes the back doors: no page may load inside the app, except an empty one the app needs, no plug-in objects, no workers, no forms
that send. If the app reloaded itself, it would come back without the guard, so that is stopped as well.

## What the guard does with a request

```mermaid
flowchart TB
    r["Request of a script"] --> get{"Only reads?"}
    get -- "GET, HEAD, OPTIONS,<br/>or a batch of nothing but GET" --> pass["Goes to the server"]
    get -- "anything else, or unclear" --> hold["Held back"]
    hold --> fake["Answer as if it had worked,<br/>for a new record with a made-up id"]
    hold --> log["Line in the panel"]
    fake --> on["The script goes on,<br/>so the user sees the rest of the click"]
```

The made-up answer matters. With an error instead, most scripts would stop at the first save, and nobody would see what comes after it. If a script stumbles
over such an answer later, the panel says that the trial run may be the reason, and does not blame the button.

The guard covers `fetch`, `XMLHttpRequest`, beacons, forms, new windows, workers, sockets and every frame inside of the app, however a script makes it. Each
frame has its own set of these functions, so each gets its own guard as soon as a script asks for its window.

## Watching the functions

The functions of the button and of its conditions are replaced by a `Proxy` around the original. It behaves the same for the script and reports the start, the
arguments, the result and the time. A function that returns a promise ends with the promise.

## What must not break

- The page comes only into Dev environments, after the user has agreed, as a managed solution (`cmdkit_open`) that the settings can remove.
- The page takes ids and names from its address and nothing else. It looks functions up by name and never runs text.
- Raise `VERSION` in `openApp.ts` with every change in `src/helper`, or environments keep the old page.
- The page imports nothing of the tool. The build turns it into one text.

## Limits

This protects against scripts that save the usual ways, not against one made to get past it.

- A plug-in that writes when something is read still runs.
- Reads to other servers are really sent. The panel names them.
- A tab opened from the menu of the browser holds the normal app without a guard.
- Scripts that use `top.document` do not find what they expect, because the app runs in a frame.
- It tries what is published, not the draft.

## In the code

| What                         | Where                                                                                                                                                                                               |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Writing the app into a frame | [trial.ts](../../tools/command-toolkit/src/helper/trial.ts), [panel.ts](../../tools/command-toolkit/src/helper/panel.ts)                                                                            |
| Guard                        | [guard.ts](../../tools/command-toolkit/src/helper/guard.ts), [frameCode.ts](../../tools/command-toolkit/src/helper/frameCode.ts), [requests.ts](../../tools/command-toolkit/src/helper/requests.ts) |
| Functions and the result     | [functions.ts](../../tools/command-toolkit/src/helper/functions.ts), [clickLog.ts](../../tools/command-toolkit/src/helper/clickLog.ts), [click.ts](../../tools/command-toolkit/src/helper/click.ts) |
| Installing and the address   | [openApp.ts](../../tools/command-toolkit/src/core/openApp.ts), [helperPage.ts](../../tools/command-toolkit/scripts/helperPage.ts)                                                                   |
| Tests                        | [guard.test.ts](../../tools/command-toolkit/tests/helper/guard.test.ts), [trialPage.test.ts](../../tools/command-toolkit/tests/integration/trialPage.test.ts)                                       |
