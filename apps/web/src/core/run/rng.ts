/** WELL512, the random number generator of the game. A copy of `Well512` and `draws` from crates/rng in oakentower-rs. */
export class Rng {
  private constructor(private words: Uint32Array, private at: number) {}
  static seeded(seed: number) {
    let word = seed >>> 0
    return new Rng(Uint32Array.from({ length: 16 }, () => word = (Math.imul(word, 0x343fd) + 0x269ec3 >>> 0) >>> 16), 0)
  }
  /** A copy that goes on from here, so that a state can be kept. */
  copy() { return new Rng(this.words.slice(), this.at) }
  next() {
    const { words, at } = this
    const [x, y, z] = [words[at], words[at + 13 & 15], words[at + 9 & 15]]
    const a = (x << 1 ^ y) << 15 ^ y ^ x
    const b = z ^ z >>> 11
    const c = a ^ b
    words[at] = c
    this.at = at + 15 & 15
    const last = words[this.at]
    words[this.at] = last ^ ((b << 10 ^ a) << 16 ^ last) << 2 ^ c << 5 & 0xda442d24 ^ c ^ a
    // The array keeps 32 bits without a sign.
    return words[this.at]
  }
  /** A whole number between both bounds. Takes two words, like in the game. */
  inclusive(from: number, to: number) {
    const size = to - from + 1
    const low = this.next()
    const high = this.next() & 0x7fffffff
    return from + (high % size * (2 ** 32 % size) + low % size) % size
  }
  /** From 0 up to 1. */
  unit() { return this.next() / 2 ** 32 }
  pick<T>(list: readonly T[]) { return list[this.inclusive(0, list.length - 1)] }
}
export const maxSeed = 2 ** 32 - 1
export const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]
