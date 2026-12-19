import { useEffect } from 'react'
import { formatDuration } from '@/lib/library'
import { useGameStore } from '@/store/gameStore'

/**
 * Démarre / arrête le chrono selon le statut de jeu.
 * Appelle tick() toutes les secondes quand status === 'playing'.
 */
export function useTimer() {
  const status = useGameStore((s) => s.status)
  const elapsedSeconds = useGameStore((s) => s.elapsedSeconds)
  const tick = useGameStore((s) => s.tick)

  useEffect(() => {
    if (status !== 'playing') return
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [status, tick])

  return { elapsedSeconds, formatted: formatDuration(elapsedSeconds) }
}
