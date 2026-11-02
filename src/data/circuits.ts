import raw from './circuits.json'
import type { Circuit } from './types'

export const circuits = raw as Circuit[]

/** Repeatable pseudo-random numbers from a string seed (FNV-1a + xorshift). */
export function rng(seed: string) {
  let h = 2166136261
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    return ((h ^= h >>> 16) >>> 0) / 4294967296
  }
}
