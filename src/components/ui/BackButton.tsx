interface BackButtonProps {
  onClick: () => void
  /** Texte affiché à côté de la flèche ; sans lui, la flèche seule (le texte sert alors d'étiquette). */
  label: string
  iconOnly?: boolean
}

/** Bouton de retour bien visible : flèche dans un cadre, avec ou sans texte. */
export default function BackButton({ onClick, label, iconOnly = false }: BackButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={iconOnly ? label : undefined}
      className={[
        'inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-brd-strong',
        'bg-surface-card font-medium text-txt-secondary transition-colors',
        'hover:border-primary-400 hover:text-txt active:bg-primary-100',
        iconOnly ? 'h-9 w-9 justify-center' : 'px-3 py-1.5 text-sm',
      ].join(' ')}
    >
      <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden="true">
        <path
          d="M12.5 4.5 7 10l5.5 5.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {!iconOnly && label}
    </button>
  )
}
