interface HomeActionProps {
  icon: string
  title: string
  description: string
  /** Petite mention à côté du titre (ex. « WIP »). */
  badge?: string
  onClick: () => void
}

/** Grand bouton d'action de la page d'accueil. */
export default function HomeAction({ icon, title, description, badge, onClick }: HomeActionProps) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-4 p-5 bg-surface-card rounded-xl border border-brd shadow-sm hover:border-primary-300 hover:shadow-md transition-all cursor-pointer text-left"
    >
      <span className="text-3xl">{icon}</span>
      <div>
        <span className="font-semibold text-txt block">
          {title}
          {badge && <span className="ml-2 text-xs font-normal text-txt-muted">{badge}</span>}
        </span>
        <span className="text-sm text-txt-tertiary">{description}</span>
      </div>
    </button>
  )
}
