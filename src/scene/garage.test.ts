import { readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { circuits } from '../data/circuits'
import { COMPOUNDS } from '../data/tyre-model'
import { CREDITS, LANDMARKS, paletteFor } from './Backdrops'
import { TYRE_INFO } from './tyre-info'

describe('garage content', () => {
  it('every landmark backdrop belongs to a real circuit id', () => {
    const ids = new Set(circuits.map((c) => c.circuit_id))
    for (const id of Object.keys(LANDMARKS)) expect(ids.has(id), id).toBe(true)
  })
  it('night circuits get a night palette', () => {
    expect(paletteFor('vegas').night).toBe(true)
    expect(paletteFor('monza').night).toBe(false)
  })
  it('every compound has pros, cons and ratings', () => {
    for (const c of COMPOUNDS) {
      expect(TYRE_INFO[c].pros.length).toBeGreaterThan(0)
      expect(TYRE_INFO[c].cons.length).toBeGreaterThan(0)
      expect(TYRE_INFO[c].ratings.every(([, v]) => v >= 1 && v <= 10)).toBe(true)
    }
  })
  it('every bundled landmark model has an on-screen credit (CC BY 4.0)', () => {
    const files = readdirSync(new URL('../assets/landmarks/', import.meta.url)).filter((f) => f.endsWith('.glb'))
    expect(Object.values(CREDITS).flat()).toHaveLength(files.length)
  })
})
