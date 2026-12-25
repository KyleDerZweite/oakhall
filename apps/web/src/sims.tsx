import { useMemo, useState, type ReactNode } from 'react'
import { chance, item, number, packs, shopOdds, shopRarities, shopSize, stars, type Item } from './core/data'
import { bonuses, cheapRerolls, chestLoot, copiesChance, health, healthCheck, healthSteps, lootChances, open, presentLoot, rerollCost, rerollsFor, rerollTotal, reward, rollShop, shopPool, type Bonus, type Loot } from './core/roll'
import { Choice, Picker, Stepper, Tag } from './core/ui'
import { Cells, Columns, fx, Gold, Head, type Col } from './sheet'

/** State that stays while the reader looks at another page. */
const kept = new Map<string, unknown>()
function useKept<T>(key: string, first: () => T) {
  const [value, set] = useState<T>(() => (kept.get(key) as T | undefined) ?? first())
  return [value, (next: T) => { kept.set(key, next); set(next) }] as const
}
const random = Math.random
const count = (value: number, name: string) => `${number(value)} ${name}${value === 1 ? '' : 's'}`
const Inputs = ({ children }: { children: ReactNode }) => <dl>{children}</dl>
const Input = ({ name, children }: { name: string; children: ReactNode }) => <div><dt>{name}</dt><dd>{children}</dd></div>
const GoldIcon = () => <img src="/sprites/ui/gold.webp" alt="gold" />
/** One thing on offer. A click takes it. */
const Offer = ({ image, name, rarity, note, mark, gone, act, verb }: { image: string; name: string; rarity?: string; note?: ReactNode; mark?: boolean; gone?: string; act?: () => void; verb: string }) =>
  <button type="button" className="offer" data-rarity={rarity} data-mark={mark || undefined} data-gone={gone ? true : undefined} disabled={!act || !!gone} onClick={act} aria-label={gone ? `${name}, ${gone.toLowerCase()}` : `${verb} ${name}`}><img src={image} alt="" /><b>{name}</b><small>{gone ?? note}</small></button>
/** What was taken so far, one picture for each kind. */
const Taken = ({ ids, empty }: { ids: string[]; empty: string }) => {
  const list = [...new Set(ids)].map(id => ({ ...reward(id), count: ids.filter(each => each === id).length }))
  return list.length ? <ul className="taken">{list.map(({ id, name, image, path, rarity, count }) => <li key={id} data-rarity={rarity}>{path ? <a href={path}><img src={image} alt="" />{name}</a> : <span><img src={image} alt="" />{name}</span>}{count > 1 && <small>x{count}</small>}</li>)}</ul> : <p className="dim">{empty}</p>
}

/* Shop */
type Visit = { offers: Item[]; bought: number[]; shops: number; paid: number; spent: number; items: number; bag: string[]; seen: number[] }
type ShopSetup = { level: number; size: number; price: number; off: string[]; want: string; copies: number }
const rowOf = (each: Item) => shopRarities.indexOf(each.rarity)
const show = (setup: ShopSetup, visit?: Visit): Visit => {
  const offers = rollShop(setup.level, setup.size, shopPool(setup.off), random)
  const seen = shopRarities.map((_, n) => (visit?.seen[n] ?? 0) + offers.filter(each => rowOf(each) === n).length)
  return { spent: 0, items: 0, bag: [], paid: 0, ...visit, offers, bought: [], shops: (visit?.shops ?? 0) + 1, seen }
}
const reroll = (setup: ShopSetup, visit: Visit): Visit => ({ ...show(setup, visit), paid: visit.paid + 1, spent: visit.spent + rerollCost(visit.paid, setup.price) })
const choosable = packs.filter(pack => pack.display_name !== 'Neutral').map(pack => pack.display_name)
const wantable = shopPool([]).flat().sort((a, b) => a.display_name.localeCompare(b.display_name)).map(each => ({ value: each.id, name: each.display_name, image: each.image, note: each.rarity, rarity: each.rarity }))
const goals = [{ value: 1, name: '1', title: '1 copy' }, { value: 3, name: '3', title: '3 copies' }, { value: 6, name: '6', title: '6 copies' }]
const goalStar: Record<number, number> = { 1: 0, 3: 1, 6: 2 }
const hunt = [.25, .5, .75, .9]

