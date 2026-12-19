import { DIGIT_CLASSES, forward, logSoftmax, type DigitNet } from '@/lib/recognition/digitNet'
import { makeRng } from '../../helpers/simulateOcr'

/**
 * Entraînement du classifieur de chiffres (hors ligne, dans Node) : descente de gradient Adam
 * sur l'entropie croisée, puis réglage de la température sur des exemples mis de côté.
 */

export interface Sample {
  features: Float32Array
  label: number
}

export interface TrainOptions {
  hidden?: number
  epochs?: number
  learningRate?: number
  weightDecay?: number
  seed?: number
}

function initNet(inputs: number, hidden: number, rng: () => number): DigitNet {
  const gauss = () => Math.sqrt(-2 * Math.log(rng() + 1e-12)) * Math.cos(2 * Math.PI * rng())
  const he = (fanIn: number, n: number) =>
    Float32Array.from({ length: n }, () => gauss() * Math.sqrt(2 / fanIn))
  return {
    inputs,
    hidden,
    w1: he(inputs, hidden * inputs),
    b1: new Float32Array(hidden),
    w2: he(hidden, DIGIT_CLASSES * hidden),
    b2: new Float32Array(DIGIT_CLASSES),
    temperature: 1,
  }
}

export function trainNet(samples: Sample[], options: TrainOptions = {}): DigitNet {
  const { hidden = 64, epochs = 25, learningRate = 2e-3, weightDecay = 1e-4, seed = 1 } = options
  const rng = makeRng(seed)
  const inputs = samples[0].features.length
  const net = initNet(inputs, hidden, rng)
  const params = [net.w1, net.b1, net.w2, net.b2]
  const grads = params.map((p) => new Float32Array(p.length))
  const m = params.map((p) => new Float32Array(p.length))
  const v = params.map((p) => new Float32Array(p.length))
  const [b1, b2, eps, batch] = [0.9, 0.999, 1e-8, 32]
  let t = 0
  const order = samples.map((_, i) => i)
  for (let epoch = 0; epoch < epochs; epoch++) {
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1))
      ;[order[i], order[j]] = [order[j], order[i]]
    }
    for (let start = 0; start < order.length; start += batch) {
      for (const g of grads) g.fill(0)
      const end = Math.min(order.length, start + batch)
      for (let s = start; s < end; s++) {
        const { features: x, label } = samples[order[s]]
        const { hidden: hid, logits } = forward(net, x)
        const p = logSoftmax(logits).map(Math.exp)
        p[label] -= 1
        const dHidden = new Float32Array(hidden)
        for (let k = 0; k < DIGIT_CLASSES; k++) {
          grads[3][k] += p[k]
          const row = k * hidden
          for (let j = 0; j < hidden; j++) {
            grads[2][row + j] += p[k] * hid[j]
            dHidden[j] += p[k] * net.w2[row + j]
          }
        }
        for (let j = 0; j < hidden; j++) {
          if (hid[j] <= 0) continue
          grads[1][j] += dHidden[j]
          const row = j * inputs
          for (let i = 0; i < inputs; i++) grads[0][row + i] += dHidden[j] * x[i]
        }
      }
      t++
      const n = end - start
      params.forEach((p, k) => {
        const g = grads[k]
        for (let i = 0; i < p.length; i++) {
          const gi = g[i] / n + weightDecay * p[i]
          m[k][i] = b1 * m[k][i] + (1 - b1) * gi
          v[k][i] = b2 * v[k][i] + (1 - b2) * gi * gi
          const mh = m[k][i] / (1 - b1 ** t)
          const vh = v[k][i] / (1 - b2 ** t)
          p[i] -= (learningRate * mh) / (Math.sqrt(vh) + eps)
        }
      })
    }
  }
  return net
}

/** Log-vraisemblance moyenne des étiquettes sous une température donnée. */
function meanLogLikelihood(net: DigitNet, samples: Sample[], temperature: number) {
  let total = 0
  for (const s of samples)
    total += logSoftmax(forward(net, s.features).logits, temperature)[s.label]
  return total / samples.length
}

/** Température qui maximise la vraisemblance des exemples mis de côté (calibration). */
export function calibrate(net: DigitNet, heldOut: Sample[]): number {
  let best = 1
  let bestScore = -Infinity
  for (let temp = 0.5; temp <= 5; temp += 0.1) {
    const score = meanLogLikelihood(net, heldOut, temp)
    if (score > bestScore) [best, bestScore] = [temp, score]
  }
  return best
}
