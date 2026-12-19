/**
 * Lance un calcul dans un Web Worker jetable : envoie `input`, rend la première réponse, puis
 * termine le worker. L'annulation par `signal` le termine immédiatement (rejet `AbortError`).
 * `createWorker` doit contenir le `new Worker(new URL('./x.ts', import.meta.url))` littéral :
 * c'est à ce motif que Vite reconnaît le worker à empaqueter.
 */
export function runWorker<Input, Output>(
  createWorker: () => Worker,
  input: Input,
  signal?: AbortSignal,
): Promise<Output> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'))
      return
    }
    const worker = createWorker()

    const cleanup = () => {
      worker.terminate()
      signal?.removeEventListener('abort', onAbort)
    }
    const onAbort = () => {
      cleanup()
      reject(new DOMException('Aborted', 'AbortError'))
    }
    signal?.addEventListener('abort', onAbort)

    worker.onmessage = (e: MessageEvent<Output>) => {
      cleanup()
      resolve(e.data)
    }
    worker.onerror = (e) => {
      cleanup()
      reject(new Error(e.message))
    }
    worker.postMessage(input)
  })
}
