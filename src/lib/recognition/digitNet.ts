/**
 * Étape C, classifieur de chiffres : un petit réseau de neurones à une couche cachée, écrit à la
 * main (pas de bibliothèque). Quelques dizaines de milliers de poids : une lecture prend quelques
 * microsecondes, sur téléphone aussi. Entraîné hors ligne (`make train-digits`), ses poids sont
 * livrés avec l'application (digitWeights.ts, sur 8 bits).
 */

export const DIGIT_CLASSES = 10

export interface DigitNet {
  inputs: number
  hidden: number
  /** Poids de la couche cachée, ligne par neurone (hidden × inputs). */
  w1: Float32Array
  b1: Float32Array
  /** Poids de sortie, ligne par classe (DIGIT_CLASSES × hidden). */
  w2: Float32Array
  b2: Float32Array
  /** Température appliquée aux sorties, réglée pour que les probabilités soient fiables. */
  temperature: number
}

/** Activations de la couche cachée (ReLU) et sorties brutes, avant softmax. */
export function forward(net: DigitNet, x: Float32Array) {
  const hidden = new Float32Array(net.hidden)
  for (let j = 0; j < net.hidden; j++) {
    let acc = net.b1[j]
    const row = j * net.inputs
    for (let i = 0; i < net.inputs; i++) acc += net.w1[row + i] * x[i]
    hidden[j] = acc > 0 ? acc : 0
  }
  const logits = new Float32Array(DIGIT_CLASSES)
  for (let k = 0; k < DIGIT_CLASSES; k++) {
    let acc = net.b2[k]
    const row = k * net.hidden
    for (let j = 0; j < net.hidden; j++) acc += net.w2[row + j] * hidden[j]
    logits[k] = acc
  }
  return { hidden, logits }
}

/** Log-softmax d'un vecteur de sorties divisées par `temperature`. */
export function logSoftmax(logits: Float32Array, temperature = 1): Float32Array {
  let max = -Infinity
  for (const v of logits) max = Math.max(max, v / temperature)
  let sum = 0
  for (const v of logits) sum += Math.exp(v / temperature - max)
  const lse = max + Math.log(sum)
  return Float32Array.from(logits, (v) => v / temperature - lse)
}

/** Log-probabilité de chaque chiffre (0 à 9). */
export function classifyDigit(net: DigitNet, features: Float32Array): Float32Array {
  return logSoftmax(forward(net, features).logits, net.temperature)
}

/** Tableau de poids sur 8 bits : valeur = octet signé × scale. */
export interface QuantizedTensor {
  scale: number
  /** Octets signés encodés en base64. */
  data: string
}

export interface EncodedDigitNet {
  inputs: number
  hidden: number
  temperature: number
  w1: QuantizedTensor
  b1: number[]
  w2: QuantizedTensor
  b2: number[]
}

function dequantize(t: QuantizedTensor): Float32Array {
  const bytes = Uint8Array.from(atob(t.data), (c) => c.charCodeAt(0))
  return Float32Array.from(new Int8Array(bytes.buffer), (v) => v * t.scale)
}

export function decodeDigitNet(e: EncodedDigitNet): DigitNet {
  return {
    inputs: e.inputs,
    hidden: e.hidden,
    temperature: e.temperature,
    w1: dequantize(e.w1),
    b1: Float32Array.from(e.b1),
    w2: dequantize(e.w2),
    b2: Float32Array.from(e.b2),
  }
}
