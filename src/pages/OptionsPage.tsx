import BackButton from '@/components/ui/BackButton'
import { useI18nStore } from '@/i18n/i18nStore'
import { useTranslation } from '@/i18n/useTranslation'
import { LOCALES } from '@/i18n/types'
import type { Locale } from '@/i18n/types'
import { useSettingsStore } from '@/store/settingsStore'

interface OptionsPageProps {
  onBack: () => void
}

export default function OptionsPage({ onBack }: OptionsPageProps) {
  const t = useTranslation()
  const { locale, setLocale } = useI18nStore()
  const { darkMode, setDarkMode } = useSettingsStore()
  return (
    <main className="flex flex-col items-center gap-8 py-8 px-4 min-h-svh">
      <div className="w-full max-w-sm">
        <BackButton onClick={onBack} label={t.common.back} />
      </div>

      <header className="text-center">
        <h1 className="text-2xl font-bold text-txt">{t.options.title}</h1>
      </header>

      <div className="w-full max-w-sm flex flex-col gap-4">
        {/* Langue */}
        <div className="flex flex-col gap-3 p-4 bg-surface-card rounded-xl border border-brd shadow-sm">
          <label className="text-sm font-medium text-txt-secondary">{t.options.language}</label>
          <select
            className="w-full px-3 py-2 rounded-lg border border-brd-strong bg-surface-card text-txt-secondary text-sm cursor-pointer"
            value={locale}
            onChange={(e) => setLocale(e.target.value as Locale)}
          >
            {LOCALES.map((l) => (
              <option key={l} value={l}>
                {t.languages[l]}
              </option>
            ))}
          </select>
        </div>

        {/* Mode sombre */}
        <div className="flex flex-col gap-3 p-4 bg-surface-card rounded-xl border border-brd shadow-sm">
          <div className="flex items-center justify-between">
            <label className="text-sm font-medium text-txt-secondary">{t.options.darkMode}</label>
            <button
              onClick={() => setDarkMode(!darkMode)}
              className={[
                'relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer',
                darkMode ? 'bg-primary-500' : 'bg-toggle-off',
              ].join(' ')}
            >
              <span
                className={[
                  'inline-block h-4 w-4 rounded-full bg-txt-inverse transition-transform',
                  darkMode ? 'translate-x-6' : 'translate-x-1',
                ].join(' ')}
              />
            </button>
          </div>
        </div>
      </div>
    </main>
  )
}
