/** Typed calls into `oakentower-wasm`. The requests and results are those of docs/internals/12_api.md in oakentower-rs. */
export type Side = 'player' | 'opponent'
export type Winner = Side | 'draw'
export type Rotation = 'up' | 'right' | 'down' | 'left'
export type Product = { kind: 'item' | 'potion' | 'candy' | 'chest' | 'present' | 'slot'; id: string }
type Random = { from: 'seed'; seed: number; index?: number }
/** Samples `offset` to `offset + count - 1` of a seed. */
type Block = { seed: number; offset: number; count: number }

/* Towers */
export type TowerItem = { id: number; item: string; star: number; rotation?: Rotation; types?: string[]; stats?: Record<string, number | boolean> }
export type ApiTower = {
  max_hp: number; start_shield?: number; level?: number; shock_damage?: number; perks?: string[]
  encounters?: { id: string; day?: number }[]; slots?: { kind?: string; item?: TowerItem }[]
}

/* Fights */
export type FightSetup = { packs?: string[]; day: number; player: ApiTower; opponent: { type: 'tower'; tower: ApiTower } | { type: 'oak' }; speed: 1 | 2; disabled_quirks?: string[] }
type Vitals = { hp: number; shield: number }
type SideResult = {
  hp: number; max_hp_gain: number; shock_damage_gain: number
  items: { id: number; item: string; damage: Record<'direct' | 'bleed' | 'burn' | 'poison' | 'shock', number>; gains: Record<string, number> }[]
}
export type FightTrace = {
  winner: Winner; ticks: number; player: SideResult; opponent: SideResult
  vitals: { tick: number; player: Vitals; opponent: Vitals }[]
  events: { tick: number; type: string; side?: Side; item?: number; damage?: number }[]
}
export type FightTally = { fights: number; wins: number; losses: number; draws: number; samples: { index: number; winner: Winner; ticks: number; player: Vitals; opponent: Vitals }[] }

/* Placement */
type PlacementSetup = Pick<FightSetup, 'day' | 'speed' | 'packs'> & { tower: ApiTower; rival?: ApiTower }
export type LayoutScore = { layout: number; score: number }
export type Placement = { items: { id: number; slot: number; rotation: Rotation | null }[]; score: { total: number; burst_dps?: number; sustained_dps?: number; carry_gain?: number; win_rate?: number; hp_lead?: number } }

/** Mean HP the Oak lost, Sudden Death included: in the first 30 s of game time, and until the tower falls. */
export type OakScore = { layout: number; opening_damage: number; total_damage: number }
/** Layout 0 is the current one. `unfinished` counts the fights that hit the time limit, out of `oakFights`. */
export type OakPlacement = OakScore & { items: Placement['items']; unfinished: number }
export const oakFights = 32
/** What the simulator leaves out of a fight or cannot prove. `detail` is for developers. */
export type SupportNote = {
  side: Side; coverage: 'unsupported' | 'missing_input' | 'out_of_combat' | 'unconfirmed'; missing?: 'price' | 'level' | 'start_shield' | 'packs'; detail?: string
  part: { type: 'item'; id: number; item: string; star: number; slot: number } | { type: 'slot'; slot: number; kind: string } | { type: 'encounter'; id: string }
}

/* Build codes */
export type CodeWarning = { code: string; message: string; slot: number | null; field: string | null }

/* Shop */
export type Credits = { free: number; half_price: number; lucky: number }
export type ShopSetup = { level: number; day: number; packs: string[]; luck: number; credits: Credits; modifiers: { eight_offers: boolean; cheaper_rerolls: boolean }; owned: { item: string; star?: number }[] }
export type Offer = { index: number; product: Product; star: number; copies: number; price: number; on_sale: boolean; bonus: { stat: string; amount: number } | null }
export type LuckyShop = { id: string; display_name: string; confirmed: boolean }
/** Goes back into the next request unchanged. Only `state.setup` may be edited in between. */
export type SavedShop = { module: 'shop'; schema: number; game_version: string; random: unknown; state: { setup: ShopSetup; shop: { offers: Offer[]; paid_rerolls: number } } }
export type ShopStep = {
  event: { type: 'day_opened' } | { type: 'rerolled'; paid: number; lucky_shop: LuckyShop | null } | { type: 'bought'; offer: Offer }
  prices: { reroll: { price: number } }
  saved: SavedShop
}
export type ShopSearch = { setup: ShopSetup; product: Product; copies: number; rerolls_per_day: number; limit: number }

/* Chests and presents */
type Container = { container: Product; setup: { packs: string[]; treasure_perk?: boolean } }

