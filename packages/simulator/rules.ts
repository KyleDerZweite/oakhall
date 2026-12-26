/** Writes the rules of oakentower-rs that the pages need before the simulator has loaded. Runs after every build. */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import catalog from '@oakhall/data'
import { initSync, quirks, rules } from './generated/oakhall_simulator.js'

const generated = join(import.meta.dirname, 'generated')
/** Days with a known slot value. The page lets players enter any day up to 99. */
const days = 99
initSync({ module: readFileSync(join(generated, 'oakhall_simulator_bg.wasm')) })
const found = JSON.parse(rules(catalog.items.map(item => item.id), catalog.slots.map(slot => slot.id), days))
writeFileSync(join(generated, 'rules.json'), JSON.stringify({ ...found, quirks: JSON.parse(quirks()) }))
