# Site design

## Who asks what

Most visits happen during a run, with seconds to decide. Planning between runs
comes second, checking a number third.

| Page | Question it answers |
| --- | --- |
| `/` | What can I look up or test right now? One sheet that fits on the screen. |
| `/sim/` | What do I want to try? A fight, or one of the other simulators. |
| `/sim/combat/` | Who wins, which item did the work, and would another order of my items deal more damage? |
| `/sim/shop/` | How much gold does it take to find this item? |
| `/sim/chest/`, `/sim/present/` | What do I get when I open it, and how often? |
| `/sim/health/` | How much max HP do I have at a level, and when is a reward worth the most? |
| `/sim/leveling/` | When do I buy XP, and does it pay back? |
| `/wiki/` | Which kinds of entries are there? What is in each pack? Who appears on which day? |
| `/wiki/<kind>/` | Which entries of this kind fit my criteria? |
| `/wiki/<kind>/<id>/` | What does it do, how does it scale, where do I get it, what works with it? In this order. |
| `/stats/` | What are the most useful numbers, and can I trust them? |
| `/stats/rolls/` | How likely do I see this item at my shop level? |
| `/stats/items/` | Which items lead in a stat? |
| `/stats/packs/` | What is each pack and rarity good at? |
| `/stats/rewards/` | Which chest or present offers what I need, and what is it worth? |
| `/stats/accuracy/` | Where is the simulator wrong? |
| `/stats/quirks/` | What does the game probably do by mistake, and does it matter in my fight? |
| `/oakspire/` | How does Oakspire do in its runs? |
| `/oakspire/items/`, `/oakspire/packs/` | What does it pick, and how often does that win? |
| `/oakspire/days/` | How strong is it on each day of a run? |
| `/oakspire/progress/` | Does it get better over time? |
| `/oakspire/runs/` | How did each run end, and with which tower? |
| `/oakspire/about/` | What is this project, and is it allowed? Unlisted, behind the **?** on the profile card. |
| `/oakspire/download/` | Can I have the bot? No. A joke page behind **Download bot**, not in the menus. |
| `/exchange/` | What will the custom 1v1 exchange do, and can I use it yet? |
| `/faq/` | How does this rule of the game work? |
| `/faq/controls/`, `/faq/status/`, `/faq/rating/` | Which key, how often does it tick, and how much rating? |
| `/faq/help/`, `/faq/details/` | Why does the game not run, and what are the exact timings? |
| `/about/` | Where do the numbers come from, and what is missing? |
| Any other address | Where can I go from here? |

Exchange is a single page without a dropdown until it has more to offer. Its texts are in
`core/plans.ts`. The Oakspire pages show player stats. `/oakspire/about/` says that it is an AI
with permission from the developer. It plays the same way
in Casual and Ranked, so items, packs and run days count both. Totals, progress and the run list tell them
apart, because opponents differ. The pages cover only the current game version, because a patch makes old results
misleading. Pages for older versions would be separate. The player can change several times a day, so there is no
version filter. The line chart shows its development instead. Every average shows its 95% range in the formula bar, and fewer than `fewRuns` runs never count as better or worse. Items in the
final tower have no comparison, because only long runs can have strong items. Live and simulated runs (`source`) are
never added up, and these pages show live runs only. Until there are real
runs, the [API](03_oakspire_api.md) sends fake runs. **Clear mock data** shows the empty tables
and **Load mock data** brings the runs back. Each page and the formula bar call them mock data. Every other section has a start page that does something its dropdown cannot do. A
dropdown holds links and one live element, such as the current build. Do not
repeat the page list there. Add new
pages to `core/site.ts`, so menus and tabs pick them up.

## Rules of a run

Shops, chests, presents, health and fights come from oakentower-rs. `core/run/` only holds what the
pages add: formulas for waiting times in `chances.ts`, names and pictures of rewards in `loot.ts`
and the hooks that call the simulator in `use.ts`. Do not add game rules here.
The level plan needs gold and XP by day, so `leveling.ts` in
`packages/simulator` implements those rules and a test checks the same plans against the
`progression` economy API. `/about/#rules` shows the
rules of the simulator with their status, plus the entries in `rules.ts` for what the site
assumes or leaves out.