export function Shop() {
  const [setup, putSetup] = useKept<ShopSetup>('shop', () => ({ level: 4, size: shopSize, price: 3, off: [], want: 'fire_orb', copies: 3 }))
  const [visit, putVisit] = useKept<Visit>('visit', () => show(setup))
  /** A new level, perk or pack changes the odds, so the visit starts again. */
  const change = (part: Partial<ShopSetup>) => { const next = { ...setup, ...part }; putSetup(next); putVisit(show(next)) }
  const pool = useMemo(() => shopPool(setup.off), [setup.off])
  const wanted = item(setup.want)
  const row = rowOf(wanted)
  const inPool = pool[row].includes(wanted)
  const roll = inPool ? shopOdds[setup.level - 1][row] / 100 / pool[row].length : 0
  const cost = wanted.star_stats[0].cost ?? 0
  const total = visit.seen.reduce((sum, count) => sum + count, 0)
  const price = rerollCost(visit.paid, setup.price)
  const buy = (n: number) => putVisit({ ...visit, bought: [...visit.bought, n], items: visit.items + (visit.offers[n].star_stats[0].cost ?? 0), bag: [...visit.bag, visit.offers[n].id] })
  const seek = () => { let next = visit; do next = reroll(setup, next); while (!next.offers.includes(wanted) && next.shops < visit.shops + 500); putVisit(next) }
  const rarityCols: Col<number>[] = [
    { key: 'rarity', head: 'Rarity', cell: n => <span className="rare" data-rarity={shopRarities[n]}>{shopRarities[n]}</span> },
    { key: 'pool', head: 'Items in the pool', value: n => pool[n].length, cell: n => pool[n].length, fx: n => `${pool[n].length} different ${shopRarities[n]} items can show up with these packs.` },
    { key: 'odds', head: 'Odds', value: n => shopOdds[setup.level - 1][n], cell: n => shopOdds[setup.level - 1][n] + '%', fx: n => `${shopOdds[setup.level - 1][n]}% of the items in a level ${setup.level} shop are ${shopRarities[n]}. Read from the game.` },
    { key: 'seen', head: 'Simulated', value: n => visit.seen[n], cell: n => number(visit.seen[n]), fx: n => `${number(visit.seen[n])} of the ${number(total)} items you were shown are ${shopRarities[n]}.` },
    { key: 'share', head: 'Share', value: n => visit.seen[n] / total, bar: true, cell: n => number(visit.seen[n] / total * 100, 1) + '%', fx: n => `= D${n + 1} / SUM(D1:D4) = ${number(visit.seen[n])} / ${number(total)}` },
  ]
  const huntRows = hunt.map(want => ({ want, rerolls: rerollsFor(want, roll, setup.size, setup.copies) }))
  const huntCols: Col<typeof huntRows[number]>[] = [
    { key: 'want', head: 'Chance', value: each => each.want, cell: each => each.want * 100 + '%', fx: each => `You have ${setup.copies === 1 ? 'the copy' : `all ${setup.copies} copies`} after this many rerolls in ${each.want * 100}% of runs. Estimated.` },
    { key: 'rerolls', head: 'Rerolls', value: each => each.rerolls, bar: true, cell: each => number(each.rerolls!), fx: each => `After ${number(each.rerolls!)} rerolls you have seen ${number(each.rerolls! + 1)} shops. Chance for ${setup.copies}: ${chance(copiesChance(roll, (each.rerolls! + 1) * setup.size, setup.copies))}.` },
    { key: 'low', head: 'At the first price', value: each => each.rerolls! * setup.price, cell: each => <Gold value={each.rerolls! * setup.price} />, fx: each => `= B${huntRows.indexOf(each) + 1} * ${setup.price}. The least you can pay, if the price never rises.` },
    { key: 'high', head: 'All in one go', value: each => rerollTotal(each.rerolls!, setup.price), cell: each => <Gold value={rerollTotal(each.rerolls!, setup.price)} />, fx: () => `The first ${cheapRerolls} rerolls cost ${setup.price} gold each. Every one after that costs 2 more than the last.` },
    { key: 'copies', head: setup.copies === 1 ? 'The copy' : 'The copies', value: () => setup.copies * cost, cell: () => <Gold value={setup.copies * cost} />, fx: () => `= ${setup.copies} * ${cost}. Price of ${wanted.display_name} at 0 stars.` },
  ]
  return <><Head title="Shop" text="Simulated shops with the odds of your level." />
    <div className="rolls sim"><section className="inputs"><Inputs>
      <Input name="Shop level"><Choice label="Shop level" value={setup.level} options={shopOdds.map((_, n) => ({ value: n + 1, name: n + 1, title: `Shop level ${n + 1}` }))} onChange={level => change({ level })} /></Input>
      <Input name="Stock perk"><Choice label="Stock perk" value={setup.size} options={[{ value: shopSize, name: 'No' }, { value: shopSize + 1, name: 'Yes, 8 items' }]} onChange={size => change({ size })} /></Input>
      <Input name="Reroll"><Choice label="First reroll price" value={setup.price} options={[{ value: 3, name: '3 gold' }, { value: 2, name: '2 with Discount License' }]} onChange={price => change({ price })} /></Input>
      <Input name="Packs"><div className="packs">{choosable.map(pack => { const on = !setup.off.includes(pack); return <button type="button" key={pack} aria-pressed={on} onClick={() => change({ off: on ? [...setup.off, pack] : setup.off.filter(each => each !== pack) })}><Tag pack={pack} /></button> })}</div></Input>
      <Input name="Looking for"><Picker label="Item" value={setup.want} options={wantable} onChange={want => want && putSetup({ ...setup, want })} /></Input>
      <Input name="Copies"><Choice label="Copies" value={setup.copies} options={goals} onChange={copies => putSetup({ ...setup, copies })} /><small>{setup.copies === 1 ? 'Stays at 0 stars' : `Enough for ${stars(goalStar[setup.copies])}`}</small></Input></Inputs></section>
      <section><h2 className="title">Shop {number(visit.shops)}<button type="button" className="quiet" onClick={() => putVisit(show(setup))}>Start over</button></h2>
        <div className="offers" style={{ '--count': setup.size } as React.CSSProperties}>{visit.offers.map((each, n) => <Offer key={n} verb="Buy" image={each.image} name={each.display_name} rarity={each.rarity} note={<Gold value={each.star_stats[0].cost ?? 0} />} mark={each === wanted} gone={visit.bought.includes(n) ? 'Bought' : undefined} act={() => buy(n)} />)}</div>
        <div className="act"><button type="button" className="run" onClick={() => putVisit(reroll(setup, visit))}>Reroll<span>{price}</span><GoldIcon /></button><button type="button" className="run" disabled={!roll} onClick={seek}>Reroll until {wanted.display_name}</button>
          <dl aria-live="polite"><div {...fx('Shop!Rerolls', `${count(visit.paid, 'paid reroll')}. The next one costs ${price} gold.`)}><dt>Rerolls</dt><dd>{number(visit.paid)}</dd></div><div {...fx('Shop!Reroll gold', `The first ${cheapRerolls} rerolls cost ${setup.price} gold each. Every one after that costs 2 more than the last.`)}><dt>Spent on rerolls</dt><dd><Gold value={visit.spent} /></dd></div><div {...fx('Shop!Item gold', `Total price of what you bought: ${count(visit.bag.length, 'item')}.`)}><dt>Spent on items</dt><dd><Gold value={visit.items} /></dd></div></dl></div>
        <h2 className="title">Bought</h2><Taken ids={visit.bag} empty="Click an item to buy it." /></section></div>
    <div className="two"><section><h2 className="title">Gold to find {wanted.display_name}</h2>{roll ? <Cells name="Gold" cols={huntCols} rows={huntRows} id={each => String(each.want)} /> : <p>{inPool ? `${wanted.rarity} items do not show up at shop level ${setup.level}.` : `${wanted.display_name} belongs to a pack you switched off.`}</p>}</section>
      <section><h2 className="title">Odds and what you saw</h2><Cells name="Rarities" cols={rarityCols} rows={shopRarities.map((_, n) => n)} id={String} /></section></div>
    <small className="notes">Odds and prices follow the game. We assume equal odds for items of the same rarity. Lucky Shops, sales and free rerolls are left out. How many copies a star takes comes from an older game version. We do not know when the reroll price resets, so the real cost lies between the two reroll columns.</small></>
}

