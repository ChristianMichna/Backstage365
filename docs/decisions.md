# Decisions

Why the tools are built this way and not another. Each entry has what we chose, what else was possible, and what the choice costs. A decision can be changed:
then it is replaced here, and the reason for the change is written down.

## All tools

### They run in the Power Platform ToolBox

- **Instead of** a web app, a desktop program of our own or an extension for the browser.
- **Because** PPTB signs in, keeps connections and tokens and brings a server for AI assistants. We need no server, no app registration and no answer to where a
  token is.
- **It costs** dealing with a [host](host.md) that has its own mind, and every user has to install it.

### One repository, no shared code of the windows

- **Instead of** three repositories, or a common library of components.
- **Because** packages, checks and delivery are the same work for all three. The windows are not: of 122 components only the overview for AI users was nearly
  the same when we counted. A library would tie them together without saving much.
- **It costs** doing the same correction three times now and then.

### Proprietary, not open source

- **Instead of** MIT, which the tools had until 2026-12-28.
- **Because** the code belongs to the owner, and only people the owner gives the tools to may use them. The [license](../LICENSE) says so.
- **It costs** the public marketplace of PPTB, which takes only open source licenses. `npm run validate` accepts this one complaint of its checker. Versions
  published under MIT stay under MIT for everybody who has them.

### A fake that is tested against the real thing

- **Instead of** mocks in each test, or tests against an environment only.
- **Because** mocks repeat what the author believes about Dataverse, and an environment is slow, can be broken by one test for all others and needs an account
  in CI.
- **It costs** writing a small Dataverse, and running the [contract](testing.md#the-fake) by hand.

### A deployment is started by hand

- **Instead of** delivering each merge.
- **Because** the owner decides when the team gets a change, and which tool.
- **It costs** a click, and that somebody may wonder where the merged change is.

### The number of commits is the version

- **Instead of** raising a number in each pull request.
- **Because** it cannot be forgotten and two pull requests cannot collide over it.
- **It costs** gaps in the numbers and that the history of `main` [can never be rewritten](delivery.md#versions-nobody-has-to-think-of).

### An AI proposes, the user decides

- **Instead of** giving an assistant the same rights as the user.
- **Because** a wrong ribbon or a thousand records are made in a second and noticed by a team. Plug-in runs are the exception, because Dataverse rolls them
  back.
- **It costs** that an assistant cannot do everything while nobody is there.

### The wiki is in the repository

- **Instead of** the wiki tab of GitHub.
- **Because** a page changes in the same pull request as the code, is reviewed with it, and a test finds dead links. On GitHub's free plan the tab exists only
  for public repositories.
- **It costs** a pull request for a typing error.

## Testdata Designer

### Records are found by their name

- **Instead of** an own column, a table with the ids, or a solution in the environment.
- **Because** every table with a name can take part at once, and the tool changes no schema. The mark is still there when the computer that made the run is not.
- **It costs** a visible [prefix](testdata-designer/cleanup.md) in the names. Tables without a text column for it cannot be used in a plan.

### Values come from a seed

- **Instead of** plain chance.
- **Because** the preview, the run, going on after a stop and the exported code then have the same values without storing them.
- **It costs** that a change of the generator changes the values of old plans.

## Command Toolkit

### Publishing with a small solution of our own

- **Instead of** exporting the solution of the user, changing it and importing it again.
- **Because** an export of a large solution can take very long, and importing it touches everything in it. The ribbon alone takes [less than a
  minute](command-toolkit/publishing.md).
- **It costs** building the solution file ourselves, and reading it back to be sure that it is right.

### "Published" is proven

- **Instead of** believing the answer of the import.
- **Because** Dataverse reports success for changes that never reach the app. Other tools had shown us that.
- **It costs** time with every publish, and depending on `GetClientMetadata`, which Microsoft does not document. That is why nothing but the bar and the proof
  uses it.

### No editor for Power Fx

- **Instead of** building one, or leaving such buttons out.
- **Because** Microsoft has one, and formulas need the services behind it. The tool shows the button and opens the command designer.
- **It costs** going to another window for these buttons.

### The trial run uses the real app

- **Instead of** simulating a form with `Xrm` in the tool.
- **Because** scripts of customers use whatever they find in the app, and a simulation would only show that they work in the simulation.
- **It costs** a [page in the environment](command-toolkit/trial-run.md) that has to stop every write.

## Plugin Toolkit

### The code runs in the environment

- **Instead of** simulating Dataverse on the computer, as test frameworks do.
- **Because** the errors nobody finds are about what is different there: rights, other plug-ins, real data, limits of the sandbox.
- **It costs** a [helper](plugin-toolkit/protocol.md) in the environment, and a connection for every run.

### An error is the answer

- **Instead of** deleting afterwards what a run has created.
- **Because** only Dataverse can undo everything, also what other plug-ins have done in between. It does so when an operation
  [fails](plugin-toolkit/trial-run.md#why-the-answer-has-to-be-an-error).
- **It costs** packing the whole recording into the text of an error.

### The build is rewritten to be recorded

- **Instead of** a debugger, or asking the developer to add trace lines.
- **Because** nobody can attach a debugger to the sandbox. A [recording](plugin-toolkit/recording.md) can also be read again, compared and given to an AI.
- **It costs** time in each line, and the care that the rewritten code does the same as before.

### Breakpoints are marks in a finished recording

- **Instead of** running the code on the developer's computer and stopping it there. That was built, and removed in December 2026.
- **Because** PPTB starts such a program only from a public package on nuget.org, and the code then does not run in the real sandbox. Going through the
  [recording](plugin-toolkit/recording.md#going-through-it-afterwards) also works backwards.
- **It costs** changing a variable on the way, the middle of very long runs, and "Next line" loses a method after an `await`.

## Adding a decision

When a pull request chooses between ways that are both reasonable, and somebody will ask later. Four lines are enough: the choice, what else was possible, why,
and what it costs.
