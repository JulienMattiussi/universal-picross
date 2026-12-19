import { useState } from 'react'
import Button from '@/components/ui/Button'
import { useCamera } from '@/hooks/useCamera'
import { useTranslation } from '@/i18n/useTranslation'

interface CameraCaptureProps {
  onCapture: (imageData: ImageData) => void
}

export default function CameraCapture({ onCapture }: CameraCaptureProps) {
  const t = useTranslation()
  const { videoRef, isStreaming, failed, startCamera, stopCamera, captureFrame } = useCamera()
  const [captured, setCaptured] = useState(false)

  const handleCapture = () => {
    const frame = captureFrame()
    if (frame) {
      stopCamera()
      setCaptured(true)
      onCapture(frame)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {failed && <p className="text-sm text-status-error">{t.camera.error}</p>}

      {isStreaming ? (
        <>
          {/* Hauteur limitée : en portrait, l'aperçu pousserait les boutons hors de l'écran */}
          <video
            ref={videoRef}
            className="w-full max-h-[45svh] object-contain rounded-lg bg-black"
            playsInline
            muted
          />
          <div className="flex gap-2">
            <Button onClick={handleCapture} className="flex-1">
              {t.camera.capture}
            </Button>
            <Button variant="secondary" onClick={stopCamera}>
              {t.common.cancel}
            </Button>
          </div>
        </>
      ) : (
        <Button variant="secondary" onClick={startCamera} disabled={captured} className="w-full">
          {captured ? `${t.camera.photoTaken} ✓` : `📷 ${t.camera.takePhotoButton}`}
        </Button>
      )}
    </div>
  )
}
