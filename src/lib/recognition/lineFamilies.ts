/**
 * Traits droits d'une image, même inclinés (photo de biais), par transformée de Hough.
 *
 * Deux familles : les traits « verticaux », écrits x = a + s (y - yc), et les traits
 * « horizontaux », écrits y = a + s (x - xc), avec une pente |s| <= MAX_SLOPE. Chaque pixel de
 * contour vote pour les traits qui passent par lui, mais seulement autour de la pente que donne
 * son gradient : un pixel n'appartient qu'à un trait d'orientation proche de son contour.
 */

/** Un trait d'une famille : position `a` sur l'axe médian, pente `s`, nombre de pixels portés. */
export interface FamilyLine {
  a: number
  s: number
  votes: number
}

export interface LineFamilies {
  /** Traits verticaux : x = a + s (y - yc). */
  vertical: FamilyLine[]
  /** Traits horizontaux : y = a + s (x - xc). */
  horizontal: FamilyLine[]
  xc: number
  yc: number
}

/** Pente maximale considérée (environ 27°). */
const MAX_SLOPE = 0.5
const SLOPE_STEP = 0.005
/** Écart de pente autour du gradient pour lequel un pixel vote. */
const VOTE_SPREAD = 0.06
/** Part des pixels les plus contrastés retenus comme contours. */
const EDGE_FRACTION = 0.12
/** Contraste de Sobel minimal d'un contour, même sur une image très peu contrastée. */
const MIN_EDGE = 30
/** Un trait doit réunir au moins cette part des votes du trait le plus long de sa famille. */
const MIN_VOTES_RATIO = 0.3
const MIN_VOTES = 30
/** Distance au trait (px) des pixels utilisés pour affiner sa position et sa pente. */
const REFINE_DISTANCE = 2

interface Edges {
  /** Coordonnées le long du trait (`along`) et à travers (`across`), pente estimée. */
  across: Float32Array
  along: Float32Array
  slope: Float32Array
  count: number
}

/** Zone de l'image (en pixels) à laquelle limiter la recherche des traits. */
export interface Box {
  x0: number
  y0: number
  x1: number
  y1: number
}

/** Gradient de Sobel ; rend les contours de chaque famille dans son propre repère. */
function familyEdges(lum: Float32Array, width: number, height: number, box: Box) {
  const gx = new Float32Array(width * height)
  const gy = new Float32Array(width * height)
  const mags: number[] = []
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x
      const tl = lum[i - width - 1]
      const t = lum[i - width]
      const tr = lum[i - width + 1]
      const l = lum[i - 1]
      const r = lum[i + 1]
      const bl = lum[i + width - 1]
      const b = lum[i + width]
      const br = lum[i + width + 1]
      gx[i] = tr + 2 * r + br - tl - 2 * l - bl
      gy[i] = bl + 2 * b + br - tl - 2 * t - tr
      if ((x + y) % 4 === 0) mags.push(Math.hypot(gx[i], gy[i]))
    }
  }
  mags.sort((p, q) => p - q)
  const threshold = Math.max(MIN_EDGE, mags[Math.floor(mags.length * (1 - EDGE_FRACTION))] ?? 0)

  const make = (): Edges & { push: (across: number, along: number, slope: number) => void } => {
    const cap = Math.ceil(width * height * EDGE_FRACTION * 1.5) + 16
    const e = {
      across: new Float32Array(cap),
      along: new Float32Array(cap),
      slope: new Float32Array(cap),
      count: 0,
      push(across: number, along: number, slope: number) {
        if (e.count >= cap) return
        e.across[e.count] = across
        e.along[e.count] = along
        e.slope[e.count] = slope
        e.count++
      },
    }
    return e
  }
  const vertical = make()
  const horizontal = make()
  for (let y = Math.max(1, box.y0); y < Math.min(height - 1, box.y1); y++) {
    for (let x = Math.max(1, box.x0); x < Math.min(width - 1, box.x1); x++) {
      const i = y * width + x
      const ax = Math.abs(gx[i])
      const ay = Math.abs(gy[i])
      if (Math.hypot(ax, ay) < threshold) continue
      // Trait vertical : gradient horizontal, pente dx/dy = -gy/gx
      if (ax > ay) {
        const s = -gy[i] / gx[i]
        if (Math.abs(s) <= MAX_SLOPE + VOTE_SPREAD) vertical.push(x, y, s)
      } else {
        const s = -gx[i] / gy[i]
        if (Math.abs(s) <= MAX_SLOPE + VOTE_SPREAD) horizontal.push(y, x, s)
      }
    }
  }
  return { vertical, horizontal }
}

