import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import CameraCapture from '@/components/capture/CameraCapture'
import { useI18nStore } from '@/i18n/i18nStore'

describe('CameraCapture', () => {
  const stop = vi.fn()
  const stream = { getTracks: () => [{ stop }] } as unknown as MediaStream

  beforeEach(() => {
    useI18nStore.setState({ locale: 'fr' })
    stop.mockClear()
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  })
  afterEach(() => vi.restoreAllMocks())

  function withCamera(getUserMedia: () => Promise<MediaStream>) {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn(getUserMedia) },
    })
  }

  it('branche le flux de la caméra sur la vidéo affichée, et le coupe en quittant', async () => {
    withCamera(() => Promise.resolve(stream))
    const { container, unmount } = render(<CameraCapture onCapture={vi.fn()} />)
    await act(async () =>
      fireEvent.click(screen.getByRole('button', { name: /Prendre une photo/ })),
    )

    const video = container.querySelector('video')!
    expect(video.srcObject).toBe(stream)
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalled()

    unmount()
    expect(stop).toHaveBeenCalled()
  })

  it('prévient quand l’aperçu s’ouvre et se ferme', async () => {
    withCamera(() => Promise.resolve(stream))
    const onStreamingChange = vi.fn()
    render(<CameraCapture onCapture={vi.fn()} onStreamingChange={onStreamingChange} />)
    await act(async () =>
      fireEvent.click(screen.getByRole('button', { name: /Prendre une photo/ })),
    )
    expect(onStreamingChange).toHaveBeenLastCalledWith(true)
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(onStreamingChange).toHaveBeenLastCalledWith(false)
  })

  it('dit quand la caméra est inaccessible', async () => {
    withCamera(() => Promise.reject(new Error('NotAllowedError')))
    render(<CameraCapture onCapture={vi.fn()} />)
    await act(async () =>
      fireEvent.click(screen.getByRole('button', { name: /Prendre une photo/ })),
    )
    expect(screen.getByText(/Impossible d'accéder à la caméra/)).toBeInTheDocument()
  })
})
