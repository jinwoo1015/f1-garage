// DEMO DATA. A repeatable fake race for the 3D replay. The real version will read lap
// rows (race_id, lap_number, driver, position, compound) from the warehouse / DynamoDB.
import { DRIVERS, TEAMS, teamOf, type Driver } from './grid'
import { buildStints, historicalStrategies, rng } from './mock-simulator'
import { bestFor, tyrePerf, type Conditions } from './tyre-model'
import type { Circuit, Compound, Stint } from './types'

// Pit lane geometry in metres, relative to the start/finish line (which is also the box row).
export const PIT = { entry: 260, exit: 220, boxFirst: -110, boxGap: 22, speed: 80 / 3.6 }
export const PIT_LEN = PIT.entry + PIT.exit
const GRID_GAP = 8
const COOL_DOWN = 40 // m/s after the flag

const LETTER_TO: Record<string, Compound> = { S: 'SOFT', M: 'MEDIUM', H: 'HARD', I: 'INTERMEDIATE', W: 'WET' }

// a = race distance in metres (lap k starts at (k-1) * lapLength); p = metres along the pit lane.
export interface Segment { t0: number; t1: number; a0: number; a1: number; pit?: { p0: number; p1: number } }
export interface PitStop { lap: number; tEnter: number; tBoxIn: number; tBoxOut: number; tExit: number; stationary: number; boxS: number }
export interface CarRace {
  driver: Driver
  box: number // team index, picks the garage
  stints: Stint[]
  stops: PitStop[]
  segments: Segment[]
  finishTime: number
}
export interface RaceSim { circuit: Circuit; laps: number; lapLength: number; cars: CarRace[]; end: number }

export const DRY_30: Conditions = { track_temperature: 30, wetness: 0 }

export function simulateRace(circuit: Circuit, myDriverId: string, myCompounds: Compound[], myPitLaps: number[],
  weather: Conditions = DRY_30, seed = 0): RaceSim {
  const laps = circuit.race_laps, L = circuit.length_m
  const best = bestFor(weather)
  // Rivals on a wet track run wet-weather tyres instead of the dry history.
  const wetPlan: Compound[] | null = best === 'WET' ? ['WET', 'INTERMEDIATE'] : best === 'INTERMEDIATE' ? ['INTERMEDIATE', 'INTERMEDIATE'] : null
  const r = rng(`race:${circuit.circuit_id}${seed ? `:${seed}` : ''}`) // seed 0 is the race the replay shows
  const vAvg = 50 + r() * 14
  const base = L / vAvg
  const { strategies } = historicalStrategies(circuit)

  const field = DRIVERS.map((driver) => ({ driver, pace: teamOf(driver).tier * 0.18 + (r() - 0.5) * 0.24 }))
  field.sort((a, b) => a.pace - b.pace) // qualifying order = pace order

  const cars = field.map(({ driver, pace }, gridPos) => {
    let compounds: Compound[], pitLaps: number[]
    if (driver.driver_id === myDriverId) {
      compounds = myCompounds; pitLaps = [...myPitLaps].sort((a, b) => a - b)
    } else if (wetPlan) {
      compounds = wetPlan; pitLaps = jitterPits([Math.round(laps * 0.5)], laps, r)
    } else {
      const pick = weighted(strategies, r())
      compounds = pick.signature.split('-').map((l) => LETTER_TO[l])
      pitLaps = jitterPits(pick.typical_pit_laps, laps, r)
    }
    const stints = buildStints(laps, compounds, pitLaps)
    const box = TEAMS.findIndex((t) => t.team_id === driver.team_id)
    const boxS = PIT.boxFirst + box * PIT.boxGap
    const segments: Segment[] = []
    const stops: PitStop[] = []
    let t = 0, a = -gridPos * GRID_GAP

    const push = (dt: number, a1: number, pit?: Segment['pit']) => {
      segments.push({ t0: t, t1: t + dt, a0: a, a1, pit }); t += dt; a = a1
    }

    for (let lap = 1; lap <= laps; lap++) {
      const s = stints.find((x) => lap >= x.lap_start && lap <= x.lap_end)!
      const age = lap - s.lap_start
      const tp = tyrePerf(s.compound, weather)
      const over = Math.max(0, age - tp.life * laps)
      let lapTime = base + pace + tp.pace + tp.deg * age + 0.25 * over - 0.03 * lap + (r() - 0.5) * 0.3
      if (lap === 1) lapTime += 3.5
      const v = L / lapTime
      const lapEnd = lap * L
      const pitsHere = pitLaps.includes(lap) && lap < laps

      const trackEnd = pitsHere ? lapEnd - PIT.entry : lapEnd
      if (trackEnd > a) push((trackEnd - a) / v, trackEnd)

      if (pitsHere) {
        const stationary = 2 + r() * 1.2
        const p1 = PIT.entry + boxS
        const tEnter = t
        push(p1 / PIT.speed, lapEnd + boxS, { p0: 0, p1 })
        const tBoxIn = t
        push(stationary, a, { p0: p1, p1 })
        const tBoxOut = t
        push((PIT_LEN - p1) / PIT.speed, lapEnd + PIT.exit, { p0: p1, p1: PIT_LEN })
        stops.push({ lap, tEnter, tBoxIn, tBoxOut, tExit: t, stationary, boxS })
      }
    }
    return { driver, box, stints, stops, segments, finishTime: t }
  })

  return { circuit, laps, lapLength: L, cars, end: Math.max(...cars.map((c) => c.finishTime)) + 6 }
}