/** Traits d'une famille : pics de l'accumulateur de Hough, puis ajustement aux pixels proches. */
function houghLines(edges: Edges, acrossSize: number, alongCenter: number): FamilyLine[] {
  const slopeBins = Math.round((2 * MAX_SLOPE) / SLOPE_STEP) + 1
  const margin = Math.ceil(MAX_SLOPE * Math.max(alongCenter, 1)) + 2
  const aBins = acrossSize + 2 * margin
  const acc = new Float32Array(slopeBins * aBins)
  const spread = Math.round(VOTE_SPREAD / SLOPE_STEP)
  for (let k = 0; k < edges.count; k++) {
    const center = Math.round((edges.slope[k] + MAX_SLOPE) / SLOPE_STEP)
    const dy = edges.along[k] - alongCenter
    for (let b = Math.max(0, center - spread); b <= Math.min(slopeBins - 1, center + spread); b++) {
      const s = b * SLOPE_STEP - MAX_SLOPE
      const a = Math.round(edges.across[k] - s * dy) + margin
      if (a >= 0 && a < aBins) acc[b * aBins + a] += 1
    }
  }
  // Lissage le long de `a` : les deux bords d'un trait épais forment un seul pic
  const smooth = new Float32Array(acc.length)
  const kernel = [1, 2, 3, 2, 1]
  for (let b = 0; b < slopeBins; b++) {
    for (let a = 2; a < aBins - 2; a++) {
      let sum = 0
      for (let d = -2; d <= 2; d++) sum += kernel[d + 2] * acc[b * aBins + a + d]
      smooth[b * aBins + a] = sum / 3
    }
  }
  let max = 0
  for (const v of smooth) if (v > max) max = v
  const minVotes = Math.max(MIN_VOTES, max * MIN_VOTES_RATIO)

  const peaks: { a: number; s: number; votes: number }[] = []
  for (let b = 0; b < slopeBins; b++) {
    for (let a = 0; a < aBins; a++) {
      const v = smooth[b * aBins + a]
      if (v < minVotes) continue
      let isMax = true
      for (let db = -6; db <= 6 && isMax; db++) {
        for (let da = -3; da <= 3; da++) {
          const bb = b + db
          const aa = a + da
          if ((db || da) && bb >= 0 && bb < slopeBins && aa >= 0 && aa < aBins) {
            const w = smooth[bb * aBins + aa]
            // Égalités : seul le premier pic du plateau est gardé
            if (w > v || (w === v && (db < 0 || (db === 0 && da < 0)))) {
              isMax = false
              break
            }
          }
        }
      }
      if (isMax) peaks.push({ a: a - margin, s: b * SLOPE_STEP - MAX_SLOPE, votes: v })
    }
  }
  return peaks.map((peak) => refine(edges, refine(edges, peak, alongCenter), alongCenter))
}

/** Moindres carrés sur les pixels de contour proches du trait : position et pente précises. */
function refine(edges: Edges, line: FamilyLine, alongCenter: number): FamilyLine {
  let n = 0
  let sx = 0
  let sy = 0
  let sxx = 0
  let sxy = 0
  for (let k = 0; k < edges.count; k++) {
    const t = edges.along[k] - alongCenter
    const predicted = line.a + line.s * t
    // Pas de tri par pente ici : partir de la pente arrondie de l'accumulateur favoriserait un
    // côté des croisements et biaiserait la pente (-0,005 sur un trait parfaitement vertical)
    if (Math.abs(edges.across[k] - predicted) > REFINE_DISTANCE) continue
    n++
    sx += t
    sy += edges.across[k]
    sxx += t * t
    sxy += t * edges.across[k]
  }
  const det = n * sxx - sx * sx
  if (n < 10 || det <= 1e-6) return line
  const s = (n * sxy - sx * sy) / det
  const a = (sy - s * sx) / n
  return { a, s, votes: line.votes }
}

/** Traits des deux familles, cherchés dans `box` (toute l'image par défaut). */
export function detectLineFamilies(
  lum: Float32Array,
  width: number,
  height: number,
  box: Box = { x0: 0, y0: 0, x1: width, y1: height },
): LineFamilies {
  const xc = width / 2
  const yc = height / 2
  const { vertical, horizontal } = familyEdges(lum, width, height, box)
  return {
    vertical: houghLines(vertical, width, yc),
    horizontal: houghLines(horizontal, height, xc),
    xc,
    yc,
  }
}