/* Health */
export type HpReward = { type: 'add'; level: number; amount: number } | { type: 'percent'; level: number; percent: number }
export type HealthLevel = { level: number; xp_to_next: number; total_xp: number; income: number; level_gain: number; reward_gain: number; max_hp: number }

/** Request and result of every entry point that the site uses. */
export type Api = {
  'fight.run': [{ setup: FightSetup; random: Random }, FightTrace]
  'fight.batch': [{ setup: FightSetup; block: Block }, FightTally]
  'placement.score': [{ setup: PlacementSetup; block: { offset: number; count: number } }, { layouts: number; scored: number; candidates: LayoutScore[] }]
  'placement.compare': [{ setup: PlacementSetup; candidates: LayoutScore[]; block: { offset: number; count: number } }, { finalists: number; compared: LayoutScore[] }]
  'placement.finish': [{ setup: PlacementSetup; candidates: LayoutScore[] }, { current: Placement; best: Placement }]
  'placement.oak_score': [{ setup: FightSetup; block: { offset: number; count: number } }, { layouts: number; scored: number; candidates: OakScore[] }]
  'placement.oak_compare': [{ setup: FightSetup; candidates: OakScore[]; block: { offset: number; count: number } }, { finalists: number; compared: OakScore[] }]
  'placement.oak_finish': [{ setup: FightSetup; candidates: OakScore[] }, { current: OakPlacement; best_opening: OakPlacement; best_total: OakPlacement; notes: SupportNote[] }]
  'build_code.decode': [{ code: string }, { tower: ApiTower; estimated_day: number | null; warnings: CodeWarning[] }]
  'build_code.encode': [{ tower: ApiTower; date: { year: number; month: number; day: number } }, { code: string }]
  'shop.start': [{ setup: ShopSetup; random: Random }, ShopStep]
  'shop.apply': [{ saved: SavedShop; action: { type: 'reroll' } | { type: 'next_day' } | { type: 'buy'; index: number } }, ShopStep]
  'shop.chances': [{ setup: ShopSetup }, { offers: { product: Product; chance: number }[]; needs_owned_item: boolean }]
  'shop.search': [ShopSearch & { block: Block }, { shops: (number | null)[] }]
  'shop.plan': [{ shops: number; rerolls_per_day: number; credits: Credits; cheaper_rerolls: boolean }, { days: number; rerolls: number; gold: number }]
  'loot.open': [Container & { random: Random }, { saved: { state: { offers: Product[] } } }]
  'loot.chances': [Container, { offers: number; rewards: { product: Product; chance: number; expected: number }[] }]
  'loot.batch': [Container & { block: Block }, { openings: number; rewards: { product: Product; openings: number }[] }]
  'health.table': [{ start_max_hp: number; to_level: number; rewards: HpReward[] }, { levels: HealthLevel[] }]
}
export type Entry = keyof Api

/** `code` stays the same between versions. The message is for developers. */
export class SimulatorError extends Error {
  constructor(readonly code: string, message: string) { super(message) }
}
/** The bindings throw the JSON of an API error as a string. */
export function toError(thrown: unknown) {
  try {
    const { code, message } = JSON.parse(String(thrown))
    if (typeof code === 'string') return new SimulatorError(code, String(message))
  } catch { /* Not an error of the API. */ }
  return new SimulatorError('failed', thrown instanceof Error ? thrown.message : String(thrown))
}

/** A worker that starts with its first call. Its calls run one after another, so split long work into blocks. */
function connect() {
  let worker: Worker | undefined
  let next = 0
  const waiting = new Map<number, { resolve: (value: any) => void; reject: (error: Error) => void }>()
  function start() {
    const started = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    started.onmessage = ({ data }) => {
      const call = waiting.get(data.id)
      waiting.delete(data.id)
      if (data.error === undefined) call?.resolve(JSON.parse(data.result))
      else call?.reject(toError(data.error))
    }
    started.onerror = () => {
      for (const { reject } of waiting.values()) reject(new SimulatorError('failed', 'The simulator could not start.'))
      waiting.clear()
      started.terminate()
      worker = undefined
    }
    return started
  }
  return <E extends Entry>(entry: E, request: Api[E][0]): Promise<Api[E][1]> => {
    worker ??= start()
    const id = next++
    return new Promise((resolve, reject) => {
      waiting.set(id, { resolve, reject })
      worker!.postMessage({ id, entry, request: JSON.stringify(request) })
    })
  }
}
export type Call = ReturnType<typeof connect>
/** Runs one entry point in the main worker. */
export const call = connect()
/** More workers for long searches. The main one stays free for clicks. */
export const helpers: Call[] = Array.from({ length: Math.min(4, Math.max(1, (globalThis.navigator?.hardwareConcurrency ?? 2) - 1)) }, connect)
