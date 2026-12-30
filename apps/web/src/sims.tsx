import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowRight, ChevronDown } from 'lucide-react'
import { call, SimulatorError, type Credits, type LuckyShop, type Offer as Goods, type Product, type SavedShop, type ShopSetup as Rules, type ShopStep } from '@oakhall/simulator'
import { ability, chance, find, item, label, luckByDay, maxLuck, number, pool as shopItems, shopOdds, shopRarities, shopSize, stars } from './core/data'
import { copiesChance, quantile, shopsFor, waits } from './core/run/chances'
import { bonuses, lastChange, levelUp, past, softCap, strength, type Bonus, type Stage } from '@oakhall/simulator/health'
import { daily, incomePerLevel, levelPlan, planTotals, start as runStart, xpNeeded, xpPack, type LevelDay } from '@oakhall/simulator/leveling'
import { chestLoot, choosable, everyPack, keyOf, presentLoot, reward, type Loot } from './core/run/loot'
import { newSeed } from './core/run/seed'
import { tries, useAsync, useCall, useSearches } from './core/run/use'
import { dismiss, toast } from './core/toast'
import { Choice, Picker, SeedBox, Stepper, Tag } from './core/ui'
import { Cells, Columns, fx, Gold, type Col } from './sheet'

/** State that stays while the reader looks at another page. */
const kept = new Map<string, unknown>()
function useKept<T>(key: string, first: () => T) {
  const [value, set] = useState<T>(() => { if (!kept.has(key)) kept.set(key, first()); return kept.get(key) as T })
  return [value, (next: T) => { kept.set(key, next); set(next) }] as const
}
const count = (value: number, name: string) => `${number(value)} ${name}${value === 1 ? '' : 's'}`
const Inputs = ({ children, id, closed }: { children: ReactNode; id?: string; /** Only small screens hide it. */ closed?: boolean }) => <dl id={id} data-closed={closed || undefined}>{children}</dl>
/** One setting. `say` explains it in the formula bar. */
const Input = ({ name, say, children }: { name: string; say?: string; children: ReactNode }) => <div {...(say && fx(name, say))}><dt>{name}</dt><dd>{children}</dd></div>
const GoldIcon = () => <img src="/sprites/ui/gold.webp" alt="gold" />
/** What an item, potion or candy does, in the words of the game. */
const about = (product: Product, star = 0) => { const own = product.kind === 'item' && find(product.id)?.item; return own ? ability(own, star) ?? 'No ability.' : reward(product).text }
const failed = (error: SimulatorError) => `The simulator stopped: ${error.message}`
/** One thing on offer. A click takes it, and the formula bar says what it does. */
const Offer = ({ product, star = 0, extra, at, note, mark, state, text, act, verb }: { product: Product; star?: number; /** What sets this offer apart from others of the same product. */ extra?: string; at: string; note?: ReactNode; mark?: boolean; state?: 'Bought' | 'Taken' | 'Gone'; text?: boolean; act: () => void; verb: string }) => {
  const { image, name, rarity } = reward(product)
  const full = [name, ...star ? [stars(star)] : [], ...extra ? [extra] : []].join(', ')
  return <button type="button" className="offer" data-rarity={rarity} data-mark={mark || undefined} data-state={state} aria-disabled={!!state || undefined} onClick={() => state || act()} aria-label={state ? `${full}, ${state.toLowerCase()}` : `${verb} ${full}`} {...fx(at, `${full}: ${about(product, star)}`)}><img src={image} alt="" />{star > 0 && <img className="badge" src={`/sprites/ui/star_tier_${star}.webp`} alt="" />}<b>{name}</b><small>{state ?? note}</small>{(text || extra) && <span>{text ? about(product, star) : extra}</span>}</button>
}
/** The shape of an offer while the shop opens. */
const Bone = () => <div className="offer bone" aria-hidden><i /><i /><i /></div>
/** Running totals under the buttons. They keep their place, so nothing jumps. */
export const Totals = ({ list }: { list: { name: string; icon?: string; value: ReactNode; at: string; say: string }[] }) => <dl className="totals" aria-live="polite">{list.map(({ name, icon, value, at, say }) => <div key={name} {...fx(at, say)}><dt>{icon && <img src={icon} alt="" />}{name}</dt><dd>{value}</dd></div>)}</dl>
/** What was taken so far, one picture for each kind. */
const Taken = ({ products }: { products: Product[] }) => {
  const list = [...new Map(products.map(product => [keyOf(product), product]))].map(([key, product]) => ({ ...reward(product), key, times: products.filter(each => keyOf(each) === key).length }))
  return <ul className="taken">{list.map(({ key, name, image, path, rarity, times }) => <li key={key} data-rarity={rarity}>{path ? <a href={path}><img src={image} alt="" />{name}</a> : <span><img src={image} alt="" />{name}</span>}{times > 1 && <small>x{times}</small>}</li>)}</ul>
}

/* Distributions */
/** `estimated` marks searches that come from a formula instead of a simulation. */
type Searches = { sorted: number[] | null; estimated?: boolean }
/** Eight squares that light up in turn. Screen readers get one message from the page instead of every step. */
const Working = ({ done }: { done: number }) => <div className="working" aria-hidden><span className="squares">{Array.from({ length: 8 }, (_, n) => <i key={n} />)}</span><span>{number(done)} of {number(tries)} searches</span></div>
/** How many of the searches ended after so many steps. The last bar holds the rest. */
/** `done` shows how far a new simulation is. */
function Spread({ name, sorted, estimated, old, done, step }: Searches & { name: string; old?: boolean; done?: number; step: string }) {
  const working = done !== undefined && <Working done={done} />
  if (!sorted) return <div className="spread">{working}<div className="columns" /></div>
  const finite = sorted.filter(Number.isFinite)
  if (!finite.length) return <div className="spread">{working}<p data-old={old || undefined}>None of the {number(tries)} simulated searches found it.</p></div>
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
    return { id: n, value: hits, name: n === bins ? number(low) + '+' : size === 1 ? number(low) : `${low}-${end - 1}`, text: hits ? number(hits / tries * 100, 1) + '%' : '', on: half, fx: `${estimated ? 'Estimated: ' : ''}${number(hits)} of ${number(tries)} ${estimated ? 'searches take' : 'simulated searches took'} ${range === '1' ? `1 ${step}` : `${range} ${step}s`}.${!half ? '' : middle === Infinity ? ' More than half of all searches never found it.' : ' Half of all searches are done by here.'}` }
  }).filter((bin, n) => n < bins || bin.value)
  return <div className="spread">{working}<div data-old={old || undefined}><Columns name={name} unit={step} list={list} /></div></div>
}
const halfText = (searches: Searches, step: string, price = 0) => {
  const { sorted } = searches
  if (!sorted) return `${number(tries)} simulated searches`
  const half = quantile(sorted, .5)
  if (searches.estimated) return `Estimated: half of all searches take ${count(half, step)}${price ? ` (${number(half * price)} gold)` : ''} or fewer`
  return Number.isFinite(half) ? `Half of ${number(tries)} simulated searches took ${count(half, step)}${price ? ` (${number(half * price)} gold)` : ''} or fewer` : `More than half of ${number(tries)} simulated searches found nothing`
}

