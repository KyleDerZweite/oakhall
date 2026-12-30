import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { join, resolve } from 'node:path'

/** The commit of oakentower-rs that the simulator, its rules and the catalog come from. */
export const revision = '5ef2175450879a2421db989274e1222a6d136c1c'
export const checkout = resolve(process.env.OAKENTOWER_RS ?? join(import.meta.dirname, '../../../oakentower-rs'))

/** Unpacks files of a commit into a directory. Ignores edits in the working tree. */
export function unpack(commit: string, target: string, paths: string[] = []) {
  const archive = execFileSync('git', ['-C', checkout, 'archive', commit, ...paths], { maxBuffer: 256 * 1024 * 1024 })
  execFileSync('tar', ['-xf', '-', '-C', target], { input: archive })
}

/** The pinned inputs to the simulator, independent of documentation and commit metadata. */
export function simulatorInputs(commit = revision) {
  const paths = ['apps', 'crates', 'data', 'GAME_VERSION', 'Cargo.toml', 'Cargo.lock', 'rust-toolchain.toml', '.cargo']
  const entries = execFileSync('git', ['-C', checkout, 'ls-tree', '-z', commit, '--', ...paths])
  return createHash('sha256').update(entries).digest('hex')
}