/* Chests and presents */
type Opened = { count: number; offers: string[]; taken: string | null; bag: string[]; tally: Record<string, number> }
const closed: Opened = { count: 0, offers: [], taken: null, bag: [], tally: {} }
function LootSim({ kind, list, text }: { kind: 'Chest' | 'Present'; list: Loot[]; text: string }) {
  const [id, choose] = useKept(kind, () => list[kind === 'Chest' ? 2 : 0].id)
  const [perk, putPerk] = useKept('treasure', () => false)
  const [all, put] = useKept<Record<string, Opened>>(kind + ' opened', () => ({}))
  const loot = list.find(each => each.id === id)!
  // The perk speaks of items. Essence Chests hold potions.
  const canGrow = kind === 'Chest' && id !== 'essence'
  const size = loot.offers + (canGrow && perk ? 1 : 0)
  const own = all[id + size] ?? closed
  const save = (next: Opened) => put({ ...all, [id + size]: next })
  const unpack = (times: number) => {
    const tally = { ...own.tally }
    let offers: string[] = []
    for (let n = 0; n < times; n++) { offers = open(loot, size, random); for (const each of offers) tally[each] = (tally[each] ?? 0) + 1 }
    save({ ...own, count: own.count + times, offers, taken: null, tally })
  }
  const rows = useMemo(() => [...lootChances(loot, size)].map(([id, each]) => ({ ...reward(id), each })).sort((a, b) => b.each - a.each || a.name.localeCompare(b.name)), [loot, size])
  const cols: Col<typeof rows[number]>[] = [
    { key: 'name', head: 'Reward', cell: row => row.path ? <a className="name" href={row.path}><img src={row.image} alt="" loading="lazy" /><span>{row.name}</span></a> : <span className="name"><img src={row.image} alt="" loading="lazy" /><span>{row.name}</span></span> },
    { key: 'each', head: 'Estimated chance', value: row => row.each, cell: row => number(row.each * 100, 1) + '%', fx: row => loot.pools.length > 1 ? `Chance that one ${loot.name} offers ${row.name}, over all pools it can have. Assumes equal odds within a pool.` : row.each < size / loot.pools[0].list.length ? `= offers / pool / 2 = ${size} / ${loot.pools[0].list.length} / 2. Shares its place in the pool with another reward.` : `= offers / pool = ${size} / ${loot.pools[0].list.length}. Assumes equal odds for every reward.` },
    { key: 'count', head: 'Times offered', value: row => own.tally[row.id] ?? 0, cell: row => number(own.tally[row.id] ?? 0), fx: row => `${row.name} was in ${number(own.tally[row.id] ?? 0)} of ${number(own.count)} simulated openings.` },
    { key: 'share', head: 'Simulated', value: row => own.count ? (own.tally[row.id] ?? 0) / own.count : undefined, bar: true, cell: row => own.count ? number((own.tally[row.id] ?? 0) / own.count * 100, 1) + '%' : '', fx: row => `= C${rows.indexOf(row) + 1} / opened = ${number(own.tally[row.id] ?? 0)} / ${number(own.count)}` },
  ]
  return <><Head title={kind} text={text} />
    <div className="rolls sim"><section className="inputs"><Inputs>
      <Input name={kind}><div className="kinds" role="group" aria-label={kind}>{list.map(each => <button type="button" key={each.id} aria-pressed={each.id === id} onClick={() => choose(each.id)}><img src={each.image} alt="" /><span>{each.name}</span>{each.price !== undefined && <Gold value={each.price} />}</button>)}</div></Input>
      {kind === 'Chest' && <Input name="Treasure perk"><Choice label="Treasure perk" value={canGrow && perk ? 1 : 0} options={[{ value: 0, name: 'No' }, { value: 1, name: 'Yes, 4 items' }]} onChange={value => canGrow && putPerk(!!value)} /></Input>}</Inputs></section>
      <section><h2 className="title">{loot.name}<small>{loot.note} {size} offers, you keep one.</small></h2>
        <div className="offers" style={{ '--count': size } as React.CSSProperties}>{own.offers.length ? own.offers.map((id, n) => { const each = reward(id); return <Offer key={n} verb="Take" image={each.image} name={each.name} rarity={each.rarity} note={each.rarity ?? each.kind} gone={own.taken === null ? undefined : own.taken === id ? 'Taken' : 'Gone'} act={() => save({ ...own, taken: id, bag: [...own.bag, id] })} /> }) : Array.from({ length: size }, (_, n) => <div key={n} className="offer" aria-hidden><img src={loot.image} alt="" /></div>)}</div>
        <div className="act"><button type="button" className="run" onClick={() => unpack(1)}>Open{loot.price !== undefined && <><span>{loot.price}</span><GoldIcon /></>}</button><button type="button" className="run" onClick={() => unpack(100)}>Open 100</button>
          <dl aria-live="polite"><div {...fx(`${kind}!Opened`, `${count(own.count, 'simulated opening')} of the ${loot.name}.`)}><dt>Opened</dt><dd>{number(own.count)}</dd></div>{loot.price !== undefined && <div {...fx(`${kind}!Gold`, `= opened * price = ${number(own.count)} * ${loot.price}`)}><dt>Gold spent</dt><dd><Gold value={own.count * loot.price} /></dd></div>}</dl>{own.count > 0 && <button type="button" className="quiet" onClick={() => save(closed)}>Start over</button>}</div>
        <h2 className="title">Taken</h2><Taken ids={own.bag} empty="Click an offer to take it." /></section></div>
    <h2 className="title">What can be inside<small>{rows.length} rewards</small></h2><Cells key={id} name={kind} cols={cols} rows={rows} id={row => row.id} rare={row => row.rarity} />
    <small className="notes">{kind === 'Chest' ? 'The rewards come from the game. We do not know how likely each one is, so we assume equal odds.' : `The rewards come from the game. We do not know how likely each one is, so we assume equal odds.${loot.id === 'leftover_package' ? ' This package picks a rarity first. We assume that all four are equally likely.' : loot.pools.length > 1 ? ' Some rewards are only in the pool part of the time.' : ''}`}</small></>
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
    <div className="rolls sim"><section className="inputs"><Inputs>
      <Input name="Start"><Choice label="HP at the start" value={setup.start} options={[{ value: 500, name: '500 HP' }, { value: 400, name: '400 with Gambit' }]} onChange={start => put({ ...setup, start })} /></Input>
      {bonuses.map(({ id, name, day, options }) => { const { option, level } = setup.picks[id]; return <Input key={id} name={`${name}, day ${day}`}><Picker label={name} value={option < 0 ? null : String(option)} none="Nothing" options={options.map((each, n) => ({ value: String(n), name: each.name, note: each.note }))} onChange={value => pick(id, { option: value === null ? -1 : +value })} />{option >= 0 && <Stepper label="At level" value={level} min={1} max={levels} onChange={level => pick(id, { level })} />}</Input> })}
      <Input name="Other"><Stepper label="Max HP" icon="/sprites/ui/health.webp" value={setup.extra.hp} min={0} max={50000} step={50} onChange={hp => put({ ...setup, extra: { ...setup.extra, hp } })} />{setup.extra.hp > 0 && <Stepper label="At level" value={setup.extra.level} min={1} max={levels} onChange={level => put({ ...setup, extra: { ...setup.extra, level } })} />}</Input></Inputs></section>
      <section><h2 className="title">Max HP by level</h2><Columns name="HP" unit="Level" list={rows.map(row => ({ id: row.level, value: row.hp, name: `Level ${row.level}`, text: number(row.hp), on: row.bonus > 0, fx: `Level ${row.level}: ${number(row.hp)} max HP${row.bonus ? `, ${number(row.bonus)} of it from ${row.from.map(({ name }) => name).join(' and ')}` : ''}.` }))} /></section></div>
    <h2 className="title">Level by level</h2><Cells name="Health" cols={cols} rows={rows} id={row => String(row.level)} mark={row => row.bonus > 0} />
    <h2 className="title">Does it fit real fights?</h2><p className="fit" {...fx('Health!Fit', `= matches / recorded = ${recorded.length - missed.length} / ${recorded.length}. No match for ${missed.map(hp => number(hp)).join(', ')}.`)}><b>{recorded.length - missed.length} of {recorded.length}</b> different start HP values below {number(below)} in our recorded fights match this formula with at most one Priest reward. It only allows {possible} values in that range, so chance does not explain it. The rest may come from potions, items or other rewards. Above {number(below)} HP too many combinations fit to prove anything.</p>
    <small className="notes">Growth slows down from {number(healthSteps.limit)} HP. Max HP you gain from items during fights is left out. Income comes from an older game version.</small></>
}