/* Shop */
type Visit = { key: string; saved: SavedShop; /** Everything on offer when the shop opened. */ offers: Goods[]; price: number; lucky: LuckyShop | null; bought: number[]; shops: number; rerolls: number; spent: number; items: number; bag: Product[]; seen: number[]; luckies: number }
type Setup = { level: number; day: number; stock: boolean; license: boolean; off: string[]; luck: number; credits: Credits; perDay: number; seed: number; want: string; copies: number; /** One Lucky Shop sells owned items. */ own: string | null }
/** Paid rerolls a day at the first price. Each one after that costs 2 gold more than the last. */
const cheapRerolls = 15
const limit = 2000
const rowOf = (id: string) => shopRarities.indexOf(item(id).rarity)
const rulesOf = ({ level, day, stock, license, off, luck, credits, own }: Setup): Rules => ({
  level, day, luck, credits, packs: everyPack.filter(id => !off.includes(id)), modifiers: { eight_offers: stock, cheaper_rerolls: license }, owned: own ? [{ item: own }] : [],
})
/** Only normal shops count here, since Lucky Shops do not follow the odds of the level. */
const tally = (seen: number[], offers: Goods[]) => seen.map((before, n) => before + offers.filter(({ product }) => product.kind === 'item' && rowOf(product.id) === n).length)
/** A new shop: the first one of a day or a reroll. */
function opened(visit: Omit<Visit, 'offers' | 'price' | 'lucky' | 'bought' | 'saved'>, { event, prices, saved }: ShopStep): Visit {
  const offers = saved.state.shop.offers
  const [lucky, paid] = event.type === 'rerolled' ? [event.lucky_shop, event.paid] : [null, 0]
  return { ...visit, saved, offers, lucky, price: prices.reroll.price, bought: [], shops: visit.shops + 1, rerolls: visit.rerolls + (event.type === 'rerolled' ? 1 : 0), spent: visit.spent + paid, luckies: visit.luckies + (lucky ? 1 : 0), seen: lucky ? visit.seen : tally(visit.seen, offers) }
}
const enter = async (key: string, setup: Rules, seed: number) => opened({ key, shops: 0, rerolls: 0, spent: 0, items: 0, bag: [], seen: [0, 0, 0, 0], luckies: 0 }, await call('shop.start', { setup, random: { from: 'seed', seed } }))
const go = async (visit: Visit, type: 'reroll' | 'next_day') => opened(visit, await call('shop.apply', { saved: visit.saved, action: { type } }))
async function buy(visit: Visit, index: number): Promise<Visit> {
  const { product, price } = visit.offers.find(offer => offer.index === index)!
  const { saved, prices } = await call('shop.apply', { saved: visit.saved, action: { type: 'buy', index } })
  return { ...visit, saved, price: prices.reroll.price, bought: [...visit.bought, index], items: visit.items + price, bag: [...visit.bag, product] }
}
const wantable = shopItems.flat().sort((a, b) => a.display_name.localeCompare(b.display_name)).map(each => ({ value: each.id, name: each.display_name, image: each.image, note: each.rarity, rarity: each.rarity }))
const goals = [{ value: 1, name: '1', title: '1 copy' }, { value: 3, name: '3', title: '3 copies' }, { value: 6, name: '6', title: '6 copies' }]
const goalStar: Record<number, number> = { 1: 0, 3: 1, 6: 2 }
const parts = [.25, .5, .75, .9]
const credit = [['free', 'Free', 'They are used first and do not raise the price.'], ['half_price', 'Half price', 'Each one makes a reroll cost half, rounded down.'], ['lucky', 'Lucky', 'Each one gives a Lucky Shop for sure.']] as const
const PriceTag = ({ price }: { price: number }) => price === 0 ? <>Free</> : <Gold value={price} />
const extraOf = ({ copies, bonus, on_sale }: Goods) => [...copies > 1 ? [`${copies} copies`] : [], ...bonus ? [`+${bonus.amount} ${label(bonus.stat)}`] : [], ...on_sale ? ['On sale'] : []].join(', ')
/** One Lucky Shop sells what the player owns, so the simulator cannot go on without an item. */
const needsItem = (error?: SimulatorError | null) => error?.code === 'empty_pool'

