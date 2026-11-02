export type Compound = 'SOFT' | 'MEDIUM' | 'HARD' | 'INTERMEDIATE' | 'WET'

export interface Circuit {
  circuit_id: string // Jolpica circuitId
  name: string
  full_name: string
  length_m: number
  race_laps: number
  outline: [number, number][] // normalised x/z, about -1..1
}
