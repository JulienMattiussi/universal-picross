import Button from '@/components/ui/Button'
import { formatDuration, type LibraryEntry, type LibraryStatus } from '@/lib/library'
import { useTranslation } from '@/i18n/useTranslation'

interface LibraryCardProps {
  entry: LibraryEntry
  onPlay: () => void
  onRemove: () => void
}

const STATUS_CLASSES: Record<LibraryStatus, string> = {
  solved: 'bg-primary-100 text-primary-700',
  cheated: 'bg-surface-tertiary text-status-error',
  unsolved: 'bg-surface-tertiary text-txt-tertiary',
}

export default function LibraryCard({ entry, onPlay, onRemove }: LibraryCardProps) {
  const t = useTranslation()
  const { puzzle } = entry
  const status: Record<LibraryStatus, string> = {
    solved: `✓ ${t.library.statusSolved}`,
    cheated: `🙈 ${t.library.statusCheated}`,
    unsolved: t.library.statusUnsolved,
  }

  return (
    <li className="flex gap-3 p-3 bg-surface-card rounded-xl border border-brd shadow-sm">
      {entry.thumbnail ? (
        <img
          src={entry.thumbnail}
          alt=""
          className="w-20 h-20 shrink-0 rounded-lg object-cover bg-surface-tertiary"
        />
      ) : (
        <div className="w-20 h-20 shrink-0 rounded-lg bg-surface-tertiary" />
      )}
      <div className="flex flex-col gap-1 min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-semibold text-txt">
            {puzzle.cols}×{puzzle.rows}
          </span>
          <span className="text-xs text-txt-muted">
            {new Date(entry.createdAt).toLocaleDateString()}
          </span>
        </div>
        <span className="text-xs text-txt-tertiary">
          {entry.source === 'grid' ? `📷 ${t.library.sourceGrid}` : `🖼️ ${t.library.sourceSubject}`}
        </span>
        <span
          className={`self-start px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_CLASSES[entry.status]}`}
        >
          {status[entry.status]}
        </span>
        <span className="text-xs text-txt-tertiary">
          {entry.bestSeconds !== null &&
            `⏱ ${t.library.bestTime.replace('{time}', formatDuration(entry.bestSeconds))} · `}
          {t.library.plays.replace('{count}', String(entry.plays))}
        </span>
        <div className="flex gap-2 mt-1">
          <Button size="sm" onClick={onPlay} className="flex-1">
            {t.library.play}
          </Button>
          <Button size="sm" variant="ghost" onClick={onRemove} aria-label={t.library.remove}>
            🗑️
          </Button>
        </div>
      </div>
    </li>
  )
}
