import type { Compound } from '../data/types'

// Pirelli's public description of each compound family. Ratings are 1-10, relative to each other.
export interface TyreInfo { tagline: string; pros: string[]; cons: string[]; ratings: [string, number][] }

export const TYRE_INFO: Record<Compound, TyreInfo> = {
  SOFT: {
    tagline: 'Maximum grip, minimum life',
    pros: ['Fastest over a single lap', 'Switches on within a lap', 'Best for qualifying and undercut stints'],
    cons: ['Wears fastest of all compounds', 'Overheats and blisters on hot tracks', 'Forces an extra stop if run long'],
    ratings: [['Peak grip', 10], ['Durability', 3], ['Warm-up', 9], ['Wet grip', 1]],
  },
  MEDIUM: {
    tagline: 'The all-rounder',
    pros: ['Balance of pace and life', 'Widest working temperature window', 'Keeps one- and two-stop plans open'],
    cons: ['Never the quickest over one lap', 'Never the longest-lasting', 'Easy for rivals to cover'],
    ratings: [['Peak grip', 8], ['Durability', 6], ['Warm-up', 7], ['Wet grip', 1]],
  },
  HARD: {
    tagline: 'Built to go the distance',
    pros: ['Longest stints, enables one-stop races', 'Resists heat and high-energy corners', 'Holds lap time as fuel burns off'],
    cons: ['Least dry grip', 'Slow to warm up after stops and safety cars', 'Struggles on cold tracks'],
    ratings: [['Peak grip', 6], ['Durability', 9], ['Warm-up', 4], ['Wet grip', 1]],
  },
  INTERMEDIATE: {
    tagline: 'For a damp or drying track',
    pros: ['Clears about 30 L of water per second at 300 km/h', 'Fastest when the track is wet but not flooded', 'Bridges the switch from wets to slicks'],
    cons: ['Overheats and falls apart once a dry line forms', 'Aquaplanes in standing water', 'Slicks overtake it quickly on a drying track'],
    ratings: [['Peak grip', 5], ['Durability', 5], ['Warm-up', 7], ['Wet grip', 7]],
  },
  WET: {
    tagline: 'Heavy rain only',
    pros: ['Clears about 85 L of water per second at 300 km/h', 'Best aquaplaning resistance', 'The only safe choice in standing water'],
    cons: ['Very slow on a damp or drying track', 'Overheats fast without water to cool it', 'Heavy rain races often run behind the safety car'],
    ratings: [['Peak grip', 3], ['Durability', 5], ['Warm-up', 6], ['Wet grip', 10]],
  },
}
