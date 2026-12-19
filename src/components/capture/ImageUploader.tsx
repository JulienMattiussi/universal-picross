import { useRef, useState } from 'react'
import CaptureTile from '@/components/capture/CaptureTile'
import Spinner from '@/components/ui/Spinner'
import { useTranslation } from '@/i18n/useTranslation'

interface ImageUploaderProps {
  onImage: (imageData: ImageData) => void
}

export default function ImageUploader({ onImage }: ImageUploaderProps) {
  const t = useTranslation()
  const inputRef = useRef<HTMLInputElement>(null)
  const [loading, setLoading] = useState(false)
  const [dragOver, setDragOver] = useState(false)

  const processFile = (file: File) => {
    if (!file.type.startsWith('image/')) return
    setLoading(true)
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = img.naturalWidth
      canvas.height = img.naturalHeight
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(img, 0, 0)
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
      URL.revokeObjectURL(url)
      setLoading(false)
      onImage(imageData)
    }
    img.onerror = () => setLoading(false)
    img.src = url
  }

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) processFile(file)
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    const file = e.dataTransfer.files[0]
    if (file) processFile(file)
  }

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleChange}
      />
      <CaptureTile
        icon="📂"
        title={t.home.openImage}
        hint={`${t.uploader.dropOrClick} ${t.uploader.clickToChoose} (${t.uploader.acceptedFormats})`}
        active={dragOver}
        disabled={loading}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setDragOver(true)
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
      >
        {loading ? (
          <>
            <Spinner />
            <span className="text-sm text-txt-tertiary">{t.uploader.processing}</span>
          </>
        ) : undefined}
      </CaptureTile>
    </>
  )
}
