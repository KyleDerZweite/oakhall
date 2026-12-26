/** Runs the calls of the pages without a worker. Import it before anything that uses the simulator. */
import { mock } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import * as client from '@oakhall/simulator'
import { initSync, Simulator } from '../../../packages/simulator/generated/oakentower_wasm.js'

const generated = join(import.meta.dirname, '../../../packages/simulator/generated')
initSync({ module: readFileSync(join(generated, 'oakentower_wasm_bg.wasm')) })
const simulator = new Simulator(readFileSync(join(generated, 'bundle.json'), 'utf8'))
export const call: typeof client.call = async (entry, request) => {
  try { return JSON.parse(simulator.call(entry, JSON.stringify(request))) } catch (error) { throw client.toError(error) }
}
mock.module('@oakhall/simulator', () => ({ ...client, call }))
