// DEMO MODEL. Ranks strategies by running each one through many seeded mock races
// (different rival strategies, pace noise and stop times). Swap simulateRace for the
// fitted model once the warehouse lap tables exist; this module's outputs stay the same.
import { finishOrder, simulateRace } from './mock-race'
import { historicalStrategies, idealPitLaps } from './mock-simulator'
import type { Conditions } from './tyre-model'
import type { Circuit, Compound } from './types'

export const RUNS = 30
const LETTER_TO: Record<string, Compound> = { S: 'SOFT', M: 'MEDIUM', H: 'HARD', I: 'INTERMEDIATE', W: 'WET' }
const WET_PLANS = ['I-I', 'W-I', 'I-I-I']

export interface Outcome {
  signature: string; compounds: Compound[]; pitLaps: number[]; stops: number
  positions: number[] // finishing position in each run, 1-based
  avgPos: number; avgTime: number; win: number; podium: number; points: number
}

export function outcome(circuit: Circuit, myId: string, compounds: Compound[], pitLaps: number[], cond: Conditions, runs = RUNS): Outcome {
  const positions: number[] = []
  let time = 0
  for (let seed = 0; seed < runs; seed++) {
    const sim = simulateRace(circuit, myId, compounds, pitLaps, cond, seed)
    const order = finishOrder(sim)
    const i = order.findIndex((c) => c.driver.driver_id === myId)
    positions.push(i + 1); time += order[i].finishTime
  }
  const share = (k: number) => positions.filter((p) => p <= k).length / runs
  return {
    signature: compounds.map((c) => c[0]).join('-'), compounds, pitLaps, stops: compounds.length - 1, positions,
    avgPos: positions.reduce((a, b) => a + b, 0) / runs, avgTime: time / runs, win: share(1), podium: share(3), points: share(10),
  }
}

/** Every strategy teams ran here (plus wet-weather plans), best expected finish first. */
export function rankStrategies(circuit: Circuit, myId: string, cond: Conditions): Outcome[] {
  const laps = circuit.race_laps
  const plans = [
    ...historicalStrategies(circuit).strategies.map((s) => ({ sig: s.signature, pits: s.typical_pit_laps })),
    ...WET_PLANS.map((sig) => ({ sig, pits: idealPitLaps(laps, sig.split('-').length - 1) })),
  ]
  return plans.map(({ sig, pits }) => outcome(circuit, myId, sig.split('-').map((l) => LETTER_TO[l]), pits, cond))
    .sort((a, b) => a.avgPos - b.avgPos || a.avgTime - b.avgTime)
}
