import { describe, expect, it } from 'vitest'
import { finishOrder, simulateRace } from './mock-race'
import { circuits } from './mock-simulator'
import { outcome, rankStrategies, RUNS } from './strategy-options'

const silverstone = circuits.find((c) => c.circuit_id === 'silverstone')!
const DRY = { track_temperature: 35, wetness: 0 }, WET = { track_temperature: 18, wetness: 1 }

describe('strategy options', () => {
  it('is fast enough to recompute while dragging a slider', () => {
    const t = performance.now(); rankStrategies(silverstone, 'leclerc', DRY)
    expect(performance.now() - t).toBeLessThan(1500)
  })

  it('ranks by expected finish and keeps probabilities consistent', () => {
    const ranked = rankStrategies(silverstone, 'leclerc', DRY)
    ranked.forEach((o, i) => {
      expect(o.positions).toHaveLength(RUNS)
      expect(o.win).toBeLessThanOrEqual(o.podium)
      expect(o.podium).toBeLessThanOrEqual(o.points)
      if (i) expect(o.avgPos).toBeGreaterThanOrEqual(ranked[i - 1].avgPos)
    })
  })

  it('prefers slicks when dry and wet-weather tyres when wet', () => {
    const slick = (o: { compounds: string[] }) => o.compounds.every((c) => ['SOFT', 'MEDIUM', 'HARD'].includes(c))
    expect(slick(rankStrategies(silverstone, 'leclerc', DRY)[0])).toBe(true)
    expect(slick(rankStrategies(silverstone, 'leclerc', WET)[0])).toBe(false)
  })

  it('run 0 is the race the replay shows', () => {
    const o = outcome(silverstone, 'leclerc', ['MEDIUM', 'HARD'], [20], DRY, 1)
    const order = finishOrder(simulateRace(silverstone, 'leclerc', ['MEDIUM', 'HARD'], [20], DRY))
    expect(o.positions[0]).toBe(order.findIndex((c) => c.driver.driver_id === 'leclerc') + 1)
  })
})
