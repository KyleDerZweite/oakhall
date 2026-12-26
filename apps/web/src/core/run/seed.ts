export const maxSeed = 2 ** 32 - 1
export const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]
