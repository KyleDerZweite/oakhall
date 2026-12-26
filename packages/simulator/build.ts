/** Builds the WASM bindings, the catalog bundle and the static rules of oakentower-rs into `generated/`. */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { revision, unpack } from '@oakhall/data/source'

const target = join(import.meta.dirname, 'target')
const source = join(target, 'source')
const generated = join(import.meta.dirname, 'generated')
const stamp = join(target, 'revision')

if (!existsSync(source) || !existsSync(stamp) || readFileSync(stamp, 'utf8') !== revision) {
  rmSync(source, { recursive: true, force: true })
  mkdirSync(source, { recursive: true })
  unpack(revision, source)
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
