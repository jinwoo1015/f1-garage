// DEMO DATA. Repeatable fake numbers per circuit; replace this module with API calls
// once the gold tables exist. Pages import only the functions below.
import circuitsJson from './circuits.json'
import { COMPOUNDS as COMPOUND_LIST, tyrePerf, type Conditions } from './tyre-model'
import { DRY, type Circuit, type Compound, type HistoricalStrategy, type SimulationResult, type Stint } from './types'

export const circuits = circuitsJson as Circuit[]

const LETTER: Record<Compound, string> = { SOFT: 'S', MEDIUM: 'M', HARD: 'H', INTERMEDIATE: 'I', WET: 'W' }
// Rough share of a race distance each compound lasts before it falls off.

export const signature = (compounds: Compound[]) => compounds.map((c) => LETTER[c]).join('-')

export function rng(seed: string) {
  let h = 2166136261
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    return ((h ^= h >>> 16) >>> 0) / 4294967296
  }
}

const CANDIDATES: Compound[][] = [
  ['MEDIUM', 'HARD'], ['HARD', 'MEDIUM'], ['SOFT', 'HARD'], ['SOFT', 'MEDIUM'],
  ['SOFT', 'MEDIUM', 'HARD'], ['MEDIUM', 'HARD', 'MEDIUM'], ['MEDIUM', 'HARD', 'SOFT'], ['SOFT', 'HARD', 'HARD'],
  ['SOFT', 'MEDIUM', 'MEDIUM', 'SOFT'],
]

const cache = new Map<string, { strategies: HistoricalStrategy[]; preferredStops: number }>()

/** Historical strategies at a circuit, most common first. */
export function historicalStrategies(circuit: Circuit) {
  const hit = cache.get(circuit.circuit_id)
  if (hit) return hit
  const r = rng(circuit.circuit_id)
  const preferredStops = r() < 0.55 ? 1 : 2
  const strategies = CANDIDATES.map((cs) => {
    const stops = cs.length - 1
    const fit = Math.exp(-((stops - preferredStops) ** 2))
    const starts = Math.round(6 + 90 * fit * (0.4 + r()))
    const podium_rate = Math.min(0.6, 0.04 + 0.32 * fit * (0.5 + r()))
    return {
      signature: signature(cs), stops, starts, podiums: Math.round(starts * podium_rate),
      podium_rate: Math.round(starts * podium_rate) / starts,
      typical_pit_laps: idealPitLaps(circuit.race_laps, stops, r() * 0.08 - 0.04),
    }
  }).sort((a, b) => b.starts - a.starts)
  const v = { strategies, preferredStops }
  cache.set(circuit.circuit_id, v)
  return v
}

export function idealPitLaps(laps: number, stops: number, shift = 0) {
  return Array.from({ length: stops }, (_, i) => Math.round(laps * ((i + 1) / (stops + 1) + shift * (i + 1))))
}

/** Turn compounds and pit laps into stint rows. Pit lap n ends a stint on lap n. */
export function buildStints(raceLaps: number, compounds: Compound[], pitLaps: number[]): Stint[] {
  const ends = [...pitLaps].sort((a, b) => a - b).concat(raceLaps)
  let start = 1
  return compounds.map((compound, i) => {
    const lap_end = Math.max(start, Math.min(raceLaps, ends[i] ?? raceLaps))
    const s = { stint_number: i + 1, compound, lap_start: start, lap_end }
    start = lap_end + 1
    return s
  })
}

export function simulate(circuit: Circuit, compounds: Compound[], pitLaps: number[],
  weather: Conditions = { track_temperature: 30, wetness: 0 }): SimulationResult {
  const { strategies } = historicalStrategies(circuit)
  const laps = circuit.race_laps
  const stops = compounds.length - 1
  const ideal = idealPitLaps(laps, stops)
  const notes: string[] = []

  // The two-dry-compound rule only applies if no intermediate or wet tyre is used.
  const usesWetTyres = compounds.some((c) => !DRY.includes(c))
  if (!usesWetTyres && new Set(compounds).size < 2) {
    return { valid: false, podium_probability: 0, closest: null, ideal_pit_laps: ideal,
      notes: ['A dry race requires at least two different dry compounds.'] }
  }

  const sig = signature(compounds)
  const closest = strategies.find((s) => s.signature === sig)
    ?? strategies.filter((s) => s.stops === stops).sort((a, b) => b.podium_rate - a.podium_rate)[0]
    ?? null
  if (closest && closest.signature !== sig) notes.push(`No team ran ${sig} here; compared with ${closest.signature}.`)
  let p = closest?.podium_rate ?? 0.05

  const sorted = [...pitLaps].sort((a, b) => a - b)
  sorted.forEach((lap, i) => {
    const off = Math.abs(lap - ideal[i]) / laps
    p *= Math.exp(-((off / 0.12) ** 2))
    if (off > 0.12) notes.push(`Stop ${i + 1} on lap ${lap} is far from the usual window (around lap ${ideal[i]}).`)
  })

  for (const s of buildStints(laps, compounds, sorted)) {
    const len = s.lap_end - s.lap_start + 1
    const over = len / laps - tyrePerf(s.compound, weather).life
    if (over > 0) {
      p *= Math.exp(-over * 8)
      notes.push(`Stint ${s.stint_number} asks ${len} laps of the ${s.compound.toLowerCase()}; expect heavy wear.`)
    }
  }

  // Weather: each stint pays for being on a slower tyre than the conditions call for.
  const fastest = Math.min(...COMPOUND_LIST.map((c) => tyrePerf(c, weather).pace))
  compounds.forEach((c, i) => {
    const lost = tyrePerf(c, weather).pace - fastest
    if (lost > 1) {
      p *= Math.exp(-lost / 2.5)
      notes.push(`Stint ${i + 1} on ${c.toLowerCase()}s loses ~${lost.toFixed(1)} s/lap in these conditions (fastest here: ${COMPOUND_LIST.reduce((x, y) => (tyrePerf(y, weather).pace < tyrePerf(x, weather).pace ? y : x)).toLowerCase()}).`)
    }
  })

  return { valid: true, podium_probability: Math.max(0, Math.min(0.95, p)), closest, ideal_pit_laps: ideal, notes }
}
