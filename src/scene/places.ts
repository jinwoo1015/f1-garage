import { NIGHT_RACES } from '../data/weather'

// Per-circuit sky/light palettes, landmark names and model credits (data only, so Backdrops.tsx stays
// components-only for Fast Refresh).
export interface Palette {
  top: string; horizon: string; ground: string; fog: [number, number]
  night: boolean; key: string; keyI: number; accent: string; lit: string; exposure: number
  chart: string // chart mark colour: validated (dataviz validator) for the dark page surface #050507
}

const NIGHT: Palette = { top: '#03040a', horizon: '#1a1530', ground: '#07080c', fog: [90, 420], night: true, key: '#b9c6ff', keyI: 1.2, accent: '#ff2bd6', lit: '#ffd9a0', exposure: 1, chart: '#e040c2' }
const DAY: Palette = { top: '#3d6ea8', horizon: '#c9d6e2', ground: '#2a2f2a', fog: [120, 520], night: false, key: '#fff1dc', keyI: 2.4, accent: '#e10600', lit: '#fff6d8', exposure: 0.9, chart: '#e0301e' }

const P: Record<string, Palette> = {
  vegas: { ...NIGHT, horizon: '#2a1240', accent: '#ff2bd6', lit: '#ffcf7a', chart: '#e040c2' },
  marina_bay: { ...NIGHT, horizon: '#0d2236', accent: '#00e5ff', lit: '#e8f4ff', chart: '#0f9bb3' },
  monaco: { ...DAY, top: '#4f6f9a', horizon: '#f2c98f', key: '#ffd39a', accent: '#ff8a3d', fog: [160, 700], chart: '#ee5c28' },
  suzuka: { ...DAY, top: '#2b2f5c', horizon: '#ff9a62', key: '#ffb37a', keyI: 1.6, accent: '#ff5a1f', exposure: 0.85, chart: '#ee5c28' },
  silverstone: { ...DAY, top: '#7d8794', horizon: '#c3c8cd', ground: '#2f3a2c', key: '#eef2f6', keyI: 1.4, accent: '#3b82f6', fog: [80, 420], chart: '#3b82f6' },
  monza: { ...DAY, top: '#3d7cc9', horizon: '#e9e2c8', key: '#fff0d2', accent: '#16a34a', chart: '#16a34a' },
}
export const paletteFor = (id: string) => P[id] ?? (NIGHT_RACES.has(id) ? NIGHT : DAY)
export const LANDMARKS: Record<string, string> = {
  vegas: 'The Strip', marina_bay: 'Marina Bay', monaco: 'Monte Carlo harbour', suzuka: 'Suzuka wheel', silverstone: 'The Wing', monza: 'Royal park',
}

// CC BY 4.0 requires these credits on screen (GarageView shows the current circuit's) and in the README.
export interface Credit { title: string; url: string; author: string; authorUrl: string }
const DIMITER = { author: 'Dimiter', authorUrl: 'https://sketchfab.com/Dimitera' }
export const CREDITS: Record<string, Credit[]> = {
  vegas: [
    { title: 'Las Vegas Sign', url: 'https://sketchfab.com/3d-models/las-vegas-sign-a750f99fd63045ec8d8d7b8a59d0a7af', author: 'sipulitrade', authorUrl: 'https://sketchfab.com/sipulitrader' },
    { title: 'Bellagio, Las Vegas (night lit)', url: 'https://sketchfab.com/3d-models/bellagio-las-vegas-night-lit-dcbb36f96feb4dbebf665653e910dfbc', ...DIMITER },
    { title: 'Luxor, Las Vegas (night lit)', url: 'https://sketchfab.com/3d-models/luxor-las-vegas-night-lit-7517e308471140bf86e9220d2e12dbfe', ...DIMITER },
    { title: 'Eiffel Tower (night lit)', url: 'https://sketchfab.com/3d-models/eiffel-tower-night-lit-ba8a39a7219447a0b734a3d17b076d4f', ...DIMITER },
  ],
  suzuka: [
    { title: 'Ferris wheel', url: 'https://sketchfab.com/3d-models/ferris-wheel-675ab80b477b40f280b7311f81fee730', author: 'PureUgliness', authorUrl: 'https://sketchfab.com/PureUgliness' },
    { title: 'Japanese Temple', url: 'https://sketchfab.com/3d-models/japanese-temple-5917e267ca3e48ac8a27f9ec5809fc29', author: 'galaxxxy', authorUrl: 'https://sketchfab.com/galaxxxy' },
    { title: 'Japanese Torii gate Game Asset', url: 'https://sketchfab.com/3d-models/japanese-torii-gate-game-asset-e12d2fa1b2b94928b8b87cb7787e2462', author: 'Bazylonator', authorUrl: 'https://sketchfab.com/Bazylonator' },
    { title: 'Cherry Blossom Trees', url: 'https://sketchfab.com/3d-models/cherry-blossom-trees-f69be55d2e4f4f73b568ebb185bd8496', author: 'Jagobo', authorUrl: 'https://sketchfab.com/Jagobo' },
    { title: 'Japanese stone lanterns', url: 'https://sketchfab.com/3d-models/japanese-stone-lanterns-bc153f0de79442289c449141834703c0', author: 'patrakeevasveta', authorUrl: 'https://sketchfab.com/patrakeevasveta' },
  ],
}