function weighted<T extends { starts: number }>(xs: T[], u: number) {
  const total = xs.reduce((n, x) => n + x.starts, 0)
  let acc = 0
  for (const x of xs) if ((acc += x.starts) >= u * total) return x
  return xs[xs.length - 1]
}

function jitterPits(typical: number[], laps: number, r: () => number) {
  let prev = 1
  return typical.map((lap, i) => {
    const left = typical.length - i - 1
    const v = Math.min(laps - 1 - left, Math.max(prev + 1, lap + Math.round((r() - 0.5) * 6)))
    prev = v
    return v
  })
}

// ---- reading the replay at race time t ----

export interface CarState { a: number; pitP: number | null; finished: boolean }

export function stateAt(car: CarRace, t: number): CarState {
  const segs = car.segments
  if (t >= car.finishTime) {
    const last = segs[segs.length - 1]
    return { a: last.a1 + (t - car.finishTime) * COOL_DOWN, pitP: null, finished: true }
  }
  let lo = 0, hi = segs.length - 1
  while (lo < hi) { const mid = (lo + hi) >> 1; if (segs[mid].t1 <= t) lo = mid + 1; else hi = mid }
  const s = segs[lo]
  const k = s.t1 > s.t0 ? Math.max(0, (t - s.t0) / (s.t1 - s.t0)) : 1
  return { a: s.a0 + (s.a1 - s.a0) * k, pitP: s.pit ? s.pit.p0 + (s.pit.p1 - s.pit.p0) * k : null, finished: false }
}

/** Race time at which a car first reached race distance a. */
export function timeAt(car: CarRace, a: number) {
  const segs = car.segments
  let lo = 0, hi = segs.length - 1
  while (lo < hi) { const mid = (lo + hi) >> 1; if (segs[mid].a1 < a) lo = mid + 1; else hi = mid }
  const s = segs[lo]
  if (a <= s.a0 || s.a1 === s.a0) return s.t0
  return s.t0 + ((Math.min(a, s.a1) - s.a0) / (s.a1 - s.a0)) * (s.t1 - s.t0)
}

export function compoundAt(car: CarRace, t: number): Compound {
  let i = 0
  for (const st of car.stops) if (t >= st.tBoxIn + st.stationary / 2) i++
  return car.stints[Math.min(i, car.stints.length - 1)].compound
}

export interface TowerRow { car: CarRace; pos: number; lap: number; gap: number; compound: Compound; tyreAge: number; inPit: boolean; finished: boolean }

export function leaderboard(sim: RaceSim, t: number): TowerRow[] {
  const L = sim.lapLength
  const rows = sim.cars.map((car) => {
    const s = stateAt(car, t)
    const lap = Math.min(sim.laps, Math.max(1, Math.floor(s.a / L) + 1))
    const compound = compoundAt(car, t)
    const stopsDone = car.stops.filter((st) => t >= st.tBoxIn + st.stationary / 2).length
    const stint = car.stints[Math.min(stopsDone, car.stints.length - 1)]
    return { car, s, lap, compound, tyreAge: Math.max(0, lap - stint.lap_start), inPit: s.pitP !== null }
  })
  rows.sort((x, y) => (x.s.finished && y.s.finished ? x.car.finishTime - y.car.finishTime
    : x.s.finished ? -1 : y.s.finished ? 1 : y.s.a - x.s.a))
  const leader = rows[0].car
  return rows.map((row, i) => ({
    car: row.car, pos: i + 1, lap: row.lap, compound: row.compound, tyreAge: row.tyreAge, inPit: row.inPit,
    finished: row.s.finished,
    gap: i === 0 ? 0 : row.s.finished ? row.car.finishTime - leader.finishTime : Math.max(0, t - timeAt(leader, row.s.a)),
  }))
}

export function finishOrder(sim: RaceSim) {
  return [...sim.cars].sort((a, b) => a.finishTime - b.finishTime)
}
