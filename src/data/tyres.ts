import type { Compound } from './types'

// Pirelli convention. Validated for colour-blind separation on the dark surface; yellow and
// white sit outside the lightness band by convention, so every use also shows the letter.
export const TYRE_COLOR: Record<Compound, string> = {
  SOFT: '#ff3b3b', MEDIUM: '#ffd12e', HARD: '#eef0f2', INTERMEDIATE: '#39d353', WET: '#2f80ff',
}
export const TYRE_LETTER: Record<Compound, string> = { SOFT: 'S', MEDIUM: 'M', HARD: 'H', INTERMEDIATE: 'I', WET: 'W' }
export const TYRE_NAME: Record<Compound, string> = {
  SOFT: 'Soft', MEDIUM: 'Medium', HARD: 'Hard', INTERMEDIATE: 'Intermediate', WET: 'Wet',
}
