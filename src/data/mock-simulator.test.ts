import { describe, expect, it } from 'vitest'
import { buildStints, circuits, historicalStrategies, simulate } from './mock-simulator'
import type { Compound } from './types'

const SETS: Compound[][] = [['MEDIUM', 'HARD'], ['SOFT', 'MEDIUM', 'HARD'], ['SOFT', 'SOFT'], ['HARD', 'MEDIUM', 'SOFT', 'MEDIUM']]

describe('mock simulator', () => {
  it('covers the 2023+ calendar', () => {
    expect(circuits).toHaveLength(25)
  })

  it('stints always cover lap 1 to the last lap without gaps', () => {
    for (const c of circuits) for (const cs of SETS) {
      const pits = cs.slice(1).map((_, i) => Math.round((c.race_laps * (i + 1)) / cs.length))
      const st = buildStints(c.race_laps, cs, pits)
      expect(st[0].lap_start).toBe(1)
      expect(st.at(-1)!.lap_end).toBe(c.race_laps)
      st.slice(1).forEach((s, i) => expect(s.lap_start).toBe(st[i].lap_end + 1))
      expect(st.reduce((n, s) => n + s.lap_end - s.lap_start + 1, 0)).toBe(c.race_laps)
    }
  })

  it('returns a probability in [0, 1] and is repeatable', () => {
    for (const c of circuits) for (const cs of SETS) for (const lap of [1, 10, c.race_laps - 1]) {
      const pits = cs.slice(1).map((_, i) => Math.min(c.race_laps - 1, lap + i * 5))
      const a = simulate(c, cs, pits)
      expect(a.podium_probability).toBeGreaterThanOrEqual(0)
      expect(a.podium_probability).toBeLessThanOrEqual(1)
      expect(simulate(c, cs, pits)).toEqual(a)
    }
  })

  it('rejects a single-compound dry race', () => {
    const r = simulate(circuits[0], ['SOFT', 'SOFT'], [20])
    expect(r.valid).toBe(false)
    expect(r.podium_probability).toBe(0)
  })

  it('rewards pitting inside the usual window', () => {
    const c = circuits.find((x) => x.circuit_id === 'monza')!
    const good = simulate(c, ['MEDIUM', 'HARD'], [Math.round(c.race_laps / 2)])
    const bad = simulate(c, ['MEDIUM', 'HARD'], [3])
    expect(good.podium_probability).toBeGreaterThan(bad.podium_probability)
    expect(historicalStrategies(c).strategies.length).toBeGreaterThan(0)
  })
})

describe('weather in the podium model', () => {
  const c = circuits.find((x) => x.circuit_id === 'silverstone')!
  it('slicks in heavy rain score far lower than wets', () => {
    const rain = { track_temperature: 18, wetness: 0.9 }
    const slicks = simulate(c, ['MEDIUM', 'HARD'], [26], rain)
    const wets = simulate(c, ['WET', 'INTERMEDIATE'], [26], rain)
    expect(wets.valid).toBe(true) // the two-dry-compound rule does not apply on wet tyres
    expect(slicks.podium_probability).toBeLessThan(wets.podium_probability)
    expect(slicks.notes.some((n) => n.includes('s/lap'))).toBe(true)
  })
})
