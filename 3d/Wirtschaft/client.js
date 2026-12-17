// Bundle the worker as source so opening the private game via file:// also works.
export function economyClient() {
  const url = URL.createObjectURL(new Blob([__AV_WORKER__], { type: 'text/javascript' }))
  const worker = new Worker(url),
    pending = new Map()
  let seq = 0,
    dead = false
  const stop = (error = new Error('Simulation beendet')) => {
    dead = true
    worker.terminate()
    URL.revokeObjectURL(url)
    for (const p of pending.values()) p.reject(error)
    pending.clear()
  }
  worker.onerror = (e) => stop(new Error(e.message || 'Wirtschaft konnte nicht starten'))
  worker.onmessage = ({ data: { token, result, error } }) => {
    const p = pending.get(token)
    if (!p) return
    pending.delete(token)
    if (error) p.reject(Error(error))
    else p.resolve(result)
  }
  function request(op, options = {}) {
    return new Promise((resolve, reject) => {
      if (dead) return reject(new Error('Simulation inaktiv'))
      const token = ++seq
      pending.set(token, { resolve, reject })
      worker.postMessage({ ...options, op, token })
    })
  }
  return { request, stop }
}
