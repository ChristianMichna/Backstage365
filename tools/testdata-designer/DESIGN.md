---
name: D365 Testdata Designer
description: Soft Studio, a calm, rounded workspace with floating panels for designing Dataverse test data, in light and graphite.
colors:
    bg: "#f1f4f5"
    surface: "#ffffff"
    surface-2: "#f5f8f9"
    line: "#e2e9eb"
    ink: "#17262a"
    muted: "#56666b"
    accent: "#0e6272"
    accent-ink: "#ffffff"
    accent-tint: "#dcedf0"
    accent-text: "#0b5260"
    ok: "#16773f"
    ok-tint: "#e3f7ec"
colors-graphit:
    bg: "#121214"
    surface: "#1c1c20"
    surface-2: "#25252a"
    line: "#41414d"
    ink: "#ededf0"
    muted: "#a3a3ae"
    accent: "#1d7a8c"
    accent-ink: "#ffffff"
    accent-tint: "#18343a"
    accent-text: "#93d6e2"
    ok: "#4fd18b"
    ok-tint: "#1d3328"
typography:
    heading:
        fontFamily: "Plus Jakarta Sans, system-ui, sans-serif"
        fontSize: "14px"
        fontWeight: 700
        lineHeight: 1.2
    body:
        fontFamily: "Plus Jakarta Sans, system-ui, sans-serif"
        fontSize: "13px"
        fontWeight: 400
        lineHeight: 1.45
    label:
        fontFamily: "Plus Jakarta Sans, system-ui, sans-serif"
        fontSize: "12px"
        fontWeight: 600
        lineHeight: 1.3
    technical:
        fontFamily: "IBM Plex Mono, ui-monospace, monospace"
        fontSize: "12px"
        fontWeight: 400
        lineHeight: 1.3
rounded:
    field: "10px"
    card: "16px"
    pill: "999px"
spacing:
    xs: "4px"
    sm: "8px"
    md: "12px"
    lg: "16px"
    xl: "24px"
components:
    button-primary:
        backgroundColor: "{colors.accent}"
        textColor: "{colors.accent-ink}"
        rounded: "{rounded.card}"
        padding: "0 20px"
        height: "44px"
    node-card:
        backgroundColor: "{colors.surface}"
        textColor: "{colors.ink}"
        rounded: "{rounded.card}"
        padding: "12px 16px"
    chip-active:
        backgroundColor: "{colors.accent-tint}"
        textColor: "{colors.accent-text}"
        rounded: "{rounded.pill}"
        padding: "4px 12px"
---

# Design System: D365 Testdata Designer

The front matter lists the core palette for tools that read it (`colors` is Studio, `colors-graphit` is Studio Graphit, a key
the format does not know). The table "Roles and values" under "Colors" is the source of truth for every role.

## Overview

"Soft Studio" (chosen 2026-12-19 from the mockups, direction B; it replaces "Werkbank Kompakt"): a calm, rounded workspace
for experts who spend hours in it. The canvas is a dotted work surface that fills the whole window; the table explorer, the
inspector and the bottom dock float over it as rounded panels with soft shadows, and the cards sit on it like labelled parts.

The areas are those of mockup V1 (chosen 2026-12-16): table explorer on the left, canvas in the centre, an inspector on the
right over the full height, a bottom dock under the canvas with tabs (Columns, Problems, Data preview, Run, Recent runs,
Cleanup, Collections; DE Spalten, Probleme, Datenvorschau, Lauf, Letzte Läufe, Aufräumen, Sammlungen). The explorer's and the
inspector's width and the dock's height are resizable like in VS Code (drag the border, arrow keys, double-click for the
default), and all three areas collapse to a rail (Ctrl+B explorer, Ctrl+Alt+B inspector, Ctrl+J dock). In a narrow window the
side areas become rails by themselves and open over the canvas (see "Narrow windows").

The inspector edits the selected card: count, canvas name, status and columns. The words are fixed: "Columns" (DE "Spalten")
are what a table has and what a card sets. A lookup is a column that points to another card, so lookups and the other columns
stand in one list everywhere and are added and removed the same way (chosen 2026-12-27; before, "Lookups" and "Fields" were
two sections). The saved artefact is a "collection" (DE "Sammlung"), what is on the canvas is the "plan". A card on the
canvas is the overview, and the selected one has a field for every column, so values are edited where they are read (chosen by
Christian on 2026-12-28; before, only the inspector had inputs). Count, canvas name and status stay in the inspector.

A card says what all its records have in common; what only one record has is edited in the data preview, a table that works like
a spreadsheet (mockup 3a, chosen by Christian on 2026-12-28). A value of one record is tinted and bold, the cell the keyboard is
on has a frame in the accent, and the open cell lies over its neighbours, so that a long text can be read. What a lookup points to
is plain text there. A card and the inspector do not repeat these values, they link to them: "3 differ" (DE "3 anders") beside
the value of the card.