export function Shop() {
  const [setup, putSetup] = useKept<Setup>('shop', () => ({ level: 4, day: 1, stock: false, license: false, off: [], luck: 0, credits: { free: 0, half_price: 0, lucky: 0 }, perDay: cheapRerolls, seed: newSeed(), want: 'fire_orb', copies: 3, own: null }))
  const [visit, putVisit] = useKept<Visit | null>('visit', () => null)
  const [problem, setProblem] = useState<SimulatorError | null>(null)
  const [more, expand] = useState(false)
  const change = (part: Partial<Setup>) => putSetup({ ...setup, ...part })
  const { want, copies, credits, perDay, seed, own } = setup
  const rules = rulesOf(setup)
  // Everything that changes the odds or the price starts the visit again. The owned item does not, so it can help out in the middle of one.
  const key = JSON.stringify([{ ...rules, owned: [] }, seed])
  const latest = useRef(key)
  latest.current = key
  const busy = useRef(false)
  /** Runs one step after another. A step that ends after the settings changed no longer counts. */
  const act = async (step: () => Promise<Visit>) => {
    if (busy.current) return
    busy.current = true
    try {
      const now = await step()
      if (latest.current === now.key) { putVisit(now); setProblem(null) }
    } catch (error) { setProblem(error as SimulatorError) } finally { busy.current = false }
  }
  const restart = () => enter(key, rules, seed).then(now => { if (latest.current === key) { putVisit(now); setProblem(null) } }, setProblem)
  useEffect(() => { if (visit?.key !== key) void restart() }, [key])
  const startOver = () => {
    if (visit && (visit.shops > 1 || visit.bag.length)) toast('Shop visit reset.', () => putVisit(visit))
    void restart()
  }
  // The old visit only fits the settings it was made with.
  useEffect(() => dismiss, [key, own])
  const again = () => { if (visit) void act(() => go(visit, 'reroll')) }
  // The game uses the same key.
  useEffect(() => {
    const press = (event: KeyboardEvent) => { if (event.key.toLowerCase() === 'r' && !event.ctrlKey && !event.metaKey && !event.altKey && !(event.target as Element).closest?.('input,dialog,.pick-panel')) again() }
    addEventListener('keydown', press)
    return () => removeEventListener('keydown', press)
  })
  const seek = () => visit && act(async () => {
    let now = visit
    try {
      do now = await go(now, 'reroll'); while (latest.current === key && !now.offers.some(({ product }) => product.kind === 'item' && product.id === want) && now.shops < visit.shops + 500)
    } catch (error) {
      // Keeps the shops up to the one that could not open.
      putVisit(now)
      throw error
    }
    return now
  })
  /** Goes on with the same visit. What was bought stays owned. */
  const possess = (next: string | null) => {
    change({ own: next })
    setProblem(null)
    if (!visit) return
    const { saved } = visit
    const owned = [...next ? [{ item: next }] : [], ...saved.state.setup.owned.slice(own ? 1 : 0)]
    putVisit({ ...visit, saved: { ...saved, state: { ...saved.state, setup: { ...saved.state.setup, owned } } } })
  }
  const chances = useCall('shop.chances', { setup: rules })
  const odds = chances.value?.offers ?? []
  const size = shopSize + (setup.stock ? 1 : 0)
  const wanted = item(want)
  const row = rowOf(want)
  const inPool = shopItems[row].includes(wanted) && wanted.packs.some(name => name === 'Neutral' || choosable.some(pack => pack.display_name === name && !setup.off.includes(pack.id)))
  const roll = odds.find(({ product }) => product.kind === 'item' && product.id === want)?.chance ?? 0
  const pool = shopRarities.map((_, n) => odds.filter(({ product }) => product.kind === 'item' && rowOf(product.id) === n))
  const cost = wanted.star_stats[0].cost ?? 0
  const seen = visit?.seen ?? [0, 0, 0, 0]
  const total = seen.reduce((sum, each) => sum + each, 0)
  // Lucky Shops ignore packs and levels, so with Luck every item can show up.
  const possible = !chances.value || roll > 0 || setup.luck > 0
  const { sorted, old, slow, done, error: searchError } = useSearches(possible ? { setup: { ...rules, credits: { free: 0, half_price: 0, lucky: 0 } }, product: { kind: 'item', id: want }, copies, rerolls_per_day: perDay, limit } : null, seed)
  const plans = useAsync(sorted && JSON.stringify([sorted.length, parts.map(part => quantile(sorted, part)), perDay, credits, setup.license]), () => Promise.all(parts.map(async part => {
    const shops = quantile(sorted!, part)
    return Number.isFinite(shops) ? call('shop.plan', { shops, rerolls_per_day: perDay, credits, cheaper_rerolls: setup.license }) : undefined
  })))
  const first = setup.license ? 2 : 3
  const left = visit?.saved.state.setup.credits ?? credits
  const price = visit?.price ?? first
  const askItem = <p role="alert">With Luck, a reroll can open a Lucky Shop that sells items you own. Pick one under <b>You own</b> to go on.</p>
  const rarityCols: Col<number>[] = [
    { key: 'rarity', head: 'Rarity', cell: n => <span className="rare" data-rarity={shopRarities[n]}>{shopRarities[n]}</span> },
    { key: 'pool', head: 'Items in the pool', value: n => chances.value && pool[n].length, cell: n => chances.value ? number(pool[n].length) : '', fx: n => `${pool[n].length} different ${shopRarities[n]} items can show up with these packs.` },
    { key: 'odds', head: 'Odds', value: n => shopOdds[setup.level - 1][n], cell: n => shopOdds[setup.level - 1][n] + '%', fx: n => `${shopOdds[setup.level - 1][n]}% of the items in a level ${setup.level} shop are ${shopRarities[n]}. Read from the game.` },
    { key: 'seen', head: 'Simulated', value: n => seen[n], cell: n => number(seen[n]), fx: n => `${number(seen[n])} of the ${number(total)} items in your simulated shops are ${shopRarities[n]}. Lucky Shops do not count.` },
    { key: 'share', head: 'Share', value: n => total ? seen[n] / total : undefined, bar: true, cell: n => total ? number(seen[n] / total * 100, 1) + '%' : '', fx: n => `= D${n + 1} / SUM(D1:D4) = ${number(seen[n])} / ${number(total)}` },
  ]
  type Part = { part: number; shops: number; formula?: number; days?: number; rerolls?: number; gold?: number }
  const partRows: Part[] = sorted ? parts.map((part, n) => ({ part, shops: quantile(sorted, part), formula: shopsFor(part, roll, size, copies), ...plans.value?.[n] })) : []
  const partCols: Col<Part>[] = [
    { key: 'part', head: 'Searches', value: each => each.part, cell: each => each.part * 100 + '%', fx: each => `${number(each.part * tries)} of ${number(tries)} simulated searches ended by this row.` },
    { key: 'shops', head: 'Shops', value: each => each.shops, cell: each => Number.isFinite(each.shops) ? number(each.shops) : `Over ${number(limit)}`, fx: each => Number.isFinite(each.shops) ? `Simulated. ${each.part * 100}% of the searches found ${copies === 1 ? '1 copy' : `${copies} copies`} within ${count(each.shops, 'shop')}.` : `Each search stops after ${number(limit)} shops.` },
    { key: 'formula', head: 'Without Luck', value: each => each.formula, cell: each => each.formula === undefined ? '' : number(each.formula), fx: each => `Shops by formula, for normal shops only. Chance after ${count(each.formula!, 'shop')}: ${chance(copiesChance(roll, each.formula! * size, copies))}. Estimated.` },
    { key: 'days', head: 'Days', value: each => each.days, cell: each => each.days === undefined ? '' : number(each.days), fx: each => `= ROUNDUP(B${partRows.indexOf(each) + 1} / (${perDay} + 1)). Each day has 1 free shop and up to ${count(perDay, 'reroll')}.` },
    { key: 'rerolls', head: 'Rerolls', value: each => each.rerolls, cell: each => each.rerolls === undefined ? '' : number(each.rerolls), fx: each => `= B${partRows.indexOf(each) + 1} - D${partRows.indexOf(each) + 1}. The first shop of a day needs no reroll.` },
    { key: 'gold', head: 'Reroll gold', value: each => each.gold, bar: true, cell: each => each.gold === undefined ? '' : <Gold value={each.gold} />, fx: () => perDay > cheapRerolls ? `The first ${cheapRerolls} paid rerolls of a day cost ${first} gold each. Every one after that costs 2 more than the last.` : `Each paid reroll costs ${first} gold. The price only rises after ${cheapRerolls} paid rerolls in one day.` },
  ]
  const shown = visit ?? { rerolls: 0, luckies: 0, spent: 0, items: 0 }
  const changed = [setup.day !== 1, Object.values(credits).some(Boolean), setup.luck > 0, own, setup.off.length].filter(Boolean).length
  const open = more || needsItem(problem) || needsItem(searchError)
  return <><div className="rolls sim"><section className="inputs"><h1 className="title">Shop</h1><Inputs>
      <Input name="Shop level"><Choice label="Shop level" value={setup.level} options={shopOdds.map((_, n) => ({ value: n + 1, name: n + 1, title: `Shop level ${n + 1}` }))} onChange={level => change({ level })} /></Input>
      <Input name="Stock perk"><Choice label="Stock perk" value={setup.stock ? 1 : 0} options={[{ value: 0, name: 'No' }, { value: 1, name: `Yes, ${shopSize + 1} items` }]} onChange={value => change({ stock: !!value })} /></Input>
      <Input name="Reroll"><Choice label="First reroll price" value={setup.license ? 1 : 0} options={[{ value: 0, name: '3 gold' }, { value: 1, name: '2 with License', title: '2 gold with Discount License' }]} onChange={value => change({ license: !!value })} /></Input></Inputs>
      <button type="button" className="more-settings" aria-expanded={open} aria-controls="more-settings" onClick={() => expand(!open)}><ChevronDown /><b>More settings</b><small>{changed ? `${changed} changed` : 'Day, Luck, packs and seed'}</small></button>
      <Inputs id="more-settings" closed={!open}>
      <Input name="First day" say="Some Lucky Shops only open before day 8, others only later."><Stepper label="Day" value={setup.day} min={1} max={99} onChange={day => change({ day })} /></Input>
      <Input name="Rerolls left" say="Free ones are used first. Half price rounds down. Lucky ones always give a Lucky Shop."><div className="stack">{credit.map(([key, name]) => <Stepper key={key} label={name} value={credits[key]} max={99} onChange={value => change({ credits: { ...credits, [key]: value } })} />)}</div></Input>
      <Input name="Luck" say={`Chance that a reroll gives a Lucky Shop. In the game: ${luckByDay.map(({ day, luck }) => `${luck}% from day ${day}`).join(', ')}.`}><Stepper label="Luck" unit="%" value={setup.luck} max={maxLuck} onChange={luck => change({ luck })} /></Input>
      <Input name="You own" say="One Lucky Shop sells items you own. Items you buy count as well. An owned item also makes its packs more likely."><Picker label="Item you own" none="Nothing" value={own} options={wantable} onChange={possess} /></Input>
      <Input name="Packs"><div className="packs">{choosable.map(pack => { const on = !setup.off.includes(pack.id); return <button type="button" key={pack.id} aria-pressed={on} onClick={() => change({ off: on ? [...setup.off, pack.id] : setup.off.filter(each => each !== pack.id) })}><Tag pack={pack.display_name} /></button> })}</div></Input>
      <Input name="Seed"><SeedBox value={seed} onChange={seed => change({ seed })} /></Input></Inputs></section>
      <section>{visit || !problem ? <><h2 className="title">Day {number(visit?.saved.state.setup.day ?? setup.day)}<small>{visit ? `Shop ${number(visit.shops)}` : 'Opening the first shop'}</small>{visit?.lucky && <b className="lucky">Lucky Shop: {visit.lucky.display_name}</b>}<button type="button" className="quiet" disabled={!visit} onClick={startOver}>Start over</button></h2>
        <div className="offers" style={{ '--count': size } as React.CSSProperties}>{!visit ? Array.from({ length: size }, (_, n) => <Bone key={n} />) : visit.offers.map(offer => <Offer key={offer.index} verb="Buy" product={offer.product} star={offer.star} extra={extraOf(offer)} at={`Shop!${String.fromCharCode(65 + offer.index)}${visit.shops}`} note={<PriceTag price={offer.price} />} mark={offer.product.kind === 'item' && offer.product.id === want} state={visit.bought.includes(offer.index) ? 'Bought' : undefined} act={() => act(() => buy(visit, offer.index))} />)}</div>
        {visit?.lucky && !visit.lucky.confirmed && <p className="dim">No recorded shop shows this Lucky Shop yet, so its offers are assumed.</p>}
        {problem && (needsItem(problem) ? askItem : <p role="alert">{failed(problem)}</p>)}
        <div className="act"><button type="button" className="run" aria-keyshortcuts="r" disabled={!visit} onClick={again}>Reroll{price ? <><span>{price}</span><GoldIcon /></> : <span>for free</span>}<kbd aria-hidden>R</kbd></button><button type="button" className="run" disabled={!visit || !possible} onClick={seek}>Reroll until {wanted.display_name}</button><button type="button" className="run" disabled={!visit} onClick={() => visit && act(() => go(visit, 'next_day'))}>Next day</button></div>
        <Totals list={[
          { name: 'Rerolls', value: number(shown.rerolls), at: 'Shop!Rerolls', say: `${count(shown.rerolls, 'reroll')}, ${number(visit?.saved.state.shop.paid_rerolls ?? 0)} paid today. The next one ${price ? `costs ${price} gold` : 'is free'}.` },
          { name: 'Lucky Shops', value: number(shown.luckies), at: 'Shop!Lucky', say: `${number(shown.luckies)} of ${count(shown.rerolls, 'simulated reroll')} gave a Lucky Shop. Your Luck is ${setup.luck}%.` },
          { name: 'Spent on rerolls', value: <Gold value={shown.spent} />, at: 'Shop!Reroll gold', say: `The first ${cheapRerolls} paid rerolls of a day cost ${first} gold each. Every one after that costs 2 more than the last.` },
          { name: 'Spent on items', value: <Gold value={shown.items} />, at: 'Shop!Item gold', say: `Total price of what you bought: ${count(visit?.bag.length ?? 0, 'item')}.` },
          ...credit.filter(([key]) => credits[key] > 0).map(([key, name]) => ({ name: name + ' left', value: number(left[key]), at: `Shop!${name}`, say: `${number(left[key])} of ${number(credits[key])} left. ${credit.find(each => each[0] === key)![2]}` })),
        ]} />
        {visit && visit.bag.length > 0 && <><h2 className="title">Bought</h2><Taken products={visit.bag} /></>}</> : <p role="alert">{failed(problem)}</p>}
        <h2 className="title">Shops to find {wanted.display_name}{possible && <small>{searchError ? 'Not simulated yet' : halfText({ sorted: slow ? null : sorted }, 'shop')}</small>}<span className="unseen" role="status">{slow ? 'Simulating.' : sorted && !old ? 'Simulation finished.' : ''}</span></h2>
        <div className="search-for"><Picker label="Item" value={want} options={wantable} onChange={want => want && change({ want })} /><Choice label="Copies" value={copies} options={goals} onChange={copies => change({ copies })} /><small>{copies === 1 ? 'copy, for 0 stars' : `copies, for ${stars(goalStar[copies])}`}</small><Stepper label="Rerolls a day" value={perDay} max={200} onChange={perDay => change({ perDay })} /></div>
        {searchError ? needsItem(searchError) ? problem ? null : askItem : <p role="alert">{failed(searchError)}</p> : possible ? <Spread name="Searches" sorted={sorted} old={old} done={slow ? done : undefined} step="shop" /> : <p>{inPool ? `${wanted.rarity} items do not show up at shop level ${setup.level}.` : `${wanted.display_name} belongs to a pack you switched off.`}</p>}</section></div>
    <div className="two"><section><h2 className="title">Days and gold for {wanted.display_name}<small>plus <Gold value={copies * cost} /> for the {copies === 1 ? 'copy' : 'copies'}</small></h2>{possible ? sorted ? <div className="wait">{slow && <Working done={done} />}<div data-old={old || undefined}><Cells name="Gold" cols={partCols} rows={partRows} id={each => String(each.part)} /></div></div> : searchError ? <p className="dim">Waiting for the search above.</p> : <div className="wait" data-empty>{slow && <Working done={done} />}</div> : <p>Not possible with these settings.</p>}</section>
      <section><h2 className="title">Odds and what you saw</h2><Cells name="Rarities" cols={rarityCols} rows={shopRarities.map((_, n) => n)} id={String} /></section></div></>
}

