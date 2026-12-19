/**
 * Étape A sans clic, traits candidats et suites régulières : positions des traits à partir des
 * courses de contraste, puis suites de traits à pas constant.
 */

/** Largeur maximale d'un trait : au-delà, deux bords voisins sont deux traits distincts. */
const MERGE_DISTANCE = 5
/** Écart relatif de course sous lequel deux positions voisines forment le même trait. */
const RUN_SIMILARITY = 0.3
/** Part de la course la plus longue d'un groupe au-dessus de laquelle une position fait son centre. */
const CORE_RATIO = 0.9
/** Écart toléré à la position attendue, en part du pas de la grille. */
const STEP_TOLERANCE = 0.15
/** Taille de case minimale : en dessous, c'est un motif décoratif plutôt qu'une grille lisible. */
export const MIN_STEP = 9
/** Nombre de suites candidates gardées par axe. */
const MAX_CHAINS = 40

/**
 * Positions des traits : positions au-dessus du seuil, regroupées si le groupe reste plus étroit
 * que MERGE_DISTANCE et si leurs courses sont de longueur proche (les deux bords d'un trait épais). Un cadre
 * plus long collé au bord de la grille, ou un chiffre collé à un trait, forme un groupe à part.
 */
export function linePositions(profile: Float32Array, minRun: number): number[] {
  const groups: { positions: number[]; run: number }[] = []
  for (let p = 0; p < profile.length; p++) {
    if (profile[p] < minRun) continue
    const near = groups.filter(
      (g) =>
        p - g.positions[0] <= MERGE_DISTANCE &&
        Math.abs(profile[p] - g.run) <= RUN_SIMILARITY * Math.max(profile[p], g.run),
    )
    const group = near[near.length - 1]
    if (group) {
      group.positions.push(p)
      group.run = Math.max(group.run, profile[p])
    } else {
      groups.push({ positions: [p], run: profile[p] })
    }
  }
  // Centre du coeur du groupe : un bord voisin plus faible (bandeau, chiffre) ne le décale pas
  return groups
    .map((g) => {
      const core = g.positions.filter((p) => profile[p] >= g.run * CORE_RATIO)
      return core.reduce((x, y) => x + y, 0) / core.length + 0.5
    })
    .sort((x, y) => x - y)
}

/**
 * Suites de traits à pas régulier, de la plus longue à la plus courte. Chaque paire de traits
 * propose un pas ; la suite s'étend vers la droite en suivant les positions réelles (dérive
 * tolérée, par exemple autour des traits épais toutes les 5 cases).
 */
export function regularChains(lines: number[], minStep = MIN_STEP): number[][] {
  const chains = new Map<string, number[]>()
  for (let i = 0; i < lines.length; i++) {
    for (let j = i + 1; j < lines.length; j++) {
      const step = lines[j] - lines[i]
      if (step < minStep) continue
      const chain = [lines[i], lines[j]]
      extendChain(chain, lines, 1)
      extendChain(chain, lines, -1)
      if (chain.length < 3) continue
      const key = `${chain[0]}:${chain[chain.length - 1]}:${chain.length}`
      if (!chains.has(key)) chains.set(key, chain)
    }
  }
  return [...chains.values()].sort((a, b) => b.length - a.length).slice(0, MAX_CHAINS)
}

/**
 * Prolonge une suite vers la droite (direction 1) ou la gauche (-1) avec le trait le plus proche
 * de la position attendue. Le pas est la moyenne de la suite déjà construite, plus stable que
 * celui de la première paire (dérive autour des traits épais toutes les 5 cases).
 */
function extendChain(chain: number[], lines: number[], direction: 1 | -1): void {
  for (;;) {
    const mean = (chain[chain.length - 1] - chain[0]) / (chain.length - 1)
    const tolerance = Math.max(2, mean * STEP_TOLERANCE)
    const end = direction === 1 ? chain[chain.length - 1] : chain[0]
    const expected = end + direction * mean
    let found: number | null = null
    for (const line of lines) {
      const error = Math.abs(line - expected)
      if (error <= tolerance && (found === null || error < Math.abs(found - expected))) found = line
    }
    if (found === null) return
    if (direction === 1) chain.push(found)
    else chain.unshift(found)
  }
}
