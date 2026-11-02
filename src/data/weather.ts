// REAL DATA: race weather summarised from OpenF1 /v1/weather (scripts/fetch-weather.mjs).
// Swap the JSON import for the team's API once weather is in the warehouse; fields match OpenF1.
import raw from './weather.json'
import type { Conditions } from './tyre-model'

export interface Stat { min: number; avg: number; max: number }
export type Condition = 'Hot' | 'Dry' | 'Cool' | 'Mixed' | 'Wet'
export interface RaceWeather {
  session_key: number
  meeting_key: number
  year: number
  circuit_id: string
  date_start: string
  samples: number
  air_temperature: Stat
  track_temperature: Stat
  humidity: number
  pressure: number
  wind_speed: number // m/s
  wind_direction: number // degrees, circular mean
  rainfall_share: number // share of samples with OpenF1 rainfall = 1
  condition: Condition
}

export const raceWeather = raw as RaceWeather[]

export const racesAt = (circuit_id: string) =>
  raceWeather.filter((w) => w.circuit_id === circuit_id).sort((a, b) => b.year - a.year)

// shortcut: OpenF1 only flags rain on/off per minute, so wetness is the rainy share scaled up
// (a race with rain on 2/3 of samples is treated as soaked); use real water depth if the data gains it.
export const toConditions = (w: RaceWeather | undefined): Conditions =>
  w ? { track_temperature: w.track_temperature.avg, wetness: Math.min(1, w.rainfall_share * 1.5) } : { track_temperature: 30, wetness: 0 }

export const NIGHT_RACES = new Set(['marina_bay', 'vegas', 'bahrain', 'jeddah', 'losail', 'yas_marina'])
