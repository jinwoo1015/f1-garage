import { describe, expect, it } from 'vitest'
import { DRIVERS } from './grid'
import { compoundAt, leaderboard, PIT_LEN, simulateRace, stateAt, timeAt } from './mock-race'
import { circuits } from './mock-simulator'

const monza = circuits.find((c) => c.circuit_id === 'monza')!
const sim = simulateRace(monza, 'leclerc', ['MEDIUM', 'HARD'], [24])

describe('mock race', () => {
  it('has the full 2026 grid', () => {
    expect(DRIVERS).toHaveLength(22)
    expect(sim.cars).toHaveLength(22)
  })

  it('segments are contiguous in time and distance, and reach the flag', () => {
    for (const car of sim.cars) {
      car.segments.forEach((s, i) => {
        expect(s.t1).toBeGreaterThanOrEqual(s.t0)
        expect(s.a1).toBeGreaterThanOrEqual(s.a0)
        if (i) { expect(s.t0).toBeCloseTo(car.segments[i - 1].t1, 6); expect(s.a0).toBeCloseTo(car.segments[i - 1].a1, 6) }
      })
      expect(car.segments.at(-1)!.a1).toBeCloseTo(sim.laps * sim.lapLength, 3)
    }
  })

  it('my car runs my strategy, with a stop on lap 24 through the pit lane', () => {
    const me = sim.cars.find((c) => c.driver.driver_id === 'leclerc')!
    expect(me.stints.map((s) => s.compound)).toEqual(['MEDIUM', 'HARD'])
    expect(me.stops).toHaveLength(1)
    const stop = me.stops[0]
    expect(stop.lap).toBe(24)
    expect(stop.stationary).toBeGreaterThanOrEqual(2)
    expect(stop.stationary).toBeLessThanOrEqual(3.2)
    expect(stateAt(me, (stop.tBoxIn + stop.tBoxOut) / 2).pitP).toBeGreaterThan(0)
    expect(stateAt(me, stop.tExit - 0.01).pitP!).toBeLessThanOrEqual(PIT_LEN)
    expect(compoundAt(me, stop.tBoxIn - 1)).toBe('MEDIUM')
    expect(compoundAt(me, stop.tBoxOut + 1)).toBe('HARD')
  })

  it('timeAt inverts stateAt', () => {
    const car = sim.cars[5]
    for (const t of [10, 500, 2000, car.finishTime - 5]) expect(timeAt(car, stateAt(car, t).a)).toBeCloseTo(t, 3)
  })

  it('leaderboard has 22 distinct positions with the leader at zero gap', () => {
    for (const t of [5, 900, sim.end]) {
      const rows = leaderboard(sim, t)
      expect(new Set(rows.map((r) => r.car.driver.code)).size).toBe(22)
      expect(rows.map((r) => r.pos)).toEqual(Array.from({ length: 22 }, (_, i) => i + 1))
      expect(rows[0].gap).toBe(0)
      rows.slice(1).forEach((r) => expect(r.gap).toBeGreaterThanOrEqual(0))
    }
  })

  it('is repeatable', () => {
    const again = simulateRace(monza, 'leclerc', ['MEDIUM', 'HARD'], [24])
    expect(again.cars.map((c) => c.finishTime)).toEqual(sim.cars.map((c) => c.finishTime))
  })
})

describe('weather in the race sim', () => {
  it('on a soaked track rivals run wet-weather tyres and lap slower', () => {
    const wet = simulateRace(monza, 'leclerc', ['WET', 'INTERMEDIATE'], [26], { track_temperature: 18, wetness: 0.9 })
    const rivals = wet.cars.filter((c) => c.driver.driver_id !== 'leclerc')
    rivals.forEach((c) => expect(c.stints.every((s) => s.compound === 'WET' || s.compound === 'INTERMEDIATE')).toBe(true))
    expect(Math.min(...wet.cars.map((c) => c.finishTime))).toBeGreaterThan(Math.min(...sim.cars.map((c) => c.finishTime)))
  })
})
