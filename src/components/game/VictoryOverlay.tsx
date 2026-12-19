import { useState, type CSSProperties } from 'react'
import Button from '@/components/ui/Button'
import { useTranslation } from '@/i18n/useTranslation'

interface VictoryOverlayProps {
  cheated: boolean
  /** Temps de résolution, déjà formaté (mm:ss). */
  time: string
}

const CONFETTI_COLORS = ['#f97316', '#facc15', '#34d399', '#60a5fa', '#f472b6', '#a78bfa']
const BURST_COUNT = 70
const RAIN_COUNT = 40

type Shape = 'rect' | 'circle' | 'streamer'

interface Confetto {
  color: string
  shape: Shape
  size: number
  delay: number
  duration: number
  /** Gerbe : point atteint depuis le centre ; pluie : position et dérive. */
  x: number
  y: number
  spin: number
}

const pick = <T,>(items: T[]) => items[Math.floor(Math.random() * items.length)]

function makeConfetto(burst: boolean): Confetto {
  const angle = Math.random() * Math.PI * 2
  const distance = 80 + Math.random() * 220
  return {
    color: pick(CONFETTI_COLORS),
    shape: pick<Shape>(['rect', 'rect', 'circle', 'streamer']),
    size: 6 + Math.random() * 7,
    delay: burst ? Math.random() * 0.15 : 0.4 + Math.random() * 1.2,
    duration: burst ? 1.8 + Math.random() * 1.2 : 2 + Math.random() * 1.5,
    x: burst ? Math.cos(angle) * distance : Math.random() * 100,
    y: burst ? Math.sin(angle) * distance - 80 : -30 + Math.random() * 60,
    spin: -360 + Math.random() * 720,
  }
}

function confettoStyle(c: Confetto, burst: boolean): CSSProperties {
  const shape: CSSProperties =
    c.shape === 'circle'
      ? { width: c.size, height: c.size, borderRadius: '9999px' }
      : c.shape === 'streamer'
        ? { width: c.size * 0.35, height: c.size * 2.2, borderRadius: 2 }
        : { width: c.size, height: c.size * 0.6, borderRadius: 2 }
  const motion = burst
    ? { left: '50%', top: '45%', '--dx': `${c.x}px`, '--dy': `${c.y}px`, '--spin': `${c.spin}deg` }
    : { left: `${c.x}%`, top: 0, '--drift': `${c.y}px` }
  return {
    ...shape,
    ...motion,
    backgroundColor: c.color,
    animationDelay: `${c.delay}s`,
    animationDuration: `${c.duration}s`,
  } as CSSProperties
}

/**
 * Carte de victoire : gerbe de confettis, emoji qui danse, temps de résolution. Ne se ferme que
 * par son bouton : sur téléphone, le clic qui suit le toucher gagnant tombe sur le fond.
 */
export default function VictoryOverlay({ cheated, time }: VictoryOverlayProps) {
  const t = useTranslation()
  const [visible, setVisible] = useState(true)
  const [burst] = useState(() => Array.from({ length: BURST_COUNT }, () => makeConfetto(true)))
  const [rain] = useState(() => Array.from({ length: RAIN_COUNT }, () => makeConfetto(false)))

  if (!visible) return null
  const close = () => setVisible(false)

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-surface/60 backdrop-blur-sm animate-victory-fade"
      role="dialog"
      aria-modal="true"
      aria-labelledby="victory-title"
    >
      {!cheated && (
        <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
          {burst.map((c, i) => (
            <div
              key={`b${i}`}
              className="absolute animate-confetti-burst"
              style={confettoStyle(c, true)}
            />
          ))}
          {rain.map((c, i) => (
            <div
              key={`r${i}`}
              className="absolute animate-confetti"
              style={confettoStyle(c, false)}
            />
          ))}
        </div>
      )}

      <div className="relative flex flex-col items-center gap-3 w-full max-w-xs px-6 pt-4 pb-6 rounded-3xl bg-surface-card border-2 border-primary-300 shadow-2xl text-center animate-victory-pop">
        <div className="relative flex items-center justify-center w-32 h-32 -mt-16">
          {!cheated && <div className="victory-rays absolute inset-0 rounded-full" />}
          <div className="relative flex items-center justify-center w-20 h-20 rounded-full bg-primary-100 border-4 border-surface-card shadow-lg text-5xl animate-victory-wiggle">
            <span aria-hidden="true">{cheated ? '🙈' : '🎉'}</span>
          </div>
        </div>

        <h2
          id="victory-title"
          className={[
            'text-4xl font-black tracking-tight',
            cheated
              ? 'text-status-error'
              : 'bg-gradient-to-r from-primary-400 via-primary-500 to-primary-700 bg-clip-text text-transparent',
          ].join(' ')}
        >
          {cheated ? t.game.cheater : t.game.bravo}
        </h2>
        <p className="text-txt-secondary">{cheated ? t.game.cheatedText : t.game.victoryText}</p>
        {!cheated && (
          <p className="px-4 py-1 rounded-full bg-primary-50 text-primary-700 font-semibold">
            ⏱ {t.game.solvedIn.replace('{time}', time)}
          </p>
        )}
        <Button onClick={close} className="w-full mt-2 rounded-full">
          {t.game.continue}
        </Button>
      </div>
    </div>
  )
}
