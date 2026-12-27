/** Builds the WASM bindings, the catalog bundle and the static rules of oakentower-rs into `generated/`. */
import { createHash } from 'node:crypto'
import { healthCheck } from './health'
import { execFileSync } from 'node:child_process'
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { revision, unpack } from '@oakhall/data/source'

const target = join(import.meta.dirname, 'target')
const source = join(target, 'source')
const generated = join(import.meta.dirname, 'generated')
const stamp = join(target, 'revision')

if (!existsSync(source) || !existsSync(stamp) || readFileSync(stamp, 'utf8') !== revision) {
  // Cargo compares file times, and git archive sets them to the commit time. A commit older than the last build
  // would look unchanged. Only write files with new content, so they get the current time and the rest stays built.
  const next = join(target, 'next')
  rmSync(next, { recursive: true, force: true })
  mkdirSync(next, { recursive: true })
  mkdirSync(source, { recursive: true })
  unpack(revision, next)
  // An empty directory would still match the crates/* of the workspace, so remove those too.
  for (const path of readdirSync(source, { recursive: true, encoding: 'utf8' })) {
    if (!existsSync(join(next, path))) rmSync(join(source, path), { recursive: true, force: true })
  }
  for (const entry of readdirSync(next, { recursive: true, withFileTypes: true })) {
    const from = join(entry.parentPath, entry.name)
    const to = join(source, relative(next, from))
    if (entry.isDirectory()) mkdirSync(to, { recursive: true })
    else if (!existsSync(to) || !readFileSync(from).equals(readFileSync(to))) {
      mkdirSync(dirname(to), { recursive: true })
      copyFileSync(from, to)
    }
  }
  rmSync(next, { recursive: true, force: true })
  writeFileSync(stamp, revision)
}
mkdirSync(generated, { recursive: true })
const run = (command: string, args: string[], env = {}) => execFileSync(command, args, {
  cwd: source, stdio: 'inherit', env: { ...process.env, CARGO_TARGET_DIR: target, ...env },
})
run('cargo', ['build', '--locked', '--release', '-p', 'oakentower-wasm', '--target', 'wasm32-unknown-unknown'], {
  CARGO_PROFILE_RELEASE_LTO: 'true', CARGO_PROFILE_RELEASE_OPT_LEVEL: 's', CARGO_PROFILE_RELEASE_PANIC: 'abort',
})
run('wasm-bindgen', ['--target', 'web', '--out-dir', generated, join(target, 'wasm32-unknown-unknown/release/oakentower_wasm.wasm')])
for (const file of ['bundle', 'rules']) run('cargo', ['run', '--locked', '--quiet', '-p', 'oakentower-cli', '--bin', 'oaken-rs', '--', file, join(generated, file + '.json')])
// The tests read these examples. CI caches only `generated/`, so they cannot come from `target/`.
cpSync(join(source, 'data/build-codes'), join(generated, 'build-codes'), { recursive: true })

// Compile against the pinned workspace and its lockfile without adding a second set of Rust dependencies.
const key = createHash('sha256').update(revision)
for (const file of ['build.ts', 'accuracy.rs', 'health.ts']) key.update(readFileSync(join(import.meta.dirname, file)))
const digest = key.digest('hex')
const cache = join(target, 'accuracy-key')
const output = join(generated, 'accuracy.json')
if (!existsSync(output) || !existsSync(cache) || readFileSync(cache, 'utf8') !== digest) {
  const examples = join(source, 'apps/cli/examples')
  mkdirSync(examples, { recursive: true })
  copyFileSync(join(import.meta.dirname, 'accuracy.rs'), join(examples, 'accuracy.rs'))
  const totals = execFileSync('cargo', ['run', '--locked', '--quiet', '-p', 'oakentower-cli', '--example', 'accuracy'], {
    cwd: source, env: { ...process.env, CARGO_TARGET_DIR: target }, stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8',
  })
  const { initSync, Simulator } = await import('./generated/oakentower_wasm.js')
  initSync({ module: readFileSync(join(generated, 'oakentower_wasm_bg.wasm')) })
  const simulator = new Simulator(readFileSync(join(generated, 'bundle.json'), 'utf8'))
  const fixtures = join(source, 'data/fixtures')
  const starts = readdirSync(fixtures, { recursive: true, encoding: 'utf8' }).filter(file => file.endsWith('.json')).flatMap(file => {
    const { player, opponent } = JSON.parse(readFileSync(join(fixtures, file), 'utf8'))
    return [player.start_hp, opponent.start_hp].filter(hp => hp > 0)
  })
  const health = await healthCheck(async request => JSON.parse(simulator.call('health.table', JSON.stringify(request))), starts)
  writeFileSync(output, JSON.stringify({ ...JSON.parse(totals), health }))
  writeFileSync(cache, digest)
}
