import BackButton from '@/components/ui/BackButton'
import LibraryCard from '@/components/library/LibraryCard'
import { useLibraryPlay } from '@/hooks/useLibrary'
import { useTranslation } from '@/i18n/useTranslation'
import { useLibraryStore } from '@/store/libraryStore'

interface LibraryPageProps {
  onBack: () => void
  /** Appelé une fois la partie chargée. */
  onPlay: () => void
}

/** Picrossothèque : les picross créés depuis des photos, à rejouer. */
export default function LibraryPage({ onBack, onPlay }: LibraryPageProps) {
  const t = useTranslation()
  const entries = useLibraryStore((s) => s.entries)
  const remove = useLibraryStore((s) => s.remove)
  const { playEntry } = useLibraryPlay()

  return (
    <main className="flex flex-col items-center gap-6 py-6 px-4 min-h-svh">
      <div className="w-full max-w-sm flex flex-col gap-4">
        <BackButton onClick={onBack} label={t.common.back} />
        <h1 className="text-2xl font-bold text-txt">📚 {t.library.title}</h1>
        {entries.length === 0 ? (
          <p className="text-sm text-txt-tertiary">{t.library.empty}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {entries.map((entry) => (
              <LibraryCard
                key={entry.id}
                entry={entry}
                onPlay={() => {
                  playEntry(entry)
                  onPlay()
                }}
                onRemove={() => {
                  if (window.confirm(t.library.confirmRemove)) remove(entry.id)
                }}
              />
            ))}
          </ul>
        )}
      </div>
    </main>
  )
}
