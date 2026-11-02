import { describe, expect, it } from 'vitest'
import { finishOrder, simulateRace } from './mock-race'
import { circuits } from './mock-simulator'
import { pitWindow, positionsByLap } from './insights'

const vegas = circuits.find((c) => c.circuit_id === 'vegas')!
const DRY = { track_temperature: 22, wetness: 0 }

describe('insights', () => {
  it('positions by lap: one row a lap, pits marked, ends where the race ends', () => {
    const sim = simulateRace(vegas, 'hamilton', ['MEDIUM', 'HARD'], [20], DRY)
    const rows = positionsByLap(sim, 'hamilton')
    expect(rows).toHaveLength(vegas.race_laps)
    expect(rows.filter((r) => r.pitted).map((r) => r.lap)).toEqual([20])
    expect(rows.at(-1)!.pos).toBe(finishOrder(sim).findIndex((c) => c.driver.driver_id === 'hamilton') + 1)
    expect(rows[25].compound).toBe('HARD')
  })

  it('pit window: deltas are relative to the best lap, which has delta 0', () => {
    const w = pitWindow(vegas, 'hamilton', ['MEDIUM', 'HARD'], [20], DRY, 3)
    expect(w.points.length).toBeGreaterThan(5)
    expect(Math.min(...w.points.map((p) => p.delta))).toBe(0)
    expect(w.points.find((p) => p.delta === 0)!.lap).toBe(w.best)
  })
})