/* Chests and presents */
type Opened = { count: number; offers: Product[]; taken: number | null; bag: Product[]; tally: Record<string, number> }
const closed: Opened = { count: 0, offers: [], taken: null, bag: [], tally: {} }
function LootSim({ kind, list }: { kind: 'Chest' | 'Present'; list: Loot[] }) {
  const [id, choose] = useKept(kind, () => list[kind === 'Chest' ? 2 : 0].id)
  const [perk, putPerk] = useKept('treasure', () => false)
  const [seed, putSeed] = useKept(kind + ' seed', newSeed)
  const [all, put] = useKept<Record<string, Opened>>(kind + ' opened', () => ({}))
  const [wishes, wish] = useKept<Record<string, string>>(kind + ' wish', () => ({}))
  const [problem, setProblem] = useState<SimulatorError | null>(null)
  const loot = list.find(each => each.id === id)!
  const more = kind === 'Chest' && perk
  const size = loot.offers + (more ? 1 : 0)
  const request = { container: loot.container, setup: { packs: everyPack, treasure_perk: more } }
  const slot = [id, size, seed].join()
  const own = all[slot] ?? closed
  const latest = useRef(all)
  latest.current = all
  const save = (now: Opened) => { latest.current = { ...latest.current, [slot]: now }; put(latest.current) }
  const busy = useRef(false)
  /** Opening n is sample n of the seed, so one at a time gives the same as 100 at once. */
  const unpack = async (times: number) => {
    if (busy.current) return
    busy.current = true
    try {
      const [{ rewards }, { saved }] = await Promise.all([
        call('loot.batch', { ...request, block: { seed, offset: own.count, count: times } }),
        call('loot.open', { ...request, random: { from: 'seed', seed, index: own.count + times - 1 } }),
      ])
      const tally = { ...own.tally }
      for (const { product, openings } of rewards) if (openings) tally[keyOf(product)] = (tally[keyOf(product)] ?? 0) + openings
      save({ ...own, count: own.count + times, offers: saved.state.offers, taken: null, tally })
      setProblem(null)
    } catch (error) { setProblem(error as SimulatorError) } finally { busy.current = false }
  }
  useEffect(() => dismiss, [slot])
  const chances = useCall('loot.chances', request)
  const rows = chances.old ? [] : (chances.value?.rewards ?? []).map(({ product, chance }) => ({ ...reward(product), key: keyOf(product), each: chance })).sort((a, b) => b.each - a.each || a.name.localeCompare(b.name))
  const wished = rows.find(row => row.key === wishes[id]) ?? rows[0]
  // Openings do not depend on each other, so a formula replaces a simulation here.
  const searches = { sorted: wished ? waits(wished.each, tries) : null, estimated: true }
  const error = problem ?? chances.error
  const cols: Col<typeof rows[number]>[] = [
    { key: 'name', head: 'Reward', cell: row => row.path ? <a className="name" href={row.path}><img src={row.image} alt="" loading="lazy" /><span>{row.name}</span></a> : <span className="name"><img src={row.image} alt="" loading="lazy" /><span>{row.name}</span></span> },
    { key: 'each', head: 'Estimated chance', value: row => row.each, cell: row => number(row.each * 100, 1) + '%', fx: row => `Estimated chance that one ${loot.name} with ${size} rewards offers ${row.name}. Assumes equal odds within a pool.` },
    { key: 'share', head: 'Simulated', value: row => own.count ? (own.tally[row.key] ?? 0) / own.count : undefined, bar: true, cell: row => own.count ? number((own.tally[row.key] ?? 0) / own.count * 100, 1) + '%' : '', fx: row => own.count ? `= offered / opened = ${number(own.tally[row.key] ?? 0)} / ${number(own.count)}` : 'Open one to fill this column.' },
  ]
  return <><div className="rolls sim"><section className="inputs"><h1 className="title">{kind}</h1><Inputs>
      <Input name={kind}><div className="kinds" role="group" aria-label={kind}>{list.map(each => <button type="button" key={each.id} aria-pressed={each.id === id} onClick={() => choose(each.id)}><img src={each.image} alt="" /><span>{each.name}</span>{each.price !== undefined && <Gold value={each.price} />}</button>)}</div></Input>
      {kind === 'Chest' && <Input name="Treasure perk"><Choice label="Treasure perk" value={perk ? 1 : 0} options={[{ value: 0, name: 'No' }, { value: 1, name: 'Yes, 1 more' }]} onChange={value => putPerk(!!value)} /></Input>}
      <Input name="Seed"><SeedBox value={seed} onChange={putSeed} /></Input></Inputs></section>
      <section><h2 className="title">{loot.name}<small>{loot.note} Keep 1 of {size}.</small>{own.count > 0 && <button type="button" className="quiet" onClick={() => { toast(`${loot.name} counter reset to 0.`, () => save(own)); save(closed) }}>Start over</button>}</h2>
        <div className="offers loot" style={{ '--count': size } as React.CSSProperties}>{own.offers.length ? own.offers.map((product, n) => <Offer key={n} verb="Take" product={product} text at={`${kind}!${String.fromCharCode(65 + n)}${own.count}`} note={reward(product).rarity ?? reward(product).kind} mark={keyOf(product) === wished?.key} state={own.taken === null ? undefined : own.taken === n ? 'Taken' : 'Gone'} act={() => save({ ...own, taken: n, bag: [...own.bag, product] })} />) : Array.from({ length: size }, (_, n) => <div key={n} className="offer" data-empty aria-hidden><img src={loot.image} alt="" /></div>)}</div>
        {error && <p role="alert">{failed(error)}</p>}
        <div className="act"><button type="button" className="run" onClick={() => unpack(1)}>Open{loot.price !== undefined && <><span>{loot.price}</span><GoldIcon /></>}</button><button type="button" className="run" onClick={() => unpack(100)}>Open 100</button></div>
        <Totals list={[{ name: 'Opened', value: number(own.count), at: `${kind}!Opened`, say: `${count(own.count, 'simulated opening')} of the ${loot.name}.` },
          ...(loot.price === undefined ? [] : [{ name: 'Gold spent', value: <Gold value={own.count * loot.price} />, at: `${kind}!Gold`, say: `= opened * price = ${number(own.count)} * ${loot.price}` }]),
          ...(!wished ? [] : [{ name: wished.name + ' offered', value: number(own.tally[wished.key] ?? 0), at: `${kind}!Offered`, say: `${wished.name} was in ${number(own.tally[wished.key] ?? 0)} of ${count(own.count, 'simulated opening')}. Expected: ${number(own.count * wished.each, 1)}.` }])]} />
        {own.bag.length > 0 && <><h2 className="title">Taken</h2><Taken products={own.bag} /></>}
        {wished && <><h2 className="title">Openings to find {wished.name}<small>{halfText(searches, 'opening', loot.price)}</small></h2>
        <div className="search-for"><Picker label="Reward" value={wished.key} options={[...rows].sort((a, b) => a.name.localeCompare(b.name)).map(row => ({ value: row.key, name: row.name, image: row.image, note: row.rarity, rarity: row.rarity }))} onChange={value => value && wish({ ...wishes, [id]: value })} /><small>Estimated chance: {chance(wished.each)} per opening</small></div>
        <Spread name="Openings" {...searches} step="opening" /></>}</section></div>
    <h2 className="title">What can be inside<small>{rows.length} rewards</small></h2><Cells key={id} name={kind} cols={cols} rows={rows} id={row => row.key} rare={row => row.rarity} mark={row => row.key === wished?.key} /></>
}
export const Chest = () => <LootSim kind="Chest" list={chestLoot} />
export const Present = () => <LootSim kind="Present" list={presentLoot} />

