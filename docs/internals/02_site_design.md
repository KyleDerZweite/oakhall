# Site design

## Who asks what

Most visits happen during a run, with seconds to decide. Planning between runs
comes second, checking a number third.

| Page | Question it answers |
| --- | --- |
| `/` | What can I look up or test right now? |
| `/sim/` | Which fight do I want to try? Own build, empty towers, the Oak or a recorded fight. |
| `/sim/combat/` | Who wins, and which item did the work? |
| `/sim/shop/`, `/sim/chest/`, `/sim/present/` | What is planned, and what helps until then? |
| `/wiki/` | Where is the thing I am thinking of? Searches every kind at once. Who appears on which day? |
| `/wiki/<kind>/` | Which entries of this kind fit my criteria? |
| `/wiki/<kind>/<id>/` | What does it do, how does it scale, where do I get it, what works with it? In this order. |
| `/stats/` | What are the most useful numbers, and can I trust them? |
| `/stats/rolls/` | How likely do I see this item at my shop level? |
| `/stats/items/` | Which items lead in a stat? |
| `/stats/rewards/` | Which chest or present offers what I need? |
| `/stats/accuracy/` | Where is the simulator wrong? |
| `/about/` | Where do the numbers come from, and what is missing? |

Every section has a start page that does something its dropdown cannot do. A
dropdown holds links and one live element, such as the current build. Do not
repeat the page list there. Add new
pages to `core/site.ts`, so menus and tabs pick them up.

## Look

The site is a spreadsheet for a pixel art game. Tables, bars and one line chart
carry the content. Numbers that are derived or read from the game explain
themselves in the formula bar.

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
