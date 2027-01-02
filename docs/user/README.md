# Explore Oakhall

Oakhall works like a spreadsheet, and one cell is always selected. Point at a number or select its cell to see in
the formula bar where it comes from. The arrow keys move between cells. Click a
column head to sort, and use the tabs at the bottom to change pages.

The menu has six entries. Click a name to open its start page. **Simulator**, **Wiki**, **Stats**, **Oakspire** and **FAQ** have
more pages: hover over the name or use the arrow next to it to see them. Press `Ctrl+K` (`Cmd+K` on a
Mac) to search all wiki entries and pages. `/` does the same, but
jumps to the filter on pages that have one.

Look for **More Oaken Tower** at the bottom of the home page to find the official Oaken Tower
Discord server, oaken.gg, the Oaken Tower Wiki and Oakdle, a daily guessing game. You can also find these links in search
(**Ctrl+K**), the mobile menu and **Method and limits**.

## Combat simulator

The start page under **Simulator** opens your last build, empty towers or the Oak. Under **Combat** you build two towers, or fight the Oak to measure damage. Every click on **Fight**
simulates 40 fights with new seeds and shows the one in the middle, sorted by HP
lead. Against the Oak, it is sorted by length. In a duel, the
table "How it ended" says how many of the 40 fights you win.

- **Result** shows who wins and which item did the work. **Change items** opens the
  item list. A click on a slot opens it too, and a new fight brings the result back.
- Select a slot, then click an item. You can also drag items between slots.
- With a slot in focus, use the arrow keys to move, `0` to `3` to set the star
  level and Delete to clear it.
- Change single stats, the slot type, HP, starting Shield, level and perks of each tower. The slot list
  shows the bonus on the day you set.
- Use **Add stat** to give an item a stat it does not normally have.
  Set **Rotation** if you turned an item, since some items act on the slot they face.
- **1x** and **2x** set the game speed. Some game timers differ between the two.
- **Best order of your items** ranks orders by simulated win rate against your rival.
  Average HP lead breaks ties. **Use this order** applies the result. The search uses
  your game speed and keeps slot types in place. Items can turn if you chose Packing
  Lesson on day 6. **Stop** cancels the search. The
  search can miss an order that is almost as good or slightly better.
- Against the Oak, the search shows the best order for the first 30 s and the best one for total
  damage. If one order wins both, you see **Best for both**. Percentages compare each order with
  yours. The first 30 s is game time, so it lasts 15 s at 2x. The total
  counts until your tower falls. Both include Sudden Death. **Use** applies an order and keeps the table, so you can
  try the others too. An arrow on an item shows where it faces.
- For **Wild Magic**, select the active packs in your run. Without them, the simulator
  skips the ability.
- **Build code from the game** loads a tower that you copied in the game. Paste the code and
  click **Load**. Check **Day** and change it if needed. A code has no day, so the simulator
  sets an estimate when it can. Otherwise the day stays unchanged. **Copy code** writes a build code
  for your tower. A code holds one perk and one encounter per day, and we have not tried these codes in the game yet.
- **What stays after the fight** lists permanent changes, such as Burn an item gained.
- **Copy link** copies a URL with both towers, the day, and the game speed.
  Older links that name a recorded fight still load both towers.

Only the perks Chosen, Turtle and Electric change the fight itself. Others give items, slots or gold
before it, so add those to your tower. For Electric, enter the higher Shock damage. Encounters do not
change your tower, so enter what they gave you, such as the Shield from Heavy Armor. If the simulator leaves out an ability or slot in your fight, the line
below the result names it.

## Shop, Chest, Present, Health and Leveling

- **Shop** rolls shops with the odds of your level. Set the Stock perk, the reroll
  price and the packs in play. Press `R` to reroll. Point at an item to see what it
  does in the formula bar, and click it to buy it. Pick an item and a number of
  copies to see how many days and how much gold they take. **Next day** gives a free
  shop and resets the reroll price. Changing the item, the copies or the rerolls per day
  only affects the search. Everything else resets the visit, except **You own**.
  Luck is the chance that a reroll gives a Lucky Shop. One of them sells items you own;
  if you own nothing, the simulator fills it with ordinary offers instead. **You own** stays
  optional for testing owned-item offers and pack weighting, and items you buy count too. Free rerolls are used first,
  and half-price ones lower the cost of the next reroll. The chart shows how many
  shops 1,000 simulated searches took.
- **Chest** and **Present** open one, or 100 at once. The table compares
  the estimated chance of each reward with what you were offered.
