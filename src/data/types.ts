// Shapes follow the warehouse (sql/schema.sql) so mock data can be swapped for API data.

export type Compound = 'SOFT' | 'MEDIUM' | 'HARD' | 'INTERMEDIATE' | 'WET'
export const DRY: Compound[] = ['SOFT', 'MEDIUM', 'HARD']

export interface Circuit {
  circuit_id: string // Jolpica circuitId
  name: string
  full_name: string
  length_m: number
  race_laps: number
  outline: [number, number][] // normalised x/z, about -1..1
}

// One row of the stint table, without result_id.
export interface Stint {
  stint_number: number
  compound: Compound
  lap_start: number
  lap_end: number
}

// A strategy as teams ran it at a circuit (gold layer), e.g. signature "M-H".
export interface HistoricalStrategy {
  signature: string
  stops: number
  starts: number // driver-races that used it
  podiums: number
  podium_rate: number
  typical_pit_laps: number[]
}

export interface SimulationResult {
  valid: boolean
  podium_probability: number
  closest: HistoricalStrategy | null
  ideal_pit_laps: number[]
  notes: string[]
}
