import catalog from '@oakhall/data'
import init, { Simulator } from './generated/oakhall_simulator.js'
import type { Request } from './client'

const ready = init().then(() => new Simulator(JSON.stringify(catalog.items)))
const fights = new Map(catalog.fights.map(fight => [fight.id, JSON.stringify(fight.fixture)]))

addEventListener('message', async ({ data }: MessageEvent<{ id: number; request: Request }>) => {
  const { id, request } = data
  try {
    const simulator = await ready
    const fixture = request.fight.startsWith('{') ? request.fight : fights.get(request.fight)
    if (!fixture) throw new Error('Unknown fight ' + request.fight)
    if (request.type === 'arrange') return postMessage({ id, result: JSON.parse(simulator.arrange(fixture)) })
    const trace = (seed: number) => JSON.parse(simulator.trace(fixture, seed, request.without ?? []))
    const result = request.type === 'batch'
      ? JSON.parse(simulator.batch(fixture, request.start, request.fights, request.without ?? []))
      : request.type === 'ridges'
        ? Array.from({ length: request.fights }, (_, n) => {
          const { seed, winner, ticks, vitals } = trace(request.start + n)
          return { seed, winner, ticks, vitals }
        })
        : trace(request.seed)
    postMessage({ id, result })
  } catch (error) {
    postMessage({ id, error: String(error) })
  }
})
