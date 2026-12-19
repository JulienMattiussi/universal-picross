import { useCallback, useEffect, useRef, useState } from 'react'

interface UseCameraReturn {
  videoRef: React.RefObject<HTMLVideoElement | null>
  isStreaming: boolean
  /** L'accès à la caméra a échoué (refusé, absente, déjà utilisée). */
  failed: boolean
  startCamera: () => Promise<void>
  stopCamera: () => void
  captureFrame: () => ImageData | null
}

/**
 * Hook gérant l'accès à la caméra via getUserMedia. Le flux est branché sur la vidéo une fois
 * celle-ci affichée (elle n'existe qu'après le démarrage), et coupé quand le composant disparaît.
 */
export function useCamera(): UseCameraReturn {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [isStreaming, setIsStreaming] = useState(false)
  const [failed, setFailed] = useState(false)

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
    setIsStreaming(false)
  }, [])

  const startCamera = useCallback(async () => {
    setFailed(false)
    try {
      streamRef.current = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
      })
      setIsStreaming(true)
    } catch {
      setFailed(true)
    }
  }, [])

  useEffect(() => {
    const video = videoRef.current
    if (!isStreaming || !video || !streamRef.current) return
    video.srcObject = streamRef.current
    video.play().catch(() => setFailed(true))
  }, [isStreaming])

  // Libère la caméra en quittant l'écran, sinon elle reste allumée
  useEffect(() => () => streamRef.current?.getTracks().forEach((t) => t.stop()), [])

  const captureFrame = useCallback((): ImageData | null => {
    const video = videoRef.current
    // Tant que la vidéo n'a pas reçu sa première image, sa taille est nulle
    if (!video || !isStreaming || video.videoWidth === 0) return null

    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(video, 0, 0)
    return ctx.getImageData(0, 0, canvas.width, canvas.height)
  }, [isStreaming])

  return { videoRef, isStreaming, failed, startCamera, stopCamera, captureFrame }
}
