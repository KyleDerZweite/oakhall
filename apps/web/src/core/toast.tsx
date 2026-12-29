import { useEffect, useState } from 'react'
import { X } from 'lucide-react'

type Message = { text: string; undo: () => void }
let show: (message: Message | null) => void = () => {}
/** Says that something was discarded and offers to bring it back. Everything else reports next to its control. */
export const toast = (text: string, undo: () => void) => show({ text, undo })
/** For pages whose undo no longer works, for example after a change of settings. */
export const dismiss = () => show(null)

export function Toast() {
  const [message, set] = useState<Message | null>(null)
  const [held, hold] = useState(false)
  useEffect(() => { show = next => { hold(false); set(next) }; return () => { show = () => {} } }, [])
  // Stays while the reader points at it or has the focus in it.
  useEffect(() => {
    if (!message || held) return
    const timer = setTimeout(() => set(null), 8000)
    return () => clearTimeout(timer)
  }, [message, held])
  return <div className="toast-place" role="status">{message && <div className="toast" onPointerEnter={event => event.pointerType === 'mouse' && hold(true)} onPointerLeave={() => hold(false)} onFocus={() => hold(true)} onBlur={() => hold(false)}>
    <span>{message.text}</span><button type="button" className="quiet" onClick={() => { message.undo(); set(null) }}>Undo</button><button type="button" className="quiet" aria-label="Close message" onClick={() => set(null)}><X /></button></div>}</div>
}