One Lucky Shop sells items the player owns. Without any, the simulator keeps that Lucky Shop
variant, spends the same credits and fills free slots with ordinary offers. **You own** stays
optional: choosing an item or buying one updates the owned pool without resetting the visit.

A seed and the same clicks always give the same result.

## Look

The site is a spreadsheet for a pixel art game. Tables, bars and line charts
carry the content. Numbers that are derived or read from the game explain
themselves in the formula bar.

The home page takes this literally. Every block sits on cells with an address,
and formulas refer to real cells of the sheet. Give a block its place as a range,
such as `at="A2:B3"`. The rest of the grid stays empty.
A narrow column and two narrow rows separate the blocks.

Every other page uses the same blocks: they run to the edges, titles are rows with
the row number strip on the left, and dark gaps separate the blocks.

- One cell is always selected, so the formula bar never shows a placeholder.
  Pages without numbers have no formula bar.
- Work that takes longer than a moment shows eight squares that light up in turn, with its
  progress, over the old result. Quick work shows nothing.
- On scrolling, the header folds into the line of the formula bar.
- While a page waits for its first result, it shows the shapes of the result in their final size, so
  nothing jumps. It never shows a number that is not known yet.
- An empty result offers the way out, such as a button that clears all filters.
- Discarding something, such as a build or a shop visit, happens at once and shows a message with
  Undo (`core/toast.tsx`). Everything else reports next to its control.
- On small screens, dropdowns slide up from the bottom, and settings that few runs need are behind
  More settings. A table that fits the width keeps its header in view.
- There is no footer. The tabs navigate, and the credits are on `/about/`. The bottom bar,
  or the menu on small screens, links to the legal pages from `legal` (`core/site.ts`).
- Links to other sites about the game are in `elsewhere` in `core/site.ts`. The home page,
  the search, the mobile menu and `/about/` show them. Their logos are in `public/links/`:
  oaken.gg, Oakdle and Bocary Studios from their own sites, the others from [Simple Icons](https://simpleicons.org).
- Links to the studio behind the game are in `developer` in `core/site.ts`. `/about/` shows them.
- `uiIcon` returns an icon from `data/ui` of oakentower-rs, or nothing while the catalog lacks it. The Oakspire
  pages use it for trophies, modes and the flag of the current rank, such as `rank_gold_flag`.
- Pages have no intro sentences or footnotes. Explain a number in the formula bar and an
  assumption in `core/run/rules.ts`. A short notice in the bottom bar links to those rules.
- The FAQ texts are in `core/faq.ts`. `[Ink]` links to the wiki entry with that name, and backticks mark a key.
  Check the answers against oakentower-rs when the game changes, then raise `checked`. The rating table, the
  shortcuts and the troubleshooting tips are not in oakentower-rs.
- There is one search, `core/command.tsx`. Pages add filters, not a second search.
- Rarities use their color and packs their tag everywhere, also in dropdowns.
- A fight shows one simulated fight: the one with the median HP lead of 40. Do not
  chart all of them there. The accuracy page shows totals for all recorded fights.

Spacing uses 4, 8, 12, 16, 24 and 32 px. Corners are square. Hover, focus,
selection and transition times are defined once, under States in `sheet.css`.

Decoration comes from the game only: item sprites, star badges, slot frames, HP
bars and the stepped button. The pixel font is for the logo, HP, results and
buttons. Its O looks like a zero, so headings use the text font. Leave out anything that is neither data nor a
control. Controls, dropdowns and scrollbars are always drawn by the site, never
by the browser.

### Directions that did not work

**Metaphors without the game.** Ten earlier designs each wrapped the data in a
world of their own, such as a mountain climb, a weather map or a metro map. They
worked as designs, but nothing in them said Oaken Tower.

**Heartwood** built the site from wood: planks for buttons, shelves for the
wiki, tree rings for the fight. As a whole it looked odd. The texture competed
with the item sprites and made the site feel like a prop instead of a tool.
Avoid interfaces that imitate a physical material. This is about the overall
look. Single ideas from it, such as a radial fight timeline, a warm accent or
green, are fine elsewhere.