/* Health */
type Pick = { option: number; level: number }
type HealthSetup = { start: number; picks: Record<string, Pick>; extra: { hp: number; level: number } }
const levels = 15
type Grown = { level: number; hp: number }
/** The formula with the numbers of each level-up in the table. */
function stepsOf(rows: Grown[]) {
  const steps: Record<number, { stage: Stage; text: string }> = {}
  let count = 0
  rows.slice(1).forEach(({ level }, n) => {
    const { hp } = rows[n], { share, falloff } = strength(level), { stage, full, gain, limit } = levelUp(hp, level, count)
    count = stage === 'past' ? count + 1 : 0
    const cap = number(softCap)
    steps[level] = { stage, text: `= 20 + ${number(hp)} * ${number(share, 3)} * (${cap} / ${number(softCap + hp)}) ^ ${number(falloff, 2)} = ${number(full)}.${stage === 'crossing' ? ` Only half counts above ${cap} HP, so you get ${number(gain)}.` : limit !== undefined && full > limit ? ` The limit for this level-up is ${number(limit)}.` : ''}` }
  })
  return steps
}
const stages: { id: Stage; when: string; text: string }[] = [
  { id: 'below', when: `Below ${number(softCap)} HP`, text: `20 + HP * share * (${number(softCap)} / (${number(softCap)} + HP)) ^ falloff` },
  { id: 'crossing', when: `Level-up that passes ${number(softCap)} HP`, text: `Same formula, but only half of the HP gained above ${number(softCap)} counts` },
  { id: 'past', when: `${number(softCap)} HP and above`, text: `Same formula, but at most ${number(past.limit)} HP. The limit drops by ${past.less} with each further level-up, down to ${number(past.least)}` },
]
const stageCols = (rows: Grown[]): Col<typeof stages[number]>[] => {
  const steps = Object.entries(stepsOf(rows))
  return [
    { key: 'when', head: 'Your max HP', type: 'wrap', cell: row => <b>{row.when}</b> },
    { key: 'text', head: 'A level-up adds', type: 'wrap', cell: row => row.text },
    { key: 'levels', head: 'In your table', cell: row => { const own = steps.flatMap(([level, { stage }]) => stage === row.id ? [level] : []); return own.length > 1 ? `Levels ${own[0]} to ${own.at(-1)}` : own.length ? `Level ${own[0]}` : 'Not reached' } },
  ]
}
const strengths = [{ name: 'Share', of: (level: number) => strength(level).share }, { name: 'Falloff', of: (level: number) => strength(level).falloff }]
const strengthCols: Col<typeof strengths[number]>[] = [
  { key: 'name', head: 'Level', cell: row => <b>{row.name}</b> },
  ...Array.from({ length: lastChange - 1 }, (_, n) => n + 2).map((level): Col<typeof strengths[number]> => ({ key: String(level), head: level === lastChange ? `${level}+` : String(level), cell: row => number(row.of(level), 2) })),
]
export function Health() {
  const [setup, put] = useKept<HealthSetup>('health', () => ({ start: 500, picks: Object.fromEntries(bonuses.map(({ id, level }) => [id, { option: id === 'priest' ? 0 : id === 'cleric' ? 1 : -1, level }])), extra: { hp: 0, level: 5 } }))
  const pick = (id: string, part: Partial<Pick>) => put({ ...setup, picks: { ...setup.picks, [id]: { ...setup.picks[id], ...part } } })
  const own: Bonus[] = [...bonuses.flatMap(({ id, options }) => { const { option, level } = setup.picks[id]; return option < 0 ? [] : [{ id, name: options[option].name, reward: options[option].at(level) }] }),
    ...(setup.extra.hp ? [{ id: 'extra', name: 'Potions and items', reward: { type: 'add' as const, level: setup.extra.level, amount: setup.extra.hp } }] : [])]
  const start = { start_max_hp: setup.start, to_level: levels }
  const table = useCall('health.table', { ...start, rewards: own.map(({ reward }) => reward) })
  const plain = useCall('health.table', { ...start, rewards: [] })
  const error = table.error ?? plain.error
  const rows = (table.value?.levels ?? []).map((row, n) => ({
    level: row.level, xp: row.total_xp, next: row.xp_to_next, income: row.income, gain: row.level_gain, bonus: row.reward_gain, hp: row.max_hp,
    more: row.max_hp - (plain.value?.levels[n].max_hp ?? row.max_hp), from: own.filter(({ reward }) => reward.level === row.level),
  }))
  type Row = typeof rows[number]
  const steps = stepsOf(rows)
  const cols: Col<Row>[] = [
    { key: 'level', head: 'Level', type: 'day', cell: row => <b>{row.level}</b> },
    { key: 'xp', head: 'Total XP', value: row => row.xp, cell: row => number(row.xp), fx: row => `XP from the start of the run to level ${row.level}. The next level takes ${number(row.next)} XP.` },
    { key: 'income', head: 'Income', type: 'income', value: row => row.income, cell: row => <Gold value={row.income} />, fx: row => `Gold per day at level ${row.level}, without perks and encounters.` },
    { key: 'gain', head: 'Level-up', value: row => row.gain || undefined, cell: row => row.gain ? '+' + number(row.gain) : '', fx: row => steps[row.level]?.text ?? 'A run starts at level 1.' },
    { key: 'bonus', head: 'Rewards', value: row => row.bonus || undefined, cell: row => row.bonus ? '+' + number(row.bonus) : '', fx: row => `${row.from.map(({ name }) => name).join(', ')} at level ${row.level}.` },
    { key: 'hp', head: 'Max HP', value: row => row.hp, bar: true, cell: row => <b>{number(row.hp)}</b>, fx: row => row.level === 1 ? `Max HP at the start of a run${row.bonus ? ', plus rewards' : ''}.` : `= F${row.level - 1} + D${row.level}${row.bonus ? ` + E${row.level}` : ''} = ${number(row.hp)}` },
    { key: 'more', head: 'From rewards', value: row => row.more || undefined, cell: row => row.more ? (row.more > 0 ? '+' : '') + number(row.more) : '', fx: row => `= F${row.level} - ${number(row.hp - row.more)}. How much more max HP you have than without rewards.` },
  ]
  return <><div className="rolls sim tall"><section className="inputs"><h1 className="title">Health</h1><Inputs>
      <Input name="Start"><Choice label="HP at the start" value={setup.start} options={[{ value: 500, name: '500 HP' }, { value: 400, name: '400 with Gambit' }]} onChange={start => put({ ...setup, start })} /></Input>
      {bonuses.map(({ id, name, day, options }) => { const { option, level } = setup.picks[id]; return <Input key={id} name={`${name}, day ${day}`}><Picker label={name} value={option < 0 ? null : String(option)} none="Nothing" options={options.map((each, n) => ({ value: String(n), name: each.name, note: each.note }))} onChange={value => pick(id, { option: value === null ? -1 : +value })} />{option >= 0 && <Stepper label="At level" value={level} min={1} max={levels} onChange={level => pick(id, { level })} />}</Input> })}
      <Input name="Other"><Stepper label="Max HP" icon="/sprites/ui/health.webp" value={setup.extra.hp} min={0} max={50000} step={50} onChange={hp => put({ ...setup, extra: { ...setup.extra, hp } })} />{setup.extra.hp > 0 && <Stepper label="At level" value={setup.extra.level} min={1} max={levels} onChange={level => put({ ...setup, extra: { ...setup.extra, level } })} />}</Input></Inputs></section>
      <section><h2 className="title">Max HP by level</h2>{error && <p role="alert">{failed(error)}</p>}<div className="spread" data-old={table.old || undefined}><Columns name="HP" unit="Level" list={rows.map(row => ({ id: row.level, value: row.hp, name: String(row.level), text: number(row.hp), on: row.bonus > 0, fx: `Level ${row.level}: ${number(row.hp)} max HP${row.bonus ? `, ${number(row.bonus)} of it from ${row.from.map(({ name }) => name).join(' and ')}` : ''}.` }))} /></div></section></div>
    <h2 className="title">Level by level</h2><Cells name="Health" cols={cols} rows={rows} id={row => String(row.level)} mark={row => row.bonus > 0} />
    <h2 className="title">How max HP is calculated<a href="/stats/accuracy/#max-hp">Compare with real fights <ArrowRight /></a></h2><Cells name="Formula" cols={stageCols(rows)} rows={stages} id={row => row.id} />
    <h2 className="title">Share and falloff by level</h2><Cells name="Strength" cols={strengthCols} rows={strengths} id={row => row.name} /></>
}

