/** Petite grille orange de 3 × 3 cases : la couleur du tracé de la grille trouvée. */
export default function GridIcon() {
  return (
    <svg
      viewBox="0 0 18 18"
      className="inline-block h-[1.1em] w-[1.1em] align-[-0.15em] text-primary-500"
      aria-hidden="true"
    >
      <path
        d="M1 1h16v16H1zM6.33 1v16M11.67 1v16M1 6.33h16M1 11.67h16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
      />
    </svg>
  )
}

/** Un texte traduit où `{icon}` marque la place de l'icône. */
export function TextWithGridIcon({ text }: { text: string }) {
  const [before, after = ''] = text.split('{icon}')
  return (
    <>
      {before}
      <GridIcon />
      {after}
    </>
  )
}
