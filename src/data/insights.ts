// DEMO MODEL. Derived views over the mock race for the insight chapters; the shapes stay when the warehouse
// laps replace simulateRace.
import { compoundAt, leaderboard, timeAt, type RaceSim } from './mock-race'
import { buildStints, historicalStrategies } from './mock-simulator'
import { outcome } from './strategy-options'
import type { Conditions } from './tyre-model'
import type { Circuit, Compound } from './types'

export interface LapRow { lap: number; pos: number; compound: Compound; pitted: boolean }

/** Your position as you cross the line at the end of each lap, with the tyre you are on and whether you pitted. */
export function positionsByLap(sim: RaceSim, myId: string): LapRow[] {
  const me = sim.cars.find((c) => c.driver.driver_id === myId)!
  const pitLaps = new Set(me.stops.map((s) => s.lap))
  return Array.from({ length: sim.laps }, (_, i) => {
    const lap = i + 1, t = timeAt(me, lap * sim.lapLength) + 0.01
    const pos = leaderboard(sim, t).find((r) => r.car === me)!.pos
    return { lap, pos, compound: compoundAt(me, t), pitted: pitLaps.has(lap) }
  })
}

export interface WindowPoint { lap: number; delta: number } // seconds slower than the best first-stop lap

/**
 * Average race time against the lap of the first stop, the rest of the plan unchanged (later stops keep their
 * gaps). The lowest point is the best lap to stop on; `runs` seeded races per point.
 */
export function pitWindow(circuit: Circuit, myId: string, compounds: Compound[], pitLaps: number[], cond: Conditions, runs = 8) {
  if (!pitLaps.length) return { points: [] as WindowPoint[], best: 0 }
  const laps = circuit.race_laps, rest = pitLaps.slice(1).map((l) => l - pitLaps[0])
  const last = laps - 2 - (rest.at(-1) ?? 0)
  const lo = Math.max(3, Math.round(laps * 0.12)), hi = Math.max(lo + 2, Math.min(last, Math.round(laps * (pitLaps.length > 1 ? 0.5 : 0.8))))
  const step = Math.max(1, Math.round((hi - lo) / 14))
  const raw: { lap: number; time: number }[] = []
  for (let lap = lo; lap <= hi; lap += step) {
    raw.push({ lap, time: outcome(circuit, myId, compounds, [lap, ...rest.map((d) => lap + d)], cond, runs).avgTime })
  }
  const min = Math.min(...raw.map((r) => r.time))
  return { points: raw.map((r) => ({ lap: r.lap, delta: r.time - min })), best: raw.find((r) => r.time === min)!.lap }
}

const LETTER_TO: Record<string, Compound> = { S: 'SOFT', M: 'MEDIUM', H: 'HARD', I: 'INTERMEDIATE', W: 'WET' }
export interface UsageLap { lap: number; share: Partial<Record<Compound, number>> } // share of starts on each tyre, sums to 1

/** How the field has run this circuit: for each lap, the share of historical starts on each compound. */
export function tyreUsageByLap(circuit: Circuit): UsageLap[] {
  const laps = circuit.race_laps, { strategies } = historicalStrategies(circuit)
  const total = strategies.reduce((a, s) => a + s.starts, 0)
  const rows: UsageLap[] = Array.from({ length: laps }, (_, i) => ({ lap: i + 1, share: {} }))
  for (const s of strategies) {
    for (const st of buildStints(laps, s.signature.split('-').map((l) => LETTER_TO[l]), s.typical_pit_laps)) {
      for (let lap = st.lap_start; lap <= st.lap_end; lap++) {
        const sh = rows[lap - 1].share
        sh[st.compound] = (sh[st.compound] ?? 0) + s.starts / total
      }
    }
  }
  return rows
}

/** Share of historical starts by number of stops. */
export function stopsShare(circuit: Circuit): Record<number, number> {
  const { strategies } = historicalStrategies(circuit), total = strategies.reduce((a, s) => a + s.starts, 0)
  const out: Record<number, number> = {}
  for (const s of strategies) out[s.stops] = (out[s.stops] ?? 0) + s.starts / total
  return out
}