- **Health** shows max HP, XP and income for levels 1 to 15. Add the rewards of
  Priest, Cleric and Bishop, and the level you take them at. Below the table are the
  formula and what changes at 20,000 HP and above. Select a level-up to see its numbers in the formula bar.
- **Leveling** shows which days to buy XP on to reach a level as soon as possible, while
  keeping a fixed amount of gold for items each day. The second table compares levels to stop at
  and how much gold is left for items in total. It leaves out gold and XP from perks,
  encounters, items and sales.

We do not know how likely each reward is, so chests and presents assume equal odds.
The number of openings until you find a reward is estimated from its chance. The shop says so when no
recording shows a Lucky Shop yet. The search keeps the day, shop level, Luck and your owned item
the same. **Method and limits** lists
every rule and how sure we are of it.

### Seeds

Shop, Chest, Present and Combat show a seed. Enter the same seed with the same
settings to get the same results again. These seeds are not from the game. You cannot
use them to predict the shops in your own run.

## Wiki

The start page lists all kinds of entries, the items of each pack and encounters by day. Each kind has its own
index with filters. Filter items by a stat to get a sortable column for it.
**Group by** splits a list, for example by rarity or pack. Each group row shows the
average of its number columns and folds with a click. An item with two tags is in
both groups. An item page compares all star levels, shows where the item comes from
and links to items that work with it.

## Stats

- **Item rolls**: estimated chance to see an item by shop level and number of shops.
- **Item comparison**: top items by one stat. Items with a charge icon next to their name stop when their
  charges run out. The formula bar shows how much damage they deal until then.
- **Packs and rarities**: average damage per second, price and effects of the items in each
  pack and of each rarity.
- **Rewards**: which chests and presents can offer a reward, and how often. It also shows what a present
  costs, and the average half price of the rewards in each chest or present. Items sell for half their price.
  Potions and candies cannot be sold, but count the same way.
- **Simulator accuracy** shows how many recorded fights the simulator reproduces exactly.
  Fights without randomness use one replay. If randomness could affect the result, the simulator
  tries up to 10,000 seeds. The score gives partial credit for close results. Follow
  **recorded results** to inspect the recordings or **build codes** to try two towers in **Combat**.
  The page also compares the max HP formula with the HP that recorded towers started with.
- **Game quirks**: things the game probably does by mistake, and how much each one
  changes your HP lead in the fight on the Combat page.
- **Method and limits**: where the numbers come from and what is missing.

Rarity chances by shop level come from the game. The chance of one specific item
is an estimate. It assumes seven items per shop, every pack in play and equal
chances within a rarity.

Everything labeled simulated comes from oakentower-rs and
can be wrong.

## Oakspire

Player stats for Oakspire, an AI research project that plays with permission from Bocary, the developer. The bot is private
and is not shared, sold or used to boost accounts. The overview has a profile card with the rank, and shows trophies and win rate, with Casual and
Ranked listed separately. **Picked items**, **Picked packs** and **Averages by run day** include runs from both modes.
Once real runs are recorded, these pages count only live runs in the current game version, which each page bar shows.
**vs. average** compares the average trophies of an item or pack with the average of all runs. It is colored only if the difference is
probably not chance. Numbers from fewer than 20 runs are gray and sorted last. Point at a number to see how far it can be off.
**Progress** shows how average trophies change: the line covers 7 days, a dot is one day, and the shaded area shows
how far the line can be off. **Latest runs** lists up to 500 individual runs with their
final tower. You can filter
by mode or type into the field above a column. Number fields accept `10`, `>8`, `<=5`
and `8-10`. The tower field searches item names.

The number next to the rating is its change over the last 7 days. The colors under **Trophies per run** show whether a
Ranked run with that result gains or loses rating in the current rank, like the table under **Ranked rating**.

There are no recorded runs yet. The pages show mock data, which is fake, so you can see what they will look
like. **Clear mock data** empties them and **Load mock data** fills them again. The **?** next to the name
leads to a page about the project, and **Steam** opens the profile.

## FAQ

Short answers to common questions about the game. Pick a topic or type in the filter. The search
(`Ctrl+K`) finds the questions too. Click a question to get a link to it.
**Controls** lists the shortcuts, **Status effects** compares effects at 1x and 2x speed, and **Ranked rating** shows
how much rating each result gives. **Troubleshooting** covers common problems, and **Fine details** covers exact timings.
Each page shows the game version it was checked for.

## Exchange

A custom 1v1 between two players. It does not work yet. The Oakhall server will pass builds between them,
so nobody has to copy build codes. The page does not send or store any builds yet. It lists what is not decided.
