import type { ButtonHTMLAttributes, ReactNode } from 'react'

interface CaptureTileProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: string
  title: string
  hint: string
  /** Mise en avant (image glissée au-dessus). */
  active?: boolean
  /** Remplace l'icône, le titre et l'indication (chargement en cours). */
  children?: ReactNode
}

/** Grande tuile d'une source d'image : les deux sources (fichier, caméra) ont le même poids. */
export default function CaptureTile({
  icon,
  title,
  hint,
  active = false,
  children,
  className = '',
  ...props
}: CaptureTileProps) {
  return (
    <button
      type="button"
      className={[
        'flex flex-col items-center justify-center gap-2 w-full min-h-44 p-6 rounded-xl border-2 border-dashed text-center transition-colors cursor-pointer disabled:cursor-default disabled:opacity-60',
        active
          ? 'border-primary-400 bg-primary-50'
          : 'border-brd-strong bg-surface-card hover:border-primary-300 hover:bg-primary-50',
        className,
      ].join(' ')}
      {...props}
    >
      {children ?? (
        <>
          <span className="text-4xl" aria-hidden="true">
            {icon}
          </span>
          <span className="font-semibold text-txt">{title}</span>
          <span className="text-sm text-txt-tertiary">{hint}</span>
        </>
      )}
    </button>
  )
}
