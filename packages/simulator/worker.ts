import init, { Simulator } from './generated/oakentower_wasm.js'

async function load() {
  const [response] = await Promise.all([fetch(new URL('./generated/bundle.json', import.meta.url)), init()])
  if (!response.ok) throw new Error('The catalog of the simulator could not be loaded.')
  return new Simulator(await response.text())
}
const ready = load()
// Every call reports the reason, so it needs no handler here.
ready.catch(() => {})

addEventListener('message', async ({ data: { id, entry, request } }: MessageEvent<{ id: number; entry: string; request: string }>) => {
  try {
    postMessage({ id, result: (await ready).call(entry, request) })
  } catch (error) {
    postMessage({ id, error: error instanceof Error ? error.message : String(error) })
  }
})