The header is a row of floating pills over the canvas: the brand, the plan bar, the environment chip, "Use with AI" (DE "Mit KI
nutzen", an overview of what an AI can do here, the same in all tools of the family), Settings and one primary action ("Start run", DE "Lauf starten"). The collection's name is not repeated there: it is only in the plan bar, where it is
edited.

The themes are "Studio" (light, `studio.css`) and "Studio Graphit" (dark, `studio-graphit.css`, palette A of the dark
mockups). Components only use role variables (`--bg`, `--surface`, `--accent` …); the roles and their values are in the table
under "Colors", the list every theme must define is `src/ui/theme/roles.ts`.

The theme ids are `studio` and `studio-graphit`. The saved preference is the appearance
(auto, light, dark), not a theme id, so no stored setting needs migrating. Settings offers it as a "Dark mode"
switch: until the user flips it, the switch shows the host's mode (auto); after that the saved choice is light or dark.
The language of the generated values (a property of the collection) also lives in Settings, not in the plan bar.

## Colors

### Primary

`accent` (petrol) is the only accent: primary action fill, selection, active tab, the "for each" link. White text on it
reaches AA in both themes (`accent-ink`). `accent-tint` is the selected or active background,
`accent-text` is accent-coloured text on it and on `surface`. `accent-line` draws what must stand out as a line or ring:
links, the selected card's border, the focus ring (3:1 against `bg` and `surface-2` in both themes).

In Graphit the accent fill is a lighter petrol than in Studio (`#1d7a8c` against `#0e6272`; white text on it still reaches
AA with 4.98:1) and the accent text is the light `#93d6e2`, because a dark ground needs light text and a mid-tone fill.

### Neutral

`bg` is the work surface and the window background, `surface` raised surfaces (panels, cards, menus), `surface-2` recessed
areas (inputs, the explorer's active row, the segmented tab control), `line` borders, `line-2` separators inside a surface,
`ink` text, `muted` secondary text, `placeholder` the hint text of inputs (AA on `bg`, `surface` and `surface-2`, the only grounds they sit on; `muted` is not used on `lane`),
`lane` the recessed band behind lists, `scrim` the dim behind dialogs. `grid` colours the dots of the canvas: 1.3:1 against
`bg` in Studio (as approved) and 2:1 in Graphit, where 1.3:1 made the dots vanish. Graphit's neutrals carry no colour cast:
only the petrol adds colour. Its `line` is lifted to about 1.8:1 against `bg`, because the first draft's panels and cards did
not stand out from the canvas. Studio's `line` is only 1.11:1 against `bg` on purpose: there panels and cards part from the
canvas by their shadow and their white fill, so do not "fix" it with a darker border.

### Named Rules

`ok` and `ok-tint` mark success (run finished, record created). `warn`, `warn-text` and `warn-tint` (amber) mark unsaved
changes, the environment stage chip and warnings such as "more than 1,000 records". `danger`, `danger-text` and
`danger-tint` (red) mark problems that block a run and failed runs. Neither relies on colour alone: a warning or a problem
always has an icon and, for screen readers, the word "Warning:" or "Problem:".

### No table tags

Cards and rows carry no letter, tile or colour of their own (decided 2026-12-28): a letter only repeats the name beside it, and a colour without a meaning
looks like a status. The room goes to the name.

### Roles and values

| Role                                   | Studio (light)                                                 | Studio Graphit (dark)                                               |
| -------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------- |
| `bg`                                   | `#f1f4f5`                                                      | `#121214`                                                           |
| `surface`                              | `#ffffff`                                                      | `#1c1c20`                                                           |
| `surface-2`                            | `#f5f8f9`                                                      | `#25252a`                                                           |
| `line`                                 | `#e2e9eb`                                                      | `#41414d`                                                           |
| `line-2`                               | `#eaf0f1`                                                      | `#2f2f38`                                                           |
| `ink`                                  | `#17262a`                                                      | `#ededf0`                                                           |
| `muted`                                | `#56666b`                                                      | `#a3a3ae`                                                           |
| `placeholder`                          | `#5b696e`                                                      | `#8e8e9a`                                                           |
| `accent`                               | `#0e6272`                                                      | `#1d7a8c`                                                           |
| `accent-ink`                           | `#ffffff`                                                      | `#ffffff`                                                           |
| `accent-tint`                          | `#dcedf0`                                                      | `#18343a`                                                           |
| `accent-text`                          | `#0b5260`                                                      | `#93d6e2`                                                           |
| `accent-line`                          | `#23808f`                                                      | `#4fafbf`                                                           |
| `ok`, `ok-tint`                        | `#16773f`, `#e3f7ec`                                           | `#4fd18b`, `#1d3328`                                                |
| `warn`                                 | `#b36b00`                                                      | `#ffb84d`                                                           |
| `warn-text`, `warn-tint`               | `#7a4b00`, `#fff1d6`                                           | `#ffc977`, `#403527`                                                |
| `danger`                               | `#c4261d`                                                      | `#ff7a70`                                                           |
| `danger-text`, `danger-tint`           | `#a01c14`, `#fdeceb`                                           | `#ffa39c`, `#402b2d`                                                |
| `lane`                                 | `#e9eef0`                                                      | `#17171a`                                                           |
| `grid`                                 | `#cfd9dc`                                                      | `#46464c`                                                           |
| `radius`, `radius-card`, `radius-pill` | `10px`, `16px`, `999px`                                        | same                                                                |
| `shadow-card`                          | `0 1px 2px rgb(23 38 42 / 6%), 0 8px 24px rgb(30 70 80 / 10%)` | `0 1px 0 rgb(255 255 255 / 7%) inset, 0 10px 30px rgb(0 0 0 / 50%)` |
| `scrim`                                | `rgb(23 38 42 / 40%)`                                          | `rgb(0 0 0 / 60%)`                                                  |

The new roles are `accent-line`, the `warn` and `danger` families and `radius-pill`; they join `THEME_ROLES`
(`font-sans`, `font-head` and `font-mono` stay, see "Typography").

The pairs the theme test checks, in full. `CONTRAST_PAIRS` (4.5:1): the fifteen that exist today (`ink` on `bg`, `surface`,
`surface-2`; `muted` and `placeholder` on `bg`, `surface`, `surface-2`; `accent-ink` on `accent`; `ink` and `accent-text` on
`accent-tint`; `accent-text` on `surface`; `ink` on `ok-tint`; `ok` on `surface`) plus `warn-text` on `warn-tint` and on
`surface`, `danger-text` on `danger-tint` and on `surface`, `ink` on `warn-tint`, and `muted` on `accent-tint`.
`GRAPHIC_PAIRS` (3:1): the five that exist today (`ink` and `muted` on `bg`, `accent` on `bg` and on `surface-2`, `ok` on
`surface-2`; the accent is still drawn as an icon and a progress bar on those grounds) plus `accent-line` on `bg` and on
`surface-2`, and `warn` and `danger` on `surface`.

Fields are told apart by their fill (`surface-2` on `surface`), their label and a 2px `accent-line` focus ring, not by a
border. The fill alone is far from 3:1 (1.07:1 in Studio, 1.11:1 in Graphit), so WCAG 1.4.11 is not met for the resting
boundary of an input. This is a deliberate exception chosen with the look (the mockups were approved this way) and is stated
in PRODUCT.md under "Accessibility & Inclusion": every field has a visible label, and the focus ring reaches 3:1.

## Typography

### Hierarchy

Plus Jakarta Sans (weights 400, 600 and 700 are imported; 500 is not used) for everything that is read: panel and card
headings in 700, labels and buttons in 600, body in 400. The role `font-head` stays and now names the same family as
`font-sans`, so a theme could still give headings their own face; `font-sans` is the family for everything else.
IBM Plex Mono (weights 400 and 500, as today) for logical names, ids, FetchXML, the values in cards and fields, and run logs. One step of size
difference is enough; weight carries hierarchy. Both families are self-hosted (SIL Open Font License) through `@fontsource`
packages imported in `src/main.tsx`, the mechanism the Plex fonts already use (the build inlines the files into the IIFE bundle's
assets, so the CSP does not change), never loaded from a font service. The IBM Plex Sans and Plex Sans Condensed packages are
removed with the switch, `@fontsource/plus-jakarta-sans` is added, and `knip` has to stay green.

## Layout

Spacing uses a 4px base with 2px half steps in dense lists (4, 8, 12, 16, 20, 24px). The panels float 16px in from the
window edge and keep a 16px gap to each other and to the header pills. The canvas dot grid (22px spacing, 1.2px dots) is the
only background texture; it is a real measuring surface for placing nodes (this is deliberate; the impeccable advisory
about grid backgrounds does not apply here).

The canvas runs under the panels (and under the header band, 76px: 16 inset, 44px pills, 16 gap). Fitting the view and panning
a card into sight therefore use the free rectangle between the panels: `freeInsets` in `src/app/floatingLayout.ts` says how
much each edge is covered, the canvas pads its fit by that plus 24px of air, and `useRevealInFreeArea` keeps the selected
card inside it (selecting a card or opening a drawer pans just far enough; resizing or collapsing a panel does not pan).
The numbers there must match the CSS (`--panel-gap`, `--header-band`, the grid of `.workspace`). The "Canvas tools" strip,
the link legend and the empty-canvas hint stand in the free rectangle's corners; "Fit view" and the automatic fit leave 38px more at the bottom of the free rectangle than at its other edges (on top of the air
around the cards) so that no card ends up under the tools or the legend. Dense lists use 28 to 36px rows. No text is smaller than 12px.

The header band holds three pills: the brand on the left, the plan bar (with the AI banner under it) in the middle and the
environment, Use with AI, Settings and Start run on the right. The plan bar fills what the other two leave (their widths are measured,
`useHeaderReserve`). Under 1440px Settings shows only its icon, under 1280px the brand only its mark (the names stay for screen readers). In a window under 1100px there is no room for that: the plan bar gets a row of its own under the
band, as wide as the canvas column (52px more at the top of the free rectangle; `headerStacked` in `src/app/responsive.ts`).

## Elevation & Depth

Panels, cards, menus and dialogs rest on soft two-layer shadows (a tight 1px one and a wide diffuse one); in Graphit the
shadow is deeper and a 1px light line along the top edge replaces the lift a dark ground cannot show. The selected card has a
2px `accent-line` border and no ring or glow around it (the focus ring is a 2px outline). The two overlays of a narrow
window, the inspector drawer and the explorer flyout, are panels with the same shadow. No glass, no gradients, no glow, no
hard offset shadows.

## Narrow windows

The tool also lives in the PPTB VS Code extension, where the window can be 960 × 640 or less. The layout adapts to the
width of the window (measured on the workspace's border box, padding included, with a ResizeObserver, never the screen), as a cascade (chosen 2026-12-17
from the mockups, U01 "A then B"). Narrowness is a derived state: it is never saved, so the layout the user saved in a wide
window (what is collapsed, how wide) comes back unchanged when the window widens, and a user who collapsed an area stays collapsed.
The rules are pure functions in `src/app/responsive.ts`. With Soft Studio the cascade below is unchanged, only the look of
its steps is new: the explorer floats as a panel down to 900px, the inspector down to 1100px, and below those widths they are
rails (36px wide) that open as drawers and flyouts (panels with the panel shadow) over the canvas. The floating insets and
gaps cost 64px of canvas width. The narrowest free canvas in each step is: 548px at a 1100px window (16 + 208 + 16 + canvas +
16 + 280 + 16 = 1100; it was 612px before), 592px at 900px (explorer floating, inspector as a rail: 16 + 208 + 16 + canvas +
16 + 36 + 16) and about 564px at 700px (two 36px rails). These three states were checked in headless Chromium (screenshots in the pull request).

| Window width   | Explorer       | Inspector      | Dock                     | Plan bar                |
| -------------- | -------------- | -------------- | ------------------------ | ----------------------- |
| 1280 and wider | 240, resizable | 316, resizable | all tabs while they fit  | by its own room (below) |
| 1100 to 1279   | default 208    | default 280    | tab overflow when needed |                         |
| 900 to 1099    | 208            | rail + drawer  | as above                 |                         |
| under 900      | rail + flyout  | rail + drawer  | as above                 |                         |

- **Plan bar by its own width:** from 1230px the numbers read as a sentence and Save and Import are buttons, followed by one "Export" menu (the collection file, then the diagram as picture, Mermaid or text, after a line) and the Code menu. From 740px
  ("compact") the numbers are icons with their words as tooltip (cards, links, records), Save keeps its icon and word, and Import
  and the exports move into a "File" menu ("Datei"; its last row repeats the numbers as a sentence). Under 740px ("minimal") Save is an
  icon button, the File menu a "⋯" button, and only the record count stays. The unsaved dot and the 1,000-record warning
  (icon, `warn`, "Warning:" for screen readers) stay in every form; numbers are never cut off, the name gives way first (not under 88px). The tier follows the bar's own width, which is not monotonic in the window width: in the header band (1100px and wider) the bar is narrower than in the stacked row just below 1100px, so most windows between 1100 and about 1440px show the minimal form. The limits leave the name "New collection" / "Neue Sammlung" uncut while the plan is small; with hundreds of records the German name can lose a few letters.
- **Inspector drawer** (under 1100px): the inspector is a 36px rail whose button says "Inspector (Ctrl+Alt+B)" with
  `aria-expanded` and `aria-controls`, and whose vertical title names the selected card. A click on a card (without
  Ctrl, Cmd or Shift, and not on a value, which is edited on the card itself), Enter on a card, the rail button, Ctrl+Alt+B or F6 open the content as a drawer over the right edge of
  the canvas only (plan bar and dock stay usable, the width is the inspector's width). The canvas pans just far enough
  (zoom kept, instant under reduced motion) so that the selected card is in the free part. Escape (heard first when the focus is on a card, so the
  card stays selected), a click on the empty canvas, the rail button, Ctrl+Alt+B or F6 moving on close it; the focus
  goes back to where it was. A user who collapsed the inspector is not opened by a card click, only by the explicit ways. Ctrl+Alt+B then
  opens and closes the drawer and writes nothing.
- **Explorer flyout** (under 900px): the same for the tables: rail "Tables (Ctrl+B)", the flyout opens beside the rail over the canvas,
  plan bar and dock, and keeps its search, filter and scroll position while closed. Adding a card from it keeps it open; dragging a table
  out of it makes it step aside (invisible, not hit) and it closes when the drag ends. Only one overlay is open at a time.
- **Dock:** by default lower in a window that is not tall (the workspace, which starts under the header band, under 680px: 200, under 600px: 132; a height the user
  set stays). Tabs that do not fit go into a "⋯ n" menu (n is the number of hidden tabs; the label adds the Problems count when that tab
  is among them); the selected tab is always in the row. The arrows walk through all tabs, including the hidden ones.
  The row asks for the natural width of all tabs and shrinks like any flex item (shrink factor 1; the context name's 1000 makes it
  give way first). Verified in headless Chromium at 960, 900, 800, 760, 700 and 640px in English and German, with and without a
  selected card: the menu appears, no tab is clipped and the dock toggle stays visible. jsdom cannot see this layout.
- Below about 700px a stacked-panes layout is planned as a last resort; it is not built yet.

## Shapes

Panels, cards, menus, dialogs, the header pills and the 44px Start run button have a 16px radius (`radius-card`), fields, buttons
in panels and the segmented tab control 10px (`radius`), chips, badges, link labels and switches are fully round (`radius-pill`). Ports are small circles. Lookup edges are smooth curves where they run directly
between two cards and rounded orthogonal lanes where they have to go around cards (`src/ui/canvas/linkRoute.ts`), with a
pill label ("for each ×2", "matching", "in turn") at the middle.

## Components

- **Node card (overview, with fields while it is the only selected one):** 300px wide. Below a zoom of 75 % the name (20px) and the count (16px) are drawn larger over the heading, on at most two lines (a very long name leaves no room for the count), and the logical name goes, so a plan of many cards can still be read. The card keeps its height, so the layout never depends on the zoom. Heading (display name or canvas label), then one line with the mono logical name and the count as a
  multiplier in plain bold text ("×3 per Account", or "×1 per Account × Team"; the tooltip says "Creates records for each Account"; a card with a fixed count shows the number multiplied by "All counts ×", "×6 records" for 2 and 3, and the tooltip and the inspector say "2 × 3 = 6 records …"), and the remove button. Names are never cut: a heading of up to 40 characters wraps onto a second line, and the logical name and the multiplier wrap below each other when they do not fit side by side. Below, under the label "Columns of each
  record", one row per column on the card, lookups first, then the lists of participants of an activity (From, To, Cc …; "→ card, card", with a port like a lookup): name and value in mono, or "automatic" / "not bound" / what the run fills in ("your business unit", "you") in
  muted italic. A bound lookup row reads "→ card" and a chip, "each" (solid), "matching" (dashed outline in the accent) or "in turn" (dashed outline in `muted`), with a tooltip saying what it means (a long name or value wraps, so a row grows instead of hiding text), with its port on the left edge; an unbound row is an open socket with
  a hollow port. A required lookup carries a `*` after its name (the word "required" is the tooltip and the screen reader text), so it is not told by colour alone. Ports look small but catch the pointer from a frame of 7 to 9px around them, and a link let go within 32px of a port still binds. A recessed footer shows the status the records end in, when one was chosen. A row shows a "×" on hover that takes its column off the card (not on a required lookup); it is no tab stop, the column list does the same from the keyboard. Above the card's left end stands the pill button "+ Columns" (26px high, so it fits between two cards of a column) while the card is hovered, focused or the only selected one; it opens the column list. While a connection is
  dragged, rows and cards that take it show the accent tint with a dashed accent outline and become one big drop
  target; the others step back to 0.75 opacity (never lower: text stays AA). The selected card keeps the `accent-line`
  border. When it is the only selected one, every row has the same editor as the inspector (28px high, in the place of the value, so the card does not change
  its size), and an open lookup has the dropdown of the cards that fit. On every other card a value is text that gets a frame under the mouse; one click on it selects the card and puts the
  focus into that field, a dropdown opens at once. Such a value is no tab stop. Several cards can be selected (Ctrl+click, Shift+drag a box, Ctrl+A);
  Ctrl+C, Ctrl+V (at the mouse) and Ctrl+D copy them with the links among them and their links to cards that stay. The copy button in the head of the inspector
  does the same as Ctrl+D. A copy never covers a card: it lands below what stands in its way.
- **Inspector:** the editor of the selected card (the last one when several are selected, with a note): title and
  remove, then count, canvas label and status, then "Columns", one list with the lookups first (a bound lookup shows "→ card", its chip and a remove button, with one plain sentence under it that says what the lookup does ("Creates 2 records for every record of Account." "Records take turns using the 4 records of Contact." or "Each Order gets the Account of its Request.") and a small underlined "Change" button that picks the link, where this is chosen (see "Link inspector"); an
  open lookup has a dropdown of the cards that fit, or, when there is none yet, a dashed "+ New Price List card" chip that adds and links it (its tables in words when it can point to more than three); a list of participants has the same dropdown and, under its name, one line per card in it with "always all" or "in turn" and a remove button; every other column has its name, a compact value editor and remove) and one
  dashed "Add column" dropdown for all of them, where a lookup reads "Vermittler (new_vermittlerid) → Contact". A card without columns says that required columns are filled automatically. The count shows on the card while it is typed, after a pause of 400ms. Empty state: one line asking to select a card.
- **Link inspector:** a link picked on the canvas (click, or Enter or Space on a focused link; links are focusable and named "Link Anfrage → Kontakt (Kunde)") replaces the card in the inspector, and cards and a link are never selected together (a box around cards wins over the links it touches). Delete or Backspace on the canvas removes it, as does the close button in the inspector head ("Remove link", one undo step; undo keeps the link picked while it is still on the plan). A lookup link shows the choice "How many X per Y?" as option cards, each a whole radio label with a recessed accent-tint fill when chosen: "Every Y gets 3 × X" (for each) and "3 × X in total, Y in turn" (in turn), each with one plain sentence and a small picture (parent boxes `surface-2`, one square per record in `accent`, ghosted `accent-line` for in turn, at most 3 boxes and 6 squares with "+n"), then a result line "Creates 6 records" (`role=status`, the plan's real total for the card, "more than 10,000 records" when cut off). With other "for each" lookups on the card, the wording drops the claims that would no longer hold ("Y in turn", "in every combination …") and the pictures are left out. When the other links of the card lead to the same Y, a third option comes first and is the default: "The Y of its Z" (matching), with the way it follows below ("X → Z → **Y**") and no picture. A lookup to one existing record has no choice; one to a pool only between matching and what the pool does ("Y in turn", "Y by chance"), and only where another link leads there ("Which Y for each X?"). A many-to-many link shows only its name and the remove button. Several "for each" lookups multiply every combination of their parents' records; where those parents share an ancestor (both descend from the same account) only combinations that belong to the same ancestor record exist, and a hint under the result names that card. The first lookup bound on a card to a card that creates records is "for each" by default; every later lookup starts as matching where another link leads to the same card and as "in turn" elsewhere, so binding one more lookup never changes a card's count. Choosing "in turn" everywhere is valid (a fixed count) and stays when other lookups are bound or removed. The card inspector has no such section; counting stops once a card is over the limit per card and the result then says "more than 10,000 records".
- **Empty canvas:** a panel in the middle of the free rectangle (460px at most) with a heading and three numbered steps (add tables, link the cards, start run; number in an `accent-tint` disc, a bold word and one plain sentence each), then "Or start from:" with the ways that need no table: an existing record, a saved collection (only when there is one) and a collection file. It is the whole onboarding: no tour, no tutorial, and it goes away with the first card. A table can be dropped on it. While the table list is folded away, step 1 has a "Show tables" button. In a low window the panel scrolls.
- **Linking without knowing how:** a line drawn from a card's port to any place on another card links the two, whichever of them holds the lookup and from whichever of its two ports (`linkOptions` in core). One lookup that fits is taken; with several, or when each table can point to the other (account and contact), a menu at the pointer asks "Which lookup links the two cards?": the lookups of the card the line started at first, the required ones marked with *. For an activity and somebody who can take part in it only the user knows whether that is the sender or a recipient, so the menu asks as soon as one of the activity's lists fits ("Contact in E-Mail as …": the lookups and the lists of the activity that fit and still have room). A line that ends on a lookup row means that lookup when the row can take it (the others are dimmed); on a dimmed row the menu asks. A line dropped on a card that cannot be linked says why. While the line is dragged the cards that can be linked light up, the others step back. A one-sentence hint with an `accent-line` border stands at the top centre of the free rectangle while no card of the plan is linked although some could be, later only while the selected card has no link; a fitted plan leaves 32px for it. A message of the plan bar stands at the same place and takes the hint's turn; a refusal stays until the plan changes or its close button is used. A selected card without any link shows "Links" in the inspector: each pair of cards that can be linked, in either direction ("Contact → Account"), with a button per lookup or list under it, six pairs at most. The ports of the hovered and the selected card grow from 8 to 12px.
- **Canvas tools:** a small floating strip (panel surface; a small strip, so it uses the 10px `radius` step) at the bottom left of the canvas with Undo, Redo and "Fit view" (icon buttons, 28px) and, set off by a rule, the labelled command "Tidy up" (DE "Aufräumen"; icon and word, 28px high, tooltip "Arrange the cards by their links, parents on the left (Ctrl+Shift+L)"; disabled with fewer than two cards). The strip and the link legend share the bottom of the free rectangle; where it is too narrow for both (960px with the table list open), the legend stands above the strip. Ctrl+Z undoes, Ctrl+Shift+Z or Ctrl+Y redoes the last change of the plan (not while typing in a field, where the browser's own undo wins). Removing cards shows a one-line "Card removed · Restore" notice at the bottom of the canvas for a few seconds. Delete and Backspace remove the selected cards (or the picked link, see "Link inspector"), but only while the focus is on the canvas (or nowhere in particular), never on a tab, a list row or an inspector button. After "Restore" the focus moves to the canvas. The view fits the whole plan on the first card and when a plan is loaded or imported. As long as the user has not panned or zoomed, it does so again when a card added with "+" or a new link leaves something out of sight, unless that needs a zoom under 0.5 (too small to read); once the user moved the view, or for a card dropped or pasted at the pointer, only the new card is panned into view with the zoom kept. "Fit view" and "Tidy up" hand the view back to the tool. A fitted plan stands in the middle of the free rectangle, above the canvas tools. Under `prefers-reduced-motion` the view jumps and CSS transitions are off.
- **Tidy up (U11, chosen 2026-12-17 as "A + context menu"):** arranges the cards by their links, left to right (rule in `src/core/plan/layout.ts`, a pure function). A parent is a card a lookup points to (the card of an existing record is always one; a many-to-many link counts with its `from` card as parent; a link that would close a cycle is ignored). A card sits one column right of its deepest parent; the columns are `CARD_WIDTH` + 112px apart, so a link's vertical piece and its label ("for each ×2", "in turn") fit between them and never sit on a card. Rows are ordered by the barycenter heuristic (a few sweeps) and each card is then moved towards the middle of its linked cards as far as the cards above and below allow, so a parent is centred on its children. Separate groups of linked cards are stacked, each from the first column; cards without any link form a band of rows below. The result depends only on the order of the cards, their sizes (measured by the canvas, estimated until then) and the top left corner of the group, never on where the cards stood, so tidying twice changes nothing. It is one undo step, keeps the selection and then fits the view (instant under `prefers-reduced-motion`). **Left to right only:** the ports are on the left edge (lookup rows) and the right edge of a card and cannot move to the top and bottom edges, so the top-to-bottom variant of the mockup is not built. A link that would still cross a card (it skips a column) leaves its port, takes a lane above the cards in the way and comes down beside its target (`src/ui/canvas/linkRoute.ts`); the labels of several links into one card are staggered.
- **Cards placed by hand:** a card the user positions explicitly is marked (`placedByHand` on the card, optional in the collection file): dragging it, dropping it from the explorer at a spot, and pasting or duplicating it (the copy lands where the user put it). A card added with "+", Enter or a double click on an explorer row gets the next automatic place (below everything in the shorter of two columns, each card counted with at least 148px so it can grow; the columns are as far apart as linked cards are; `freeSlot`) and stays free. Cards of files without the mark (saved before it existed) are free to move until they are dragged; the tool does not guess from their positions. A card that was not placed by hand moves next to its link partner when it gets linked (one column right of its parents, at the partner's height or the first free place below, in the same undo step as the link) unless it already stands within about a column of its parents. "Tidy up" clears the mark of the cards it arranges. Nothing else moves cards by itself.
- **Column list (variant A of the mockup, chosen 2026-12-27):** a 340px panel beside a card (right of it, else left, always inside the window) that ticks the table's columns on and off, lookups and all others together. It opens with "+ Columns" above the card, with a right click on the card or with Shift+F10 on it, and stays open while several columns are ticked ("Choose Business Unit" closes it, because the inspector asks next which one). On top is a search field (display name, logical name, target table) with the focus in it; Enter ticks the first match, which is tinted (nothing happens when it is on the card already), and selects the text for the next word. Below, "On this card" and "More columns" as they were when the list opened, so no row jumps away under the pointer; each row has a native checkbox, the name, the logical name in mono and the type, or the link icon and the target for a lookup. A required lookup is ticked and locked. Under a ticked lookup without a target stand chips: the cards it can point to and, dashed, "+ New Contact card", which adds that card on the left and links it in one undo step (left out for a lookup with more than three target tables). Arrow keys move, Space ticks, Escape closes and gives the focus back; Tab out of the list, a press or the focus outside the list and its card closes it too. It is no modal dialog: undo and the other shortcuts work meanwhile. It follows its card when the view moves, and a link made in it moves the view so that the card and the list stay where they are; for a new card the view moves only as far as the list can stay on its side. A list of participants of an activity (From, To, Cc, Bcc, attendees) is a column here like a lookup: its chips stay and the linked cards are pressed, because it can hold several (From and the organizer one, where the next card replaces the first); without a fitting card it says which one to add. Values are not edited here but in the inspector. Not for a card of an existing record, which sets no columns.
- **Record that exists:** the inspector asks for the column and the value. The value is a text field with a list of what the environment has (search while typing, 50 at most, free text stays possible), as wide as the field and drawn like the list of `Select` with the same floating logic (`useFloatingList`). For a table whose new records are not allowed (business units) the checkbox "Use an existing record" is ticked and locked, with a line below that names the setting, and buttons that would add such a card say "Choose Business Unit" without the plus.
- **Settings, "Advanced":** what most people should not need, last in the dialog. One switch with a line that says what plans do while it is off and on: "Allow new business units", off by default.
- **Canvas menu:** a right click on the empty canvas or on one of several selected cards (on a single card it opens the column list, unless that is a card for an existing record), or Shift+F10 / the context menu key with the focus there, opens the menu "Canvas commands": "Tidy up" (Ctrl+Shift+L), with two or more cards selected "Tidy up selection (n)", then "Fit view" and "Select all" (Ctrl+A). It is the `MenuList` of the menu button (roving focus, Home and End, Escape closes and gives the focus back to the canvas or card, Tab closes and goes on from there) placed at the pointer or, from the keyboard, at the focused card or the top left of the canvas. An empty canvas has no menu. "Tidy up selection" arranges only the selected cards among themselves (only the links among them count), starting at their current top left corner and moved down past any other card in the way; the other cards never move, and links to them are not considered.
- **Explorer list:** search field, chips "All n" and "Custom n" (DE "Alle n", "Eigene n"), rows with display name and mono logical name. Each row ends in a "+" that is always visible in `muted` and turns accent on hover, focus and for the selected row; it sits beside the name, never over it. A double click on a row, Enter or "+" on a focused row adds the card; a click or Space only shows the table's columns.
- **Links on the canvas:** 2px in the kind's colour and 3px on hover and keyboard focus, an arrowhead (always `muted`, unaffected by hover, scales with the cards) at the card the lookup points to. They must keep 3:1 against the canvas in every theme (theme test). Three kinds, told by line style and by word, never by colour alone: "for each" (the card is created for each record of the parent) is solid in `accent-line` and labelled "for each ×2" (just "for each" when several lookups multiply); "in turn" (the parent's records are handed out one after the other) is dashed in `muted` and labelled "in turn"; "matching" (each record gets the one its other links lead to) is dashed in `accent-line` and labelled "matching". A participant of an activity is a dash-dot line out of the row of its list, labelled only when its records go "in turn". A small legend in the bottom right corner of the canvas (a sample line and a word each, the full sentence as tooltip) explains the kinds of link that are on the plan, and only those (a lookup to existing records is none of them unless it matches: its label names the lookup).
- **Value box:** the editor of a text, number or date on the card, in the inspector and on the Columns tab: a text field with a button at its end, a calendar for a
  date, a bulb with suggestions for a text or number (a chevron looked like a dropdown, and people waited for a list instead of typing). Empty it says what happens ("automatic"), and once it has the focus what to type. The button is no tab stop, so Tab goes from value to value; Alt+Down opens it from the field. Enter takes the value and stays in the field, and Ctrl+Z then undoes it in the plan. Suggestions show only what the
  column takes and land as text in the field, where they can be changed. A field for text with several lines grows with it, and Enter starts a line there instead of taking the value.
- **Calendar:** the tool's own, never that of the browser (it ignores the theme, and typed forms such as `today+14d` would be lost). A panel at the field with the month, "Counted from the day of the run"
  (today, +7, +30, −30 days) and, for a column with a time, the time with "UTC" beside it. While the value is counted from the run the time is off, because setting it would make a fixed date. In a low window the panel covers the field rather than scroll. Arrows go by day, Page up and down by month, Enter takes the day.
- **Several choices:** a dropdown whose list has a tick per option and stays open while ticking.
- **Dropdown:** the tool's own, never the native menu (it ignores the theme). Closed it looks like a field with a
  chevron, the list uses `surface`, the panel shadow, an accent tint on the active entry and a bar on the chosen one.
- **Problems tab:** one row per problem (a button that selects its card), then the warnings: a static row with the alert icon and "Warning:" ("more than 1,000 records in total"), or the card and "Kunde can differ from the Kunde of its Anfrage." (the word "Warning:" for screen readers) with a small button "Match them" and, where matching changes the count, "Matching them makes it 6 × Order."; a warning never disables Start run and counts in the tab's number.
- **Dock:** tabs only, counts as plain text, Problems count in `danger-text`, selected node name small on the right (shortened over 200px; where it does not fit beside the tabs it goes as a whole). The tabs follow the ARIA tab pattern with automatic activation: the selected tab is the only tab stop, Left/Right (wrapping), Home and End select and focus a tab. Tabs that do not fit move into a "⋯ n" menu (see "Narrow windows").
- **Menu button:** the tool's own, never a native menu (its list, `MenuList`, is also the canvas menu): a button with `aria-haspopup="menu"`, `aria-expanded` and `aria-controls`, whose list (`role="menu"`, panel shadow, drawn inside the themed app) opens on Enter, Space, click or the down arrow with the focus on the first command; arrows, Home and End move, Escape closes it and gives the focus back to the button, Tab closes it. A row can be a note (summary text, skipped by the arrows).
- **Columns tab:** one fixed-height row per column (windowed), in the order name, display name, value (only while a card is selected), type, required, rules. The rules are a small info icon with the full text as tooltip, so the value editor fits without scrolling sideways with explorer and inspector open at 1280px.
- **Keyboard:** Ctrl+Shift+L tidies up (not while typing in a field, not behind a dialog), Shift+F10 or the context menu key opens the column list on a card and the canvas menu elsewhere. Ctrl+B, Ctrl+J and Ctrl+Alt+B toggle the explorer, the bottom area and the inspector; F6 and Shift+F6 move the focus to the next or previous area (tables, canvas, inspector, bottom area); Enter on a focused card selects it and moves the focus to the inspector. In a narrow window Ctrl+B and Ctrl+Alt+B open and close the flyout and the drawer (nothing is saved), F6 and Enter open the area they go to and close it again when the focus moves on (also with Tab or Shift+Tab out of it, so it never hides what has the focus), and Escape closes it (in the flyout's search field the first Escape only clears the text). The table list and the dock tabs are one tab stop each, arrows move inside them. The markup order, which is the tab order, is tables, plan bar, canvas, inspector, bottom area; the grid places them (see `.workspace`).
- **Start run:** never a dead button. While it cannot run it stays focusable (`aria-disabled`) and a one-line reason shows on hover and focus ("Add a table first.", "Not connected.", "Loading metadata …", "N problems: open Problems"); a click with problems open the Problems tab. A plan over the warning limit never blocks the button. The confirmation reads from what to check to what few need: how many records go where with the environment chip like in the header, the records per card, the accent line "This run creates N records, more than 1,000.", the automation of the tables, the run prefix `TDG-<RunID>-` ("Names start with") with a copy button, and, folded away under "Run as another user, time and load", the user to run as and the estimate (open from the start when a user is kept from the run before, who is also named in the first sentence). An existing record that is not there is named above everything else, and Create stays disabled. Cancel and Create stay in sight while the dialog scrolls.
- **Plan bar:** a region of its own ("Collection") and a pill in the header row next to the brand: name, the number that multiplies the records of the whole plan ("All counts ×"), then the plan numbers (cards, links, records) which never get cut off and, when the run creates more than 1,000 records (`MANY_RECORDS_WARNING_THRESHOLD` in core), turn into a warning: `warn-text`, an alert icon, "Warning:" for screen readers and a tooltip, then Save and Import, the Export menu (collection file, diagram) and the Code menu (in a narrow plan bar the cards and links are icons, the records keep their word, and Import and the exports sit in the "File" menu, see "Narrow windows"). Every way to save, "Save and …" and "Save as new" included, asks for a name in a small dialog while the plan still has the name every new one starts with; Ctrl+S answers the question too. Unsaved changes are a small `warn` dot after the numbers (tooltip and screen reader text "Unsaved changes"), not a phrase. A dialog that would discard unsaved work offers Cancel, "Discard and …" and the primary "Save and …".
- **Run tab:** phase with an icon (check in `ok` when finished without failures, alert in `danger` otherwise), a progress bar (`accent`, `ok` when done), the progress text as a polite live region and "Clean up this run", which opens the Cleanup tab. Below, how many records each card got ("3 of 5" when some are missing), then the created records, each with its card and its name, and last the calculated and rollup columns.
- **Recent runs:** an open run begins with "Delete the N records of this run" (not for a run of another environment, or when the log lacks ids). A run whose records were deleted says so ("since deleted", "partly deleted"); a record that is gone is plain text without a link.
- **Created record** (Run and Recent runs): name and id are one underlined button that opens the record in the browser; a chain icon button beside it copies the link (not the copy icon, which reads as "copy the id") and shows a check mark for a few seconds. A failure stands on its own line under the row in `danger-text` with the alert icon. A record saved without an id is plain text and says why it has no link.
- **Cleanup tab:** first what the tool does itself: "Which run do you want to delete?" with one radio row per recent run (id, "today, 7:12 PM", number of records, cards and counts in `muted`) and below a line "All test data of these tables", which reaches colleagues too and is never preselected. The latest run is; after a deletion nothing is. A run of which only records can be left that the tool does not know says "maybe some left" instead of a number, with the reason in `muted` below the list and only the job as a button. When the columns of a table cannot be read, an alert with "Try again" says why there is no job. The buttons name the choice: primary "Delete N records of K8LY9" and "Create bulk-delete job instead", or only a primary "Create bulk-delete job" where the tool cannot delete by id. A long list scrolls by itself, so that the buttons and the outcome below them stay in sight. A row says what is left of the run, not what it created. What the user can do by hand is folded away under "Do it yourself in Dynamics 365": the steps, "Copy all" and one FetchXML per table. Without anything to clean up it says when there will be.
- **Buttons:** primary in `accent` (`accent-ink` text, 44px high in the header, 32px elsewhere), secondary as `panel` buttons with a `line` border (inside the header and the plan bar without a border, with `surface-2` on hover; dialogs opened from there keep it), icon buttons 28px square.

## Logo

The yellow contact card with fake glasses, nose and moustache, a made-up customer: one picture in the ToolBox, in the marketplace and in the header of the window.
It is one of three characters with the same dark outline, one for each tool of this repository, chosen by the owner on 2026-12-28. `public/icons/tdg.svg` is the
source of truth, `icon.png` the same picture for the marketplace.

- **No tile.** It stands free in the header at 32px. It is an image file with its own colours, the same in both themes: colour rules (`var(--…)` only, raw values
  only in theme files) cover CSS. The dark outline carries it on light grounds, its white edge on dark ones.
- **Clear space** around it is a quarter of its width; the minimum size is 16px.
- The wordmark is "Testdata Designer" in Plus Jakarta Sans 700, never set in its colours.

## Do's and Don'ts

- Placeholder text uses the `placeholder` role (AA on `bg`, `surface` and `surface-2`, checked by the theme test); the browser's own grey is switched off.
- Do use role variables only; new colours go into every theme file and `THEME_ROLES`.
- Do keep UI copy short and concrete in both languages ("Lauf starten" / "Start run", "Erneut laden" / "Reload").
- Don't add hard offset shadows, gradients, glass or decorative illustrations, and keep the radii to the three steps (10, 16, pill). The only exception is the icon in PPTB,
  which is an illustration of its own.
- Don't use the accent for decoration; it marks action, selection and links. Warnings use `warn`, problems `danger`, always with an icon.
- Don't crowd the header with status information, and don't put inputs on cards that are not selected: many cards side by side have to stay readable.
