# From plan to records

**The problem.** A useful test needs a chain: accounts with contacts, orders for both, lines for the orders. Every record needs the ids of others, many numbers
multiply, and the user wants to see the result before anything is written.

**The idea.** The plan is a small graph. One pure function turns it into the complete list of records with all values and links. The preview shows that list,
the run sends it, and the [export](code-export.md) prints it.

```mermaid
flowchart LR
    plan["Plan<br/>cards and lookups"] --> f
    meta["Metadata of the tables"] --> f
    seed["Seed and time"] --> f
    f(["previewRun"]) --> list["Every record:<br/>values, links, run prefix"]
    list --> p["Preview"]
    list --> r["Run"]
    list --> e["Export as code"]
```

So the preview shows what the run creates. There is no second place where values are made. Only values relative to the current time, such as in two hours, move
with the start of the run.

## Levels

A record can only point to one that exists. Each card gets the level after the highest of its parents, and one level is finished before the next begins.
Everything within a level may run at the same time.

```mermaid
flowchart RL
    subgraph l2["Level 2"]
        line["Order line"]
    end
    subgraph l1["Level 1"]
        contact["Contact"]
        order["Order"]
    end
    subgraph l0["Level 0"]
        account["Account"]
        product["Product"]
    end
    ex["Price list<br/>exists already"]
    contact --> account
    order --> account
    order --> ex
    line --> order
    line --> product
```

A card for a record that exists already creates nothing, so it has no level. Sender and recipients of an activity count as parents, because Dataverse takes them
only together with the activity.

## How many records?

A lookup is "for each" (this many for every parent record), "in turn" (the parents are handed out one after the other) or ["matching"](#which-parent). With one "for each" the numbers
multiply. With several it gets interesting.

**Parents that have nothing to do with each other** give every combination:

```mermaid
flowchart LR
    c["Card with 1 record for each<br/>of 2 regions and 3 products"] --> n["2 × 3 = 6 records<br/>1·A 1·B 1·C 2·A 2·B 2·C"]
```

**Parents with a common ancestor** must not. Take two accounts with two contacts and two orders each, and a visit "for each contact and each order". Every
combination would be 4 × 4 = 16 visits, and half of them would connect the contact of one account with the order of the other. Nobody means that.

```mermaid
flowchart TB
    a1["Account 1"] --> c1["Contact 1"] & c2["Contact 2"]
    a1 --> o1["Order 1"] & o2["Order 2"]
    a2["Account 2"] --> c3["Contact 3"] & c4["Contact 4"]
    a2 --> o3["Order 3"] & o4["Order 4"]
    c1 & c2 --- v1(("4 visits")) --- o1 & o2
    c3 & c4 --- v2(("4 visits")) --- o3 & o4
```

The planner therefore joins the parents over the ancestors they share, like a database would, and gets 8. The number in the plan, the preview and the run all
come from this one calculation.

A card may create at most 10,000 records. For parents with a common ancestor the counting stops there, because every combination has to be looked at. The window
then says "more than" instead of a number. The scale factor of a plan multiplies the cards without a "for each" parent, and the rest grows with them.

## Which parent?

An order points to its customer and to a request, and the request belongs to a customer, too. Handed out in turn, the two customers would differ, and a test
would stumble over data nobody could enter by hand. "Matching" follows the other links of the record instead:

```mermaid
flowchart LR
    order["Order"] -- "for each" --> request["Request"] --> contact["Contact"] --> customer["Customer"]
    order -. "matching" .-> customer
```

- It is chosen by itself as soon as such a way exists, also when the link that closes it is made further up. Chosen by itself it never changes a count: a
  lookup that is "for each" stays so, and a user who has chosen "in turn" where the way was there keeps it.
- When a user matches the only "for each" lookup of a card, the first link of the way becomes "for each" instead (or, when that one matches itself, the link it follows), so the card is still counted per record of
  something. Its count can change with that: one order per customer becomes one order per request.
- With several ways the one that begins with "for each" counts, because the records are made for what it points to, then the shortest.
- A pool of existing records matches, too, in turn or by chance. A card for one existing record has nothing to choose.
- Two lookups straight to the same card do not match: the customer and the broker of a request may well be two different contacts.
- While nothing leads there any more, a matching lookup hands out its parents in turn. The file keeps the choice.
- For the plans in which two records do differ, the tab "Problems" says so and offers to match them, with the new count where it changes. It looks at the
  records of the plan, so a plan with one customer gets no warning. The warning stops no run.

## Chance that repeats

The values are random, but every one comes from a seed:

```mermaid
flowchart TB
    seed["Seed of the run"] --> id["Run ID, 5 characters<br/>TDG-K7M2P-"]
    seed -- "+ card + column" --> s1["Seed of Account, City"] --> v1["Lyon, Lille, Nantes"]
    seed -- "+ card + column" --> s2["Seed of Account, Revenue"] --> v2["410, 87, 933"]
```

- The same seed and time give the same records. That is how an interrupted run can [go on](run.md#going-on).
- Each column of each card has a seed of its own, so a new card or column does not change the values of the others in the preview.
- After every run the tool takes a new seed, or two runs would have the same run ID and the cleanup could not tell them apart.
- Mail addresses end in `@example.invalid`, web addresses in `.example.invalid`, and phone numbers are fictional ones, so no automation can reach a real person.

## In the code

| What                     | Where                                                                                                                                                                                                                                                                                                       |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shape of a plan          | [model.ts](../../tools/testdata-designer/src/core/plan/model.ts), [collection.ts](../../tools/testdata-designer/src/core/plan/collection.ts)                                                                                                                                                                |
| Levels                   | [planner.ts](../../tools/testdata-designer/src/core/plan/planner.ts)                                                                                                                                                                                                                                        |
| Numbers and combinations | [structure.ts](../../tools/testdata-designer/src/core/plan/structure.ts)                                                                                                                                                                                                                                    |
| Matching                 | [matching.ts](../../tools/testdata-designer/src/core/plan/matching.ts), [warnings.ts](../../tools/testdata-designer/src/core/plan/warnings.ts)                                                                                                                                                              |
| Records and values       | [preview.ts](../../tools/testdata-designer/src/core/generate/preview.ts), [values.ts](../../tools/testdata-designer/src/core/generate/values.ts), [random.ts](../../tools/testdata-designer/src/core/generate/random.ts)                                                                                    |
| Tests                    | [matchingLinks.test.ts](../../tools/testdata-designer/tests/integration/matchingLinks.test.ts), [multipliers.property.test.ts](../../tools/testdata-designer/tests/properties/multipliers.property.test.ts), [seedStability.test.ts](../../tools/testdata-designer/tests/integration/seedStability.test.ts) |
