import type { DrawSettings } from '@/lib/photo/drawing'
import { useTranslation } from '@/i18n/useTranslation'

interface DrawingControlsProps {
  gridSize: number
  settings: DrawSettings
  onGridSize: (size: number) => void
  onChange: (settings: DrawSettings) => void
}

/**
 * Réglages du dessin. Le curseur de remplissage va toujours de « peu » à « beaucoup » de cases
 * remplies : selon qu'on remplit les cases sombres ou claires, il monte ou descend le seuil.
 */
export default function DrawingControls({
  gridSize,
  settings,
  onGridSize,
  onChange,
}: DrawingControlsProps) {
  const t = useTranslation()
  const fill = settings.fillDark ? settings.threshold : 1 - settings.threshold

  return (
    <div className="flex flex-col gap-3 w-full">
      <label className="flex flex-col gap-1 text-sm text-txt-secondary">
        <span>
          {t.photoToPuzzle.chooseSize} :{' '}
          <span className="font-medium">
            {gridSize}×{gridSize}
          </span>
        </span>
        <input
          type="range"
          min={5}
          max={20}
          value={gridSize}
          onChange={(e) => onGridSize(Number(e.target.value))}
          className="accent-primary-500"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm text-txt-secondary">
        {t.photoToPuzzle.fill}
        <input
          type="range"
          min={0.02}
          max={0.98}
          step={0.01}
          value={fill}
          onChange={(e) => {
            const value = Number(e.target.value)
            onChange({ ...settings, threshold: settings.fillDark ? value : 1 - value })
          }}
          className="accent-primary-500"
        />
      </label>
      <label className="flex items-center gap-2 text-sm text-txt-secondary">
        <input
          type="checkbox"
          checked={!settings.fillDark}
          onChange={() => onChange({ ...settings, fillDark: !settings.fillDark })}
          className="accent-primary-500"
        />
        {t.photoToPuzzle.invert}
      </label>
      <label className="flex items-center gap-2 text-sm text-txt-secondary">
        <input
          type="checkbox"
          checked={settings.clean}
          onChange={() => onChange({ ...settings, clean: !settings.clean })}
          className="accent-primary-500"
        />
        {t.photoToPuzzle.clean}
      </label>
    </div>
  )
}
