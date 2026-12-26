import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { ability, chance, find, item, number, packs, shopOdds, shopRarities, shopSize, stars } from './core/data'
import { bonuses, health, healthCheck, healthSteps, type Bonus } from './core/run/health'
import { chestLoot, lootChances, open, openingsUntil, presentLoot, reward, type Loot } from './core/run/loot'
import { newSeed, Rng } from './core/run/rng'
import { cheapRerolls, copiesChance, firstShop, luckyShops, pay, plan, quantile, reroll, search, shopPool, shopsFor, type Credits, type Goods, type Lucky, type Setup } from './core/run/shop'
import { Choice, Picker, SeedBox, Stepper, Tag } from './core/ui'
import { Cells, Columns, fx, Gold, Head, type Col } from './sheet'

/** State that stays while the reader looks at another page. */
const kept = new Map<string, unknown>()
function useKept<T>(key: string, first: () => T) {
  const [value, set] = useState<T>(() => { if (!kept.has(key)) kept.set(key, first()); return kept.get(key) as T })
  return [value, (next: T) => { kept.set(key, next); set(next) }] as const
}
const count = (value: number, name: string) => `${number(value)} ${name}${value === 1 ? '' : 's'}`
const Inputs = ({ children }: { children: ReactNode }) => <dl>{children}</dl>
const Input = ({ name, children }: { name: string; children: ReactNode }) => <div><dt>{name}</dt><dd>{children}</dd></div>
const GoldIcon = () => <img src="/sprites/ui/gold.webp" alt="gold" />
/** What an item, potion or candy does, in the words of the game. */
const about = (id: string, star = 0) => { const entry = find(id); return !entry ? reward(id).name : entry.item ? ability(entry.item, star) ?? 'No ability.' : entry.text }
/** One thing on offer. A click takes it, and the formula bar says what it does. */
const Offer = ({ id, star = 0, at, note, mark, state, text, act, verb }: { id: string; star?: number; at: string; note?: ReactNode; mark?: boolean; state?: 'Bought' | 'Taken' | 'Gone'; text?: boolean; act: () => void; verb: string }) => {
  const { image, name, rarity } = reward(id)
  const full = star ? `${name}, ${stars(star)}` : name
  return <button type="button" className="offer" data-rarity={rarity} data-mark={mark || undefined} data-state={state} aria-disabled={!!state || undefined} onClick={() => state || act()} aria-label={state ? `${full}, ${state.toLowerCase()}` : `${verb} ${full}`} {...fx(at, `${full}: ${about(id, star)}`)}><img src={image} alt="" />{star > 0 && <img className="badge" src={`/sprites/ui/star_tier_${star}.webp`} alt="" />}<b>{name}</b><small>{state ?? note}</small>{text && <span>{about(id, star)}</span>}</button>
}
/** Running totals under the buttons. They keep their place, so nothing jumps. */
const Totals = ({ list }: { list: { name: string; value: ReactNode; at: string; say: string }[] }) => <dl className="totals" aria-live="polite">{list.map(({ name, value, at, say }) => <div key={name} {...fx(at, say)}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
/** What was taken so far, one picture for each kind. */
const Taken = ({ ids, empty }: { ids: string[]; empty: string }) => {
  const list = [...new Set(ids)].map(id => ({ ...reward(id), times: ids.filter(each => each === id).length }))
  return list.length ? <ul className="taken">{list.map(({ id, name, image, path, rarity, times }) => <li key={id} data-rarity={rarity}>{path ? <a href={path}><img src={image} alt="" />{name}</a> : <span><img src={image} alt="" />{name}</span>}{times > 1 && <small>x{times}</small>}</li>)}</ul> : <p className="dim">{empty}</p>
}

/* Distributions */
const tries = 1000
/** Runs a search many times in short slices, so the page stays responsive. The last result stays until the new one is done. */
function useSearches(key: string, run: (rng: Rng) => number, seed: number) {
  const [state, set] = useState<{ key: string; sorted: number[] | null }>({ key: '', sorted: null })
  const now = key + seed
  useEffect(() => {
    const rng = Rng.seeded(seed)
    const found: number[] = []
    let timer = 0
    const slice = () => {
      const end = performance.now() + 14
      while (found.length < tries && performance.now() < end) found.push(run(rng))
      if (found.length < tries) timer = window.setTimeout(slice)
      else set({ key: now, sorted: found.sort((a, b) => a - b) })
    }
    timer = window.setTimeout(slice, 60)
    return () => clearTimeout(timer)
  }, [now])
  return { sorted: state.sorted, old: state.key !== now }
}
/** How many of the searches ended after so many steps. The last bar holds the rest. */
function Spread({ name, sorted, old, step }: { name: string; sorted: number[] | null; old: boolean; step: string }) {
  if (!sorted) return <div className="columns" />
  const finite = sorted.filter(Number.isFinite)
  if (!finite.length) return <p data-old={old || undefined}>None of the {number(tries)} simulated searches found it.</p>
  const [first, high, middle] = [finite[0], quantile(finite, .95), quantile(sorted, .5)]
  const size = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find(each => (high - first) / each < 16) ?? 2000
  // Nothing takes 0 steps, so the bars start at 1, 21, 41 and so on.
  const from = Math.floor((first - 1) / size) * size + 1
  const bins = Math.floor((high - from) / size) + 1
  const list = Array.from({ length: bins + 1 }, (_, n) => {
    const [low, end] = [from + n * size, n === bins ? Infinity : from + (n + 1) * size]
    const hits = sorted.filter(value => value >= low && value < end || n === bins && value === Infinity).length
    const range = n === bins ? `${number(low)} or more` : size === 1 ? number(low) : `${number(low)} to ${number(end - 1)}`
    const half = middle >= low && middle < end || n === bins && middle === Infinity
    return { id: n, value: hits, name: n === bins ? number(low) + '+' : size === 1 ? number(low) : `${low}-${end - 1}`, text: hits ? number(hits / tries * 100, 1) + '%' : '', on: half, fx: `${number(hits)} of ${number(tries)} simulated searches took ${range === '1' ? `1 ${step}` : `${range} ${step}s`}.${!half ? '' : middle === Infinity ? ' More than half of all searches never found it.' : ' Half of all searches are done by here.'}` }
  }).filter((bin, n) => n < bins || bin.value)
  return <div className="spread" data-old={old || undefined}><Columns name={name} unit={step} list={list} /></div>
}
const halfText = (sorted: number[] | null, step: string) => { const half = sorted && quantile(sorted, .5); return !half ? '' : Number.isFinite(half) ? ` Half of them took ${count(half, step)} or fewer.` : ' More than half of them found nothing.' }

/* Shop */
type Visit = { rng: Rng; offers: Goods[]; lucky: Lucky | null; bought: number[]; day: number; shops: number; rerolls: number; paid: number; credits: Credits; spent: number; items: number; bag: string[]; seen: number[]; luckies: number }
type ShopSetup = { level: number; size: number; price: number; off: string[]; luck: number; credits: Credits; perDay: number; seed: number; want: string; copies: number }
const rowOf = (id: string) => shopRarities.indexOf(item(id).rarity)
const rulesOf = ({ level, size, price, luck, off }: ShopSetup): Setup => ({ level, size, start: price, luck, pool: shopPool(off) })
/** Only normal shops count here, since Lucky Shops do not follow the odds of the level. */
const tally = (seen: number[], offers: Goods[]) => seen.map((before, n) => before + offers.filter(({ id }) => rowOf(id) === n).length)
const enter = (setup: ShopSetup): Visit => {
  const rng = Rng.seeded(setup.seed)
  const { offers } = firstShop(rulesOf(setup), rng)
  return { rng, offers, lucky: null, bought: [], day: 1, shops: 1, rerolls: 0, paid: 0, credits: setup.credits, spent: 0, items: 0, bag: [], seen: tally([0, 0, 0, 0], offers), luckies: 0 }
}
const next = (rules: Setup, visit: Visit): Visit => {
  const rng = visit.rng.copy()
  const { cost, paid, credits } = pay(visit.paid, rules.start, visit.credits)
  const { offers, lucky } = reroll(rules, rng, visit.credits.sure > 0, visit.bag.filter(id => item(id).id === id))
  return { ...visit, rng, offers, lucky, bought: [], shops: visit.shops + 1, rerolls: visit.rerolls + 1, paid, credits, spent: visit.spent + cost, luckies: visit.luckies + (lucky ? 1 : 0), seen: lucky ? visit.seen : tally(visit.seen, offers) }
}
/** A new day brings a free shop and the first reroll price. */
const sleep = (rules: Setup, visit: Visit): Visit => {
  const rng = visit.rng.copy()
  const { offers } = firstShop(rules, rng)
  return { ...visit, rng, offers, lucky: null, bought: [], day: visit.day + 1, shops: visit.shops + 1, paid: 0, seen: tally(visit.seen, offers) }
}
const choosable = packs.filter(pack => pack.display_name !== 'Neutral').map(pack => pack.display_name)
const wantable = shopPool([]).flat().sort((a, b) => a.display_name.localeCompare(b.display_name)).map(each => ({ value: each.id, name: each.display_name, image: each.image, note: each.rarity, rarity: each.rarity }))
const goals = [{ value: 1, name: '1', title: '1 copy' }, { value: 3, name: '3', title: '3 copies' }, { value: 6, name: '6', title: '6 copies' }]
const goalStar: Record<number, number> = { 1: 0, 3: 1, 6: 2 }
const parts = [.25, .5, .75, .9]
const credit = [['free', 'Free', 'They are used first and do not raise the price.'], ['cheap', 'Half price', 'Each one makes a reroll cost half, rounded down.'], ['sure', 'Lucky', 'Each one gives a Lucky Shop for sure.']] as const
const PriceTag = ({ price }: { price?: number }) => price === undefined ? <>No price known</> : price === 0 ? <>Free</> : <Gold value={price} />

export function Shop() {
  const [setup, putSetup] = useKept<ShopSetup>('shop', () => ({ level: 4, size: shopSize, price: 3, off: [], luck: 0, credits: { free: 0, cheap: 0, sure: 0 }, perDay: cheapRerolls, seed: newSeed(), want: 'fire_orb', copies: 3 }))
  const [visit, putVisit] = useKept<Visit>('visit', () => enter(setup))
  /** Everything that changes the odds or the price starts the visit again. */
  const change = (part: Partial<ShopSetup>) => { const now = { ...setup, ...part }; putSetup(now); putVisit(enter(now)) }
  const rules = useMemo(() => rulesOf(setup), [setup])
  const { pool } = rules
  const wanted = item(setup.want)
  const row = rowOf(setup.want)
  const inPool = pool[row].includes(wanted)
  const roll = inPool ? shopOdds[setup.level - 1][row] / 100 / pool[row].length : 0
  const cost = wanted.star_stats[0].cost ?? 0
  const total = visit.seen.reduce((sum, each) => sum + each, 0)
  const price = pay(visit.paid, setup.price, visit.credits).cost
  // Lucky Shops ignore packs and levels, so with Luck every item can show up.
  const possible = roll > 0 || setup.luck > 0 || setup.credits.sure > 0
  const { want, copies, credits, perDay, seed } = setup
  const { sorted, old } = useSearches(JSON.stringify({ ...setup, seed: 0 }), rng => possible ? search(rules, credits, want, copies, perDay, rng) : Infinity, seed)
  const buy = (n: number) => putVisit({ ...visit, bought: [...visit.bought, n], items: visit.items + (visit.offers[n].price ?? 0), bag: [...visit.bag, visit.offers[n].id] })
  const again = () => putVisit(next(rules, visit))
  // The game uses the same key.
  useEffect(() => {
    const press = (event: KeyboardEvent) => { if (event.key.toLowerCase() === 'r' && !event.ctrlKey && !event.metaKey && !event.altKey && !(event.target as Element).closest?.('input,dialog,.pick-panel')) again() }
    addEventListener('keydown', press)
    return () => removeEventListener('keydown', press)
  })
  const seek = () => { let now = visit; do now = next(rules, now); while (!now.offers.some(({ id }) => id === want) && now.shops < visit.shops + 500); putVisit(now) }
  const rarityCols: Col<number>[] = [
    { key: 'rarity', head: 'Rarity', cell: n => <span className="rare" data-rarity={shopRarities[n]}>{shopRarities[n]}</span> },
    { key: 'pool', head: 'Items in the pool', value: n => pool[n].length, cell: n => pool[n].length, fx: n => `${pool[n].length} different ${shopRarities[n]} items can show up with these packs.` },
    { key: 'odds', head: 'Odds', value: n => shopOdds[setup.level - 1][n], cell: n => shopOdds[setup.level - 1][n] + '%', fx: n => `${shopOdds[setup.level - 1][n]}% of the items in a level ${setup.level} shop are ${shopRarities[n]}. Read from the game.` },
    { key: 'seen', head: 'Simulated', value: n => visit.seen[n], cell: n => number(visit.seen[n]), fx: n => `${number(visit.seen[n])} of the ${number(total)} items in your simulated shops are ${shopRarities[n]}. Lucky Shops do not count.` },
    { key: 'share', head: 'Share', value: n => visit.seen[n] / total, bar: true, cell: n => number(visit.seen[n] / total * 100, 1) + '%', fx: n => `= D${n + 1} / SUM(D1:D4) = ${number(visit.seen[n])} / ${number(total)}` },
  ]
  type Part = { part: number; shops: number; formula?: number; days?: number; rerolls?: number; gold?: number }
  const partRows: Part[] = sorted ? parts.map(part => { const shops = quantile(sorted, part); return { part, shops, formula: shopsFor(part, roll, setup.size, copies), ...(Number.isFinite(shops) ? plan(shops, perDay, setup.price, credits) : {}) } }) : []
  const partCols: Col<Part>[] = [
    { key: 'part', head: 'Searches', value: each => each.part, cell: each => each.part * 100 + '%', fx: each => `${number(each.part * tries)} of ${number(tries)} simulated searches ended by this row.` },
    { key: 'shops', head: 'Shops', value: each => each.shops, cell: each => Number.isFinite(each.shops) ? number(each.shops) : 'Over 2,000', fx: each => Number.isFinite(each.shops) ? `Simulated. ${each.part * 100}% of the searches found ${copies === 1 ? '1 copy' : `${copies} copies`} within ${count(each.shops, 'shop')}.` : 'Each search stops after 2,000 shops.' },
    { key: 'formula', head: 'Without Luck', value: each => each.formula, cell: each => each.formula === undefined ? '' : number(each.formula), fx: each => `Shops by formula, for normal shops only. Chance after ${count(each.formula!, 'shop')}: ${chance(copiesChance(roll, each.formula! * setup.size, copies))}. Estimated.` },
    { key: 'days', head: 'Days', value: each => each.days, cell: each => each.days === undefined ? '' : number(each.days), fx: each => `= ROUNDUP(B${partRows.indexOf(each) + 1} / (${perDay} + 1)). Each day has 1 free shop and up to ${count(perDay, 'reroll')}.` },
    { key: 'rerolls', head: 'Rerolls', value: each => each.rerolls, cell: each => each.rerolls === undefined ? '' : number(each.rerolls), fx: each => `= B${partRows.indexOf(each) + 1} - D${partRows.indexOf(each) + 1}. The first shop of a day needs no reroll.` },
    { key: 'gold', head: 'Reroll gold', value: each => each.gold, bar: true, cell: each => each.gold === undefined ? '' : <Gold value={each.gold} />, fx: () => perDay > cheapRerolls ? `The first ${cheapRerolls} paid rerolls of a day cost ${setup.price} gold each. Every one after that costs 2 more than the last.` : `Each paid reroll costs ${setup.price} gold. The price only rises after ${cheapRerolls} paid rerolls in one day.` },
  ]
  return <><Head title="Shop" text={<>Simulated shops with the odds of your level. Press <kbd>R</kbd> to reroll, like in the game.</>} />
    <div className="rolls sim"><section className="inputs"><Inputs>
      <Input name="Shop level"><Choice label="Shop level" value={setup.level} options={shopOdds.map((_, n) => ({ value: n + 1, name: n + 1, title: `Shop level ${n + 1}` }))} onChange={level => change({ level })} /></Input>
      <Input name="Stock perk"><Choice label="Stock perk" value={setup.size} options={[{ value: shopSize, name: 'No' }, { value: shopSize + 1, name: 'Yes, 8 items' }]} onChange={size => change({ size })} /></Input>
      <Input name="Reroll"><Choice label="First reroll price" value={setup.price} options={[{ value: 3, name: '3 gold' }, { value: 2, name: '2 with License', title: '2 gold with Discount License' }]} onChange={price => change({ price })} /></Input>
      <Input name="Rerolls left"><div className="stack">{credit.map(([key, name]) => <Stepper key={key} label={name} value={credits[key]} max={99} onChange={value => change({ credits: { ...credits, [key]: value } })} />)}</div></Input>
      <Input name="Luck"><Stepper label="Lucky Shop" unit="%" value={setup.luck} max={25} onChange={luck => change({ luck })} /><small>1% from day 3, 3% from day 8, 5% from day 11, 8% from day 16</small></Input>
      <Input name="Packs"><div className="packs">{choosable.map(pack => { const on = !setup.off.includes(pack); return <button type="button" key={pack} aria-pressed={on} onClick={() => change({ off: on ? [...setup.off, pack] : setup.off.filter(each => each !== pack) })}><Tag pack={pack} /></button> })}</div></Input>
      <Input name="Seed"><SeedBox value={seed} onChange={seed => change({ seed })} /></Input></Inputs></section>
      <section><h2 className="title">Day {number(visit.day)}<small>Shop {number(visit.shops)}</small>{visit.lucky && <b className="lucky">Lucky Shop: {visit.lucky.text}</b>}<button type="button" className="quiet" onClick={() => putVisit(enter(setup))}>Start over</button></h2>
        <div className="offers" style={{ '--count': setup.size } as React.CSSProperties}>{visit.offers.map(({ id, star, price }, n) => <Offer key={n} verb="Buy" id={id} star={star} at={`Shop!${String.fromCharCode(65 + n)}${visit.shops}`} note={<PriceTag price={price} />} mark={id === want} state={visit.bought.includes(n) ? 'Bought' : undefined} act={() => buy(n)} />)}</div>
        {visit.lucky && !visit.lucky.known && <p className="dim">We do not know what this Lucky Shop offers or costs. These are normal offers in its place.</p>}
        <div className="act"><button type="button" className="run" onClick={again}>Reroll{price ? <><span>{price}</span><GoldIcon /></> : <span>for free</span>}</button><button type="button" className="run" disabled={!possible} onClick={seek}>Reroll until {wanted.display_name}</button><button type="button" className="run" onClick={() => putVisit(sleep(rules, visit))}>Next day</button></div>
        <Totals list={[
          { name: 'Rerolls', value: number(visit.rerolls), at: 'Shop!Rerolls', say: `${count(visit.rerolls, 'reroll')}, ${number(visit.paid)} of them paid today. The next one costs ${price} gold.` },
          { name: 'Lucky Shops', value: number(visit.luckies), at: 'Shop!Lucky', say: `${number(visit.luckies)} of ${count(visit.rerolls, 'simulated reroll')} gave a Lucky Shop. Your Luck is ${setup.luck}%.` },
          { name: 'Spent on rerolls', value: <Gold value={visit.spent} />, at: 'Shop!Reroll gold', say: `The first ${cheapRerolls} paid rerolls of a day cost ${setup.price} gold each. Every one after that costs 2 more than the last.` },
          { name: 'Spent on items', value: <Gold value={visit.items} />, at: 'Shop!Item gold', say: `Total price of what you bought: ${count(visit.bag.length, 'item')}.` },
          ...credit.filter(([key]) => credits[key] > 0).map(([key, name]) => ({ name: name + ' left', value: number(visit.credits[key]), at: `Shop!${name}`, say: `${number(visit.credits[key])} of ${number(credits[key])} left. ${credit.find(each => each[0] === key)![2]}` })),
        ]} />
        <h2 className="title">Bought</h2><Taken ids={visit.bag} empty="Click an item to buy it." />
        <h2 className="title">Shops to find {wanted.display_name}<small>{number(tries)} simulated searches.{possible && halfText(sorted, 'shop')}</small></h2>
        <div className="search-for"><Picker label="Item" value={want} options={wantable} onChange={want => want && putSetup({ ...setup, want })} /><Choice label="Copies" value={copies} options={goals} onChange={copies => putSetup({ ...setup, copies })} /><small>{copies === 1 ? 'copy, for 0 stars' : `copies, for ${stars(goalStar[copies])}`}</small><Stepper label="Rerolls a day" value={perDay} max={200} onChange={perDay => putSetup({ ...setup, perDay })} />{perDay > cheapRerolls && <small>The price rises after {cheapRerolls} paid rerolls.</small>}</div>
        {possible ? <Spread name="Searches" sorted={sorted} old={old} step="shop" /> : <p>{inPool ? `${wanted.rarity} items do not show up at shop level ${setup.level}.` : `${wanted.display_name} belongs to a pack you switched off.`}</p>}</section></div>
    <div className="two"><section><h2 className="title">Days and gold for {wanted.display_name}<small>plus <Gold value={copies * cost} /> for the {copies === 1 ? 'copy' : 'copies'}</small></h2>{possible ? sorted ? <div data-old={old || undefined}><Cells name="Gold" cols={partCols} rows={partRows} id={each => String(each.part)} /></div> : <p className="dim">Simulating.</p> : <p>Not possible with these settings.</p>}</section>
      <section><h2 className="title">Odds and what you saw</h2><Cells name="Rarities" cols={rarityCols} rows={shopRarities.map((_, n) => n)} id={String} /></section></div>
    <small className="notes">The search keeps your shop level and Luck the same on every day. {luckyShops.length - 1} kinds of Lucky Shops are assumed to be equally likely. A seed repeats a result here, but cannot predict your game. <a href="/about/#rules">What is known and what we assume</a></small></>
}

/* Chests and presents */
type Opened = { rng: Rng; count: number; offers: string[]; taken: string | null; bag: string[]; tally: Record<string, number> }
function LootSim({ kind, list, text }: { kind: 'Chest' | 'Present'; list: Loot[]; text: string }) {
  const [id, choose] = useKept(kind, () => list[kind === 'Chest' ? 2 : 0].id)
  const [perk, putPerk] = useKept('treasure', () => false)
  const [seed, putSeed] = useKept(kind + ' seed', newSeed)
  const [all, put] = useKept<Record<string, Opened>>(kind + ' opened', () => ({}))
  const [wishes, wish] = useKept<Record<string, string>>(kind + ' wish', () => ({}))
  const loot = list.find(each => each.id === id)!
  // The perk speaks of items. Essence Chests hold potions.
  const canGrow = kind === 'Chest' && id !== 'essence'
  const size = loot.offers + (canGrow && perk ? 1 : 0)
  const closed = (): Opened => ({ rng: Rng.seeded(seed), count: 0, offers: [], taken: null, bag: [], tally: {} })
  const own = all[id + size] ?? closed()
  const save = (now: Opened) => put({ ...all, [id + size]: now })
  const unpack = (times: number) => {
    const [tally, rng] = [{ ...own.tally }, own.rng.copy()]
    let offers: string[] = []
    for (let n = 0; n < times; n++) { offers = open(loot, size, rng); for (const each of offers) tally[each] = (tally[each] ?? 0) + 1 }
    save({ ...own, rng, count: own.count + times, offers, taken: null, tally })
  }
  const rows = useMemo(() => [...lootChances(loot, size)].map(([id, each]) => ({ ...reward(id), each })).sort((a, b) => b.each - a.each || a.name.localeCompare(b.name)), [loot, size])
  const wished = rows.find(row => row.id === wishes[id]) ?? rows[0]
  const { sorted, old } = useSearches([kind, id, size, wished.id].join(), rng => openingsUntil(loot, size, wished.id, rng), seed)
  const cols: Col<typeof rows[number]>[] = [
    { key: 'name', head: 'Reward', cell: row => row.path ? <a className="name" href={row.path}><img src={row.image} alt="" loading="lazy" /><span>{row.name}</span></a> : <span className="name"><img src={row.image} alt="" loading="lazy" /><span>{row.name}</span></span> },
    { key: 'each', head: 'Estimated chance', value: row => row.each, cell: row => number(row.each * 100, 1) + '%', fx: row => loot.pools.length > 1 ? `Chance that one ${loot.name} offers ${row.name}, over all pools it can have. Assumes equal odds within a pool.` : row.each < size / loot.pools[0].list.length ? `= offers / pool / 2 = ${size} / ${loot.pools[0].list.length} / 2. Shares its place in the pool with another reward.` : `= offers / pool = ${size} / ${loot.pools[0].list.length}. Assumes equal odds for every reward.` },
    { key: 'count', head: 'Times offered', value: row => own.tally[row.id] ?? 0, cell: row => number(own.tally[row.id] ?? 0), fx: row => `${row.name} was in ${number(own.tally[row.id] ?? 0)} of ${count(own.count, 'simulated opening')}.` },
    { key: 'share', head: 'Simulated', value: row => own.count ? (own.tally[row.id] ?? 0) / own.count : undefined, bar: true, cell: row => own.count ? number((own.tally[row.id] ?? 0) / own.count * 100, 1) + '%' : '', fx: row => `= C${rows.indexOf(row) + 1} / opened = ${number(own.tally[row.id] ?? 0)} / ${number(own.count)}` },
  ]
  return <><Head title={kind} text={text} />
    <div className="rolls sim"><section className="inputs"><Inputs>
      <Input name={kind}><div className="kinds" role="group" aria-label={kind}>{list.map(each => <button type="button" key={each.id} aria-pressed={each.id === id} onClick={() => choose(each.id)}><img src={each.image} alt="" /><span>{each.name}</span>{each.price !== undefined && <Gold value={each.price} />}</button>)}</div></Input>
      {kind === 'Chest' && <Input name="Treasure perk"><Choice label="Treasure perk" value={canGrow && perk ? 1 : 0} options={[{ value: 0, name: 'No' }, { value: 1, name: 'Yes, 4 items' }]} onChange={value => canGrow && putPerk(!!value)} /></Input>}
      <Input name="Seed"><SeedBox value={seed} onChange={value => { putSeed(value); put({}) }} /></Input></Inputs></section>
      <section><h2 className="title">{loot.name}<small>{loot.note} {size} offers, you keep one.</small>{own.count > 0 && <button type="button" className="quiet" onClick={() => save(closed())}>Start over</button>}</h2>
        <div className="offers loot" style={{ '--count': size } as React.CSSProperties}>{own.offers.length ? own.offers.map((id, n) => <Offer key={n} verb="Take" id={id} text at={`${kind}!${String.fromCharCode(65 + n)}${own.count}`} note={reward(id).rarity ?? reward(id).kind} mark={id === wished.id} state={own.taken === null ? undefined : own.taken === id ? 'Taken' : 'Gone'} act={() => save({ ...own, taken: id, bag: [...own.bag, id] })} />) : Array.from({ length: size }, (_, n) => <div key={n} className="offer" data-empty aria-hidden><img src={loot.image} alt="" /></div>)}</div>
        <div className="act"><button type="button" className="run" onClick={() => unpack(1)}>Open{loot.price !== undefined && <><span>{loot.price}</span><GoldIcon /></>}</button><button type="button" className="run" onClick={() => unpack(100)}>Open 100</button></div>
        <Totals list={[{ name: 'Opened', value: number(own.count), at: `${kind}!Opened`, say: `${count(own.count, 'simulated opening')} of the ${loot.name}.` },
          ...(loot.price === undefined ? [] : [{ name: 'Gold spent', value: <Gold value={own.count * loot.price} />, at: `${kind}!Gold`, say: `= opened * price = ${number(own.count)} * ${loot.price}` }]),
          { name: wished.name + ' offered', value: number(own.tally[wished.id] ?? 0), at: `${kind}!Offered`, say: `${wished.name} was in ${number(own.tally[wished.id] ?? 0)} of ${count(own.count, 'simulated opening')}. Expected: ${number(own.count * wished.each, 1)}.` }]} />
        <h2 className="title">Taken</h2><Taken ids={own.bag} empty="Click an offer to take it." />
        <h2 className="title">Openings to find {wished.name}<small>{number(tries)} simulated searches.{halfText(sorted, 'opening')}{loot.price && sorted && Number.isFinite(quantile(sorted, .5)) ? ` That is up to ${number(quantile(sorted, .5) * loot.price)} gold.` : ''}</small></h2>
        <div className="search-for"><Picker label="Reward" value={wished.id} options={[...rows].sort((a, b) => a.name.localeCompare(b.name)).map(row => ({ value: row.id, name: row.name, image: row.image, note: row.rarity, rarity: row.rarity }))} onChange={value => value && wish({ ...wishes, [id]: value })} /><small>Estimated chance: {chance(wished.each)} per opening</small></div>
        <Spread name="Openings" sorted={sorted} old={old} step="opening" /></section></div>
    <h2 className="title">What can be inside<small>{rows.length} rewards</small></h2><Cells key={id} name={kind} cols={cols} rows={rows} id={row => row.id} rare={row => row.rarity} mark={row => row.id === wished.id} />
    <small className="notes">The rewards come from the game. We do not know how likely each one is, so we assume equal odds.{loot.id === 'leftover_package' ? ' This package picks a rarity first. We assume that all four are equally likely.' : loot.pools.length > 1 ? ' Some rewards are only in the pool part of the time.' : ''} <a href="/about/#rules">What is known and what we assume</a></small></>
}
export const Chest = () => <LootSim kind="Chest" list={chestLoot} text="Open chests and see how often each reward shows up." />
export const Present = () => <LootSim kind="Present" list={presentLoot} text="Unwrap presents and see what your gold gets you." />

/* Health */
type Pick = { option: number; level: number }
type HealthSetup = { start: number; picks: Record<string, Pick>; extra: { hp: number; level: number } }
const levels = 15
export function Health() {
  const [setup, put] = useKept<HealthSetup>('health', () => ({ start: 500, picks: Object.fromEntries(bonuses.map(({ id, level }) => [id, { option: id === 'priest' ? 0 : id === 'cleric' ? 1 : -1, level }])), extra: { hp: 0, level: 5 } }))
  const pick = (id: string, part: Partial<Pick>) => put({ ...setup, picks: { ...setup.picks, [id]: { ...setup.picks[id], ...part } } })
  const own: Bonus[] = [...bonuses.flatMap(({ id, options }) => { const { option, level } = setup.picks[id]; return option < 0 ? [] : [{ id, name: options[option].name, level, add: options[option].add }] }),
    ...(setup.extra.hp ? [{ id: 'extra', name: 'Potions and items', level: setup.extra.level, add: () => setup.extra.hp }] : [])]
  const rows = health(setup.start, own, levels)
  const plain = health(setup.start, [], levels)
  type Row = typeof rows[number]
  const cols: Col<Row>[] = [
    { key: 'level', head: 'Level', type: 'day', cell: row => <b>{row.level}</b> },
    { key: 'xp', head: 'Total XP', value: row => row.xp, cell: row => number(row.xp), fx: row => `= 2 * (${row.level} - 1) ^ 2 + 50 * (${row.level} - 1) = ${number(row.xp)}. ${row.level < levels ? `The next level takes ${4 * row.level + 48} XP.` : ''}` },
    { key: 'income', head: 'Income', value: row => row.income, cell: row => <Gold value={row.income} />, fx: row => `= 5 * ${row.level} + 40. Gold per day without perks and encounters.` },
    { key: 'gain', head: 'Level-up', value: row => row.gain || undefined, cell: row => row.gain ? '+' + number(row.gain) : '', fx: row => '= ' + row.text },
    { key: 'bonus', head: 'Rewards', value: row => row.bonus || undefined, cell: row => row.bonus ? '+' + number(row.bonus) : '', fx: row => `${row.from.map(({ name }) => name).join(', ')} at level ${row.level}.` },
    { key: 'hp', head: 'Max HP', value: row => row.hp, bar: true, cell: row => <b>{number(row.hp)}</b>, fx: row => row.level === 1 ? `Max HP at the start of a run${row.bonus ? ', plus rewards' : ''}.` : `= F${row.level - 1} + D${row.level}${row.bonus ? ` + E${row.level}` : ''} = ${number(row.hp)}` },
    { key: 'more', head: 'From rewards', value: row => row.hp - plain[row.level - 1].hp || undefined, cell: row => { const more = row.hp - plain[row.level - 1].hp; return more ? (more > 0 ? '+' : '') + number(more) : '' }, fx: row => `= F${row.level} - ${number(plain[row.level - 1].hp)}. How much more max HP you have than without rewards.` },
  ]
  const { recorded, missed, possible, below } = healthCheck
  return <><Head title="Health" text="Max HP at every level, and what a reward is worth when you take it early or late." />
    <div className="rolls sim tall"><section className="inputs"><Inputs>
      <Input name="Start"><Choice label="HP at the start" value={setup.start} options={[{ value: 500, name: '500 HP' }, { value: 400, name: '400 with Gambit' }]} onChange={start => put({ ...setup, start })} /></Input>
      {bonuses.map(({ id, name, day, options }) => { const { option, level } = setup.picks[id]; return <Input key={id} name={`${name}, day ${day}`}><Picker label={name} value={option < 0 ? null : String(option)} none="Nothing" options={options.map((each, n) => ({ value: String(n), name: each.name, note: each.note }))} onChange={value => pick(id, { option: value === null ? -1 : +value })} />{option >= 0 && <Stepper label="At level" value={level} min={1} max={levels} onChange={level => pick(id, { level })} />}</Input> })}
      <Input name="Other"><Stepper label="Max HP" icon="/sprites/ui/health.webp" value={setup.extra.hp} min={0} max={50000} step={50} onChange={hp => put({ ...setup, extra: { ...setup.extra, hp } })} />{setup.extra.hp > 0 && <Stepper label="At level" value={setup.extra.level} min={1} max={levels} onChange={level => put({ ...setup, extra: { ...setup.extra, level } })} />}</Input></Inputs></section>
      <section><h2 className="title">Max HP by level</h2><Columns name="HP" unit="Level" list={rows.map(row => ({ id: row.level, value: row.hp, name: `Level ${row.level}`, text: number(row.hp), on: row.bonus > 0, fx: `Level ${row.level}: ${number(row.hp)} max HP${row.bonus ? `, ${number(row.bonus)} of it from ${row.from.map(({ name }) => name).join(' and ')}` : ''}.` }))} /></section></div>
    <h2 className="title">Level by level</h2><Cells name="Health" cols={cols} rows={rows} id={row => String(row.level)} mark={row => row.bonus > 0} />
    <h2 className="title">Does it fit real fights?</h2><p className="fit" {...fx('Health!Fit', `= matches / recorded = ${recorded.length - missed.length} / ${recorded.length}. No match for ${missed.map(hp => number(hp)).join(', ')}.`)}><b>{recorded.length - missed.length} of {recorded.length}</b> different start HP values below {number(below)} in our recorded fights match this formula with at most one Priest reward. It only allows {possible} values in that range, so chance does not explain it. The rest may come from potions, items or other rewards. Above {number(below)} HP too many combinations fit to prove anything.</p>
    <small className="notes">Growth slows down from {number(healthSteps.limit)} HP. Max HP you gain from items during fights is left out. Income comes from an older game version.</small></>
}
