import { describe, expect, it, vi } from 'vitest'
import { runWorker } from '@/lib/runWorker'

/** Worker simulé : répond `input * 2` au prochain tour, sauf s'il a été terminé. */
class FakeWorker {
  onmessage: ((e: MessageEvent<number>) => void) | null = null
  onerror: ((e: ErrorEvent) => void) | null = null
  terminated = false
  terminate = vi.fn(() => (this.terminated = true))
  postMessage(input: number) {
    setTimeout(() => {
      if (!this.terminated) this.onmessage?.({ data: input * 2 } as MessageEvent<number>)
    })
  }
}

describe('runWorker', () => {
  it('rend la réponse du worker puis le termine', async () => {
    const worker = new FakeWorker()
    await expect(runWorker(() => worker as unknown as Worker, 21)).resolves.toBe(42)
    expect(worker.terminate).toHaveBeenCalled()
  })

  it('termine le worker et rejette à l’annulation', async () => {
    const worker = new FakeWorker()
    const controller = new AbortController()
    const result = runWorker(() => worker as unknown as Worker, 1, controller.signal)
    controller.abort()
    await expect(result).rejects.toMatchObject({ name: 'AbortError' })
    expect(worker.terminate).toHaveBeenCalled()
  })

  it('ne crée pas de worker si le signal est déjà annulé', async () => {
    const create = vi.fn()
    const controller = new AbortController()
    controller.abort()
    await expect(runWorker(create, 1, controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    })
    expect(create).not.toHaveBeenCalled()
  })
})
