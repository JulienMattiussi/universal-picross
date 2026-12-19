import { useI18nStore } from '@/i18n/i18nStore'
import { useTranslation } from '@/i18n/useTranslation'

/** Durée d'un calcul, en secondes au format de la langue (« en 0,4 s »). */
export default function Duration({ ms }: { ms: number }) {
  const t = useTranslation()
  const locale = useI18nStore((s) => s.locale)
  const seconds = (ms / 1000).toLocaleString(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })
  return <span className="text-txt-muted">({t.recognition.duration.replace('{s}', seconds)})</span>
}
