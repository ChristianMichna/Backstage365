# Buttons and clicks

**The problem.** In the ribbon one button is spread over several parts that point to each other by ids. Other buttons may point to the same ones. A change in
the wrong part changes buttons nobody was looking at.

```mermaid
flowchart LR
    ca["CustomAction<br/>where it stands"] --> bt["Button<br/>texts, icon, number"]
    bt -- "Command" --> cmd["CommandDefinition"]
    bt -- "$LocLabels:" --> lab["LocLabel<br/>the text in every language"]
    cmd --> er["EnableRules"] -- "ids" --> r1["EnableRule"]
    cmd --> dr["DisplayRules"] -- "ids" --> r2["DisplayRule"]
    cmd --> act["Actions<br/>functions and URLs"]
    other["Another button"] -. "may use the same" .-> cmd
```

**The idea.** The window shows one chain per button: button, conditions, click. The tool keeps the parts behind it apart, by one rule: **a change is for this
button, unless the user says otherwise.** When a command is used by somebody else, this button first gets a copy of it. Deleting a button takes along everything
only it has used, and nothing else.

## A new button

The tool makes the action, the button and an empty command. The ids begin with the prefix of the publisher of the solution, and a number in them goes up until
the id is free in the ribbon, in the published one and around it. A new button stands right behind the selected one, or behind its menu when an entry is
selected. Without room there it goes on to the next free place. When nothing is selected, such as in a bar with no own button yet, it goes into the group with
the most common buttons, which every table has, behind the own ones that are there. A new button is a [modern command](modern.md). With the setting for classic
ones the window asks. At the very top of the app it is always a classic one, see [Global command bar](modern.md#global-command-bar).

## The order in the bar

Only the number of the button (`Sequence`) decides where it stands. The user moves it by dragging or step by step, and the tool finds the number.

Buttons can also be dragged from the list on the left, onto the chains or into the preview. What cannot move from there cannot be dragged either: a button of Microsoft the tool cannot open, one of the table while an app is open, and one that only another app has. New ones can be dragged as soon as the bar is there, because it knows the places.

| Dragged                  | Between two chains            | On a menu or below its entries             | Anywhere else on the chains                                     |
| ------------------------ | ----------------------------- | ------------------------------------------ | --------------------------------------------------------------- |
| "New button", "New menu" | It is added there             | A button becomes an entry, a menu does not | Only an empty bar takes it                                      |
| An own button or menu    | It moves there                | It becomes an entry, if it fits            | Nothing                                                         |
| A button of Microsoft    | It opens, and nothing changes | It becomes an entry, if it fits            | It opens, see [Drafts](drafts.md#editing-a-button-of-microsoft) |

Between the entries of a menu, own and new buttons find their place as in the bar. While the user drags over the chains, the window says in words what would happen; the preview shows it with a line or a frame. Both say why a menu does not take a button. A split button, for example, cannot be an entry of any menu. A menu that nobody sees in the app takes none in from outside, because the button would vanish with it. New entries can still be added to it, and those it has can change places. In the preview a button of Microsoft moves as well.

```mermaid
flowchart TB
    want["Put it between<br/>two buttons"] --> free{"A free number<br/>between them?"}
    free -- yes --> one["Only this button<br/>gets another number"]
    free -- "no, but own<br/>buttons are beside it" --> several["The own ones next to it<br/>get new numbers, too"]
    free -- "no, both are<br/>Microsoft's" --> next["It goes on to<br/>the next free place"]
    several --> tell["In the changes these are listed apart:<br/>they only made room"]
```

- With the same number, own buttons stand behind those of Microsoft, and modern ones before all (measured). So the tool avoids equal numbers.
- Some of Microsoft's buttons have no number and stand right behind the one before them. When a button with such buttons behind it moves away, an own modern
  command right before it can end up behind them, because no whole number keeps it where it was. The preview shows it there.
- An action has a number as well. Dataverse works the actions off by it and drops one whose place does not exist yet, without a word. So an action that builds
  on another one never gets a lower number.

## Menus

A menu is a button that holds a list. New menus are empty and take buttons of the bar or new entries. Menus of Microsoft take own entries, too. The app shows no
menu without entries, and none whose entries are all hidden for everybody, and the preview does the same. Microsoft's schema allows no split button in a
menu, so no way of moving puts one there.

Entries can be written inside of the menu or added to it by actions of their own. The app sorts the first kind by their order and the second by their number.
When the user moves an entry of an own menu, the tool writes all of them inside, because only then their order is free.

### Classic or modern

A menu and its entries are of one kind. New menus are modern, but most tables have classic buttons, so a menu that is not published yet follows the first
classic button that comes in:

```mermaid
flowchart TD
    q1{"Same kind as<br/>the button?"} -- yes --> fits["The button goes in"]
    q1 -- "no, the menu is classic" --> no["Stays outside,<br/>and the window says why"]
    q1 -- "no, the menu is modern" --> q2{"Published, for one app only,<br/>with a version for an app,<br/>or something in it can<br/>only be modern?"}
    q2 -- yes --> no
    q2 -- no --> q3{"Is the environment loaded,<br/>so that its place<br/>is known?"}
    q3 -- no --> no
    q3 -- yes --> turn["The menu becomes classic,<br/>then the button goes in"]
```

The tool then writes the menu and its entries once more as buttons of the ribbon, with their texts in all languages, icons, conditions and clicks, and deletes
the modern ones. The menu keeps its place. Only beside a modern button where no classic one can stand, it goes to the nearest group that takes it. A new menu
inside another new one takes the outer one along. All of it is one step for "Undo", and a message says what has happened, also when the place is another one. It
never goes the other way: a classic button can do more than a modern one.

Nothing may get lost on the way. A menu from the history can say more than the tool writes for a classic one, for example that it is switched off. The tool has a
list of what it can carry over, and a menu with anything else stays modern. One thing does look different afterwards, because the app does it that way: without an
icon, a modern button shows none, and a classic one a puzzle piece.

The board and the preview ask the same function, `fitsInto`, so that they never say different things about the same button.

## What a click does

A classic button can do several things. The app starts them one after the other and waits for none, and all URLs open in the same new window. The user picks

- **a function** of a JavaScript web resource, or
- **a URL** that begins with `https://`, `http://` or, for a page of the environment, `/`.

The functions to choose from are read out of the script without running it. The tool parses it and follows what the names stand for, so it also finds
functions in the output of common bundlers. What a script declares at its top with `const`, `let` or `class` is left out, because the app does not find it there
(measured). A name can also be typed.

```mermaid
flowchart LR
    js["Script of a web resource"] -- "parsed, never run" --> tree["Names and what<br/>they stand for"]
    tree --> win["Everything reachable<br/>from the window"]
    win --> list["Contoso.Order.approve<br/>Contoso.Order.canApprove"]
```

### Parameters

A function gets values the app fills in, such as the form (`PrimaryControl`) or the ids of the selected rows, and fixed ones: text, number, yes or no. The
window calls the most important ones by the names developers know: `formContext`, `gridContext`. Two traps are avoided:

- The schema allows `1` and `0` for yes and no, but a click then hands over nothing. The tool only writes `true` and `false`.
- A parameter the tool does not know stays word for word until the user changes the list.

The script also says what a function takes, so the window lists the values under the names the function has for them. It marks those that still get nothing, also
on the card of the click, and values the function does not use. After a change to another function the values stay, and a note asks the user to check them, unless
both functions name their parameters the same way.

A wrong mark would be worse than none, so nothing is marked as missing when

- the parameter has a default value, or the function asks anywhere whether it is empty, as in `note || ""` or `void 0 === note`,
- the function reads `arguments` or takes a rest parameter, or
- the tool cannot tell which function the name stands for, such as after `C.approve = debounce(save)`.

## Hiding, moving and editing buttons of Microsoft

These cannot be changed where they are defined. How the tool makes an own version of them, and the way back, is on the page
[Drafts](drafts.md#editing-a-button-of-microsoft). To hide one for everybody, a `HideCustomAction` is enough. The app then has no data about it any more. So
that the window can still name it, its text and icon are read from the bar of `contact`, which has the same standard buttons (for `contact` itself, of
`account`).

## What must not break

- A button that is not selected never changes, except for its number, or when the user changes a condition for all buttons that have it.
- What another button, a table or an installed solution still needs is never deleted.
- Ids are unique within a bar. The same button may exist once in the view and once in the subgrid.

## In the code

| What                  | Where                                                                                                                                                                                                                                                                                                                                     |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| New buttons, commands | [commandEditing.ts](../../tools/command-toolkit/src/core/ribbon/commandEditing.ts)                                                                                                                                                                                                                                                        |
| Places and menus      | [placing.ts](../../tools/command-toolkit/src/core/ribbon/placing.ts), [barOrder.ts](../../tools/command-toolkit/src/core/ribbon/barOrder.ts), [pushedAside.ts](../../tools/command-toolkit/src/core/ribbon/pushedAside.ts)                                                                                                                |
| Kinds of menus        | [menuKinds.ts](../../tools/command-toolkit/src/core/ribbon/menuKinds.ts)                                                                                                                                                                                                                                                                  |
| Dragging              | [dragging.ts](../../tools/command-toolkit/src/ui/dragging.ts), [useBoardDrop.ts](../../tools/command-toolkit/src/ui/useBoardDrop.ts)                                                                                                                                                                                                      |
| Hiding                | [hiding.ts](../../tools/command-toolkit/src/core/ribbon/hiding.ts)                                                                                                                                                                                                                                                                        |
| Functions of a script | [scriptFunctions.ts](../../tools/command-toolkit/src/core/scriptFunctions.ts)                                                                                                                                                                                                                                                             |
| Parameters            | [parameters.ts](../../tools/command-toolkit/src/core/ribbon/parameters.ts)                                                                                                                                                                                                                                                                |
| Tests                 | [order.test.ts](../../tools/command-toolkit/tests/integration/order.test.ts), [menus.test.ts](../../tools/command-toolkit/tests/integration/menus.test.ts), [scriptFunctions.test.ts](../../tools/command-toolkit/tests/integration/scriptFunctions.test.ts), [dragging.test.tsx](../../tools/command-toolkit/tests/ui/dragging.test.tsx) |
