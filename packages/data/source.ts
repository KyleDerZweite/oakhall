import { execFileSync } from 'node:child_process'
import { join, resolve } from 'node:path'

/** The commit of oakentower-rs that the simulator, its rules and the catalog come from. */
export const revision = 'f81e4a71c3879d30f3015729b1bfcc6572540f91'
const checkout = resolve(process.env.OAKENTOWER_RS ?? join(import.meta.dirname, '../../../oakentower-rs'))

/** Unpacks files of a commit into a directory. Ignores edits in the working tree. */
export function unpack(commit: string, target: string, paths: string[] = []) {
  const archive = execFileSync('git', ['-C', checkout, 'archive', commit, ...paths], { maxBuffer: 256 * 1024 * 1024 })
  execFileSync('tar', ['-xf', '-', '-C', target], { input: archive })
}