/* Leveling */
type LevelSetup = { items: number; stop: number; days: number; losses: number }
const topLevel = 12
const oddsAt = (level: number) => shopOdds[Math.min(level, shopOdds.length) - 1]
/** Losses spread evenly over the run. */
const lostOn = (day: number, { days, losses }: LevelSetup) => Math.floor(day * losses / days) > Math.floor((day - 1) * losses / days)
const planOf = (setup: LevelSetup, stop = setup.stop) => levelPlan({ ...setup, stop, won: day => !lostOn(day, setup) })
export function Leveling() {
  const [setup, put] = useKept<LevelSetup>('leveling', () => ({ items: 25, stop: 7, days: 14, losses: 4 }))
  const change = (part: Partial<LevelSetup>) => { const next = { ...setup, ...part }; put({ ...next, losses: Math.min(next.losses, next.days) }) }
  const days = planOf(setup)
  const stops = Array.from({ length: topLevel }, (_, n) => {
    const stop = n + 1, plan = planOf(setup, stop), { bought, rest, last } = planTotals(plan)
    return { stop, on: plan.find(({ level }) => level >= stop)?.day, bought, rest, last }
  })
  const none = stops[0], own = stops[setup.stop - 1], best = stops.reduce((best, row) => row.rest > best.rest ? row : best)
  type Stop = typeof stops[number]
  const dayCols: Col<LevelDay>[] = [
    { key: 'day', head: 'Day', type: 'day', cell: row => <b>{row.day}</b> },
    { key: 'income', head: 'Income', value: row => row.income, cell: row => <Gold value={row.income} />, fx: row => row.day === 1 ? 'Gold at the start of a run.' : `= ${runStart.income} + ${incomePerLevel} * (level - 1) = ${number(row.income)}, with the level of the evening before.` },
    { key: 'free', head: 'Free XP', value: row => row.free || undefined, cell: row => row.free ? '+' + row.free : '', fx: row => `= ${daily.xp} + ${row.free - daily.xp}. ${daily.xp} XP for the new day and ${row.free - daily.xp} for the ${row.free - daily.xp === daily.win ? 'win' : 'loss'} on day ${row.day - 1}.` },
    { key: 'bought', head: 'Buy XP', value: row => row.bought || undefined, bar: true, cell: row => row.bought ? <b>{row.bought}</b> : '', fx: row => `Buy ${row.bought} XP for ${row.bought} gold to reach level ${row.level}.` },
    { key: 'level', head: 'Level', value: row => row.level, cell: row => <b>{row.level}</b>, fx: row => `Level ${row.level} with ${row.xp} of ${xpNeeded(row.level)} XP for the next one.` },
    { key: 'gold', head: 'Gold left', value: row => row.gold, cell: row => <Gold value={row.gold} />, fx: row => `Gold after buying XP. ${number(Math.min(setup.items, row.gold))} of it is for items today, and the rest carries over.` },
    { key: 'hp', head: 'Max HP', value: row => row.hp, cell: row => number(row.hp), fx: row => `Max HP at level ${row.level}, without any rewards.` },
    { key: 'odds', head: 'Legendary', value: row => oddsAt(row.level)[3] || undefined, cell: row => oddsAt(row.level)[3] ? oddsAt(row.level)[3] + '%' : '', fx: row => `Chance that one item in a level ${row.level} shop is Legendary. Read from the game.` },
  ]
  const stopCols: Col<Stop>[] = [
    { key: 'stop', head: 'Buy up to', type: 'stop', cell: row => <b>{row.stop === 1 ? 'Buy no XP' : `Level ${row.stop}`}</b> },
    { key: 'on', head: 'Reached', value: row => row.stop === 1 ? undefined : row.on, low: true, cell: row => row.stop === 1 ? '' : row.on ? `Day ${row.on}` : 'Not reached', fx: row => `First day at level ${row.stop} or higher.` },
    { key: 'bought', head: 'Gold for XP', value: row => row.bought, cell: row => number(row.bought), fx: () => `All XP bought up to day ${setup.days}.` },
    { key: 'rest', head: 'Gold for items', value: row => row.rest, bar: true, cell: row => <b>{number(row.rest)}</b>, fx: row => `= ${number(row.rest + row.bought)} income - ${number(row.bought)} for XP = ${number(row.rest)}, from day 1 to day ${setup.days}.` },
    { key: 'more', head: 'Compared with no XP', value: row => row.stop === 1 ? undefined : row.rest - none.rest, cell: row => row.stop === 1 ? '' : (row.rest > none.rest ? '+' : '') + number(row.rest - none.rest), fx: row => `= ${number(row.rest)} - ${number(none.rest)}. Gold for items compared with buying no XP.` },
    { key: 'level', head: 'Final level', value: row => row.last.level, cell: row => row.last.level, fx: () => `Level on day ${setup.days}. It keeps rising with free XP after you stop buying.` },
    { key: 'hp', head: 'Max HP', value: row => row.last.hp, cell: row => number(row.last.hp), fx: () => `Max HP on day ${setup.days}, without any rewards.` },
  ]
  const difference = own.rest - none.rest
  return <><div className="rolls sim tall"><section className="inputs"><h1 className="title">Leveling</h1><Inputs>
      <Input name="Items" say="Gold you keep for items every day. Everything above it can go into XP."><Stepper label="Per day" icon="/sprites/ui/gold.webp" value={setup.items} min={0} max={200} step={5} onChange={items => change({ items })} /></Input>
      <Input name="Buy XP" say="From this level on, you only get free XP."><Stepper label="Up to level" value={setup.stop} min={1} max={topLevel} onChange={stop => change({ stop })} /></Input>
      <Input name="Run" say="A normal run ends with 10 wins."><Stepper label="Days" value={setup.days} min={2} max={40} onChange={days => change({ days })} /><Stepper label="Losses" value={setup.losses} min={0} max={setup.days} onChange={losses => change({ losses })} /></Input></Inputs>
      <div className="answer" {...fx('Leveling!B4', `= ${number(own.rest)} - ${number(none.rest)}. Gold for items up to day ${setup.days}, compared with buying no XP.`)}><strong>{difference > 0 ? '+' : ''}{number(difference)}</strong><p>Gold for items, compared with buying no XP. {best.stop === 1 ? 'Buying no XP leaves the most gold.' : `Buying up to level ${best.stop} leaves the most gold.`}</p></div></section>
      <section><h2 className="title">Level by day</h2><div className="spread"><Columns name="Plan" unit="Day" list={days.map(row => ({ id: row.day, value: row.level, name: String(row.day), text: String(row.level), on: row.bought > 0, fx: `Day ${row.day}: level ${row.level}${row.bought ? ` after buying ${row.bought} XP` : ''}.` }))} /></div></section></div>
    <h2 className="title">Fastest way to level {setup.stop}</h2><Cells name="Leveling" cols={dayCols} rows={days} id={row => String(row.day)} mark={row => row.bought > 0} />
    <h2 className="title">When to stop buying XP</h2><Cells name="Stops" cols={stopCols} rows={stops} id={row => String(row.stop)} mark={row => row.stop === setup.stop} />
    <h2 className="title">How it is calculated<a href="/sim/health/">Max HP formula <ArrowRight /></a></h2><Cells name="Formula" cols={formulaCols} rows={levelFormulas} id={row => row.name} /></>
}
const levelFormulas = [
  { name: 'XP for the next level', text: `48 + 4 * level, so ${xpNeeded(1)} at level 1` },
  { name: 'Free XP', text: `${daily.xp} each new day, plus ${daily.win} after a win or ${daily.loss} after a loss` },
  { name: 'Price of XP', text: `1 gold each, in packs of ${xpPack}. The price never changes` },
  { name: 'Income', text: `${runStart.income} + ${incomePerLevel} * (level - 1) gold per day. Day 1 starts with ${runStart.gold} gold` },
  { name: 'Shop odds', text: `They get better up to level ${shopOdds.length}. Higher levels only add income and max HP` },
  { name: 'Fastest way', text: 'Buy XP as soon as it completes a level and leaves enough gold for items. Gold and XP both carry over, so waiting never helps' },
  { name: 'Left out', text: 'Gold and XP from perks, encounters, items and sales' },
]
const formulaCols: Col<typeof levelFormulas[number]>[] = [
  { key: 'name', head: 'What', type: 'wrap', cell: row => <b>{row.name}</b> },
  { key: 'text', head: 'Rule', type: 'wrap', cell: row => row.text },
]
