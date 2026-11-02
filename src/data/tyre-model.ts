// DEMO MODEL: how track temperature and wetness change each compound. The shape is
// plausible, the coefficients are assumptions; fit them from laps + weather once the
// team's weather table is in the warehouse.
import type { Compound } from './types'

export interface Conditions {
  track_temperature: number // deg C
  wetness: number // 0 dry .. 1 soaked; proxy = share of race weather samples with rainfall
}

export interface TyrePerf {
  pace: number // s per lap vs a new medium on a dry track in its window
  deg: number // s lost per lap of tyre age
  life: number // share of race distance before it falls off
}

// Working window for slicks, track deg C.
const WINDOW: Record<'SOFT' | 'MEDIUM' | 'HARD', [number, number]> = { SOFT: [15, 35], MEDIUM: [25, 45], HARD: [35, 55] }
const SLICK = {
  SOFT: { pace: -0.55, deg: 0.085, life: 0.36 },
  MEDIUM: { pace: 0, deg: 0.05, life: 0.55 },
  HARD: { pace: 0.45, deg: 0.03, life: 0.78 },
}

export function tyrePerf(c: Compound, w: Conditions): TyrePerf {
  const wet = Math.min(1, Math.max(0, w.wetness))
  if (c === 'INTERMEDIATE') {
    const pace = wet < 0.4 ? 4.5 * (1 - wet / 0.4) ** 2 : 6 * (wet - 0.4) ** 2
    const overheat = Math.max(0, 0.25 - wet) // inters cook on a drying track
    return { pace, deg: 0.06 + 0.3 * overheat, life: 0.6 / (1 + 3 * overheat) }
  }
  if (c === 'WET') {
    const pace = wet < 0.75 ? 7.5 * (1 - wet / 0.75) ** 2 : 0
    const overheat = Math.max(0, 0.4 - wet)
    return { pace, deg: 0.05 + 0.4 * overheat, life: 0.6 / (1 + 3 * overheat) }
  }
  const [lo, hi] = WINDOW[c], base = SLICK[c]
  const hot = Math.max(0, w.track_temperature - hi), cold = Math.max(0, lo - w.track_temperature)
  return {
    pace: base.pace + 0.04 * cold + 16 * wet ** 1.3,
    deg: base.deg * (1 + 0.04 * hot + 0.015 * cold),
    life: base.life / (1 + 0.03 * hot),
  }
}

const ALL: Compound[] = ['SOFT', 'MEDIUM', 'HARD', 'INTERMEDIATE', 'WET']

/** Average lap-time cost of running a stint of n laps on this compound. */
export const stintCost = (c: Compound, w: Conditions, laps: number) => {
  const p = tyrePerf(c, w)
  return p.pace + (p.deg * (laps - 1)) / 2
}

/** Fastest compound class for these conditions (dry = best slick). */
export function bestFor(w: Conditions): 'SLICK' | 'INTERMEDIATE' | 'WET' {
  const slick = Math.min(...(['SOFT', 'MEDIUM', 'HARD'] as Compound[]).map((c) => tyrePerf(c, w).pace))
  const i = tyrePerf('INTERMEDIATE', w).pace, wt = tyrePerf('WET', w).pace
  return slick <= i && slick <= wt ? 'SLICK' : i <= wt ? 'INTERMEDIATE' : 'WET'
}

/** Wetness at which slicks lose to inters, and inters lose to wets. */
export function crossovers(track_temperature: number) {
  let slickToInter = 1, interToWet = 1
  for (let wet = 0; wet <= 1; wet += 0.005) {
    const b = bestFor({ track_temperature, wetness: wet })
    if (b !== 'SLICK' && slickToInter === 1) slickToInter = +wet.toFixed(3)
    if (b === 'WET' && interToWet === 1) interToWet = +wet.toFixed(3)
  }
  return { slickToInter, interToWet }
}

export const COMPOUNDS = ALL
