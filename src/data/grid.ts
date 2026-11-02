// 2026 grid. `tier` is a demo pace rank (0 = fastest) used only by the mock race.
// shortcut: livery colours are approximations of each team's identity colours; swap in the
// client's brand values if they supply them.
export interface Team { team_id: string; name: string; tier: number; colour: string; body: string; accent: string }
export interface Driver { driver_id: string; code: string; name: string; team_id: string; number: number }

export const TEAMS: Team[] = [
  // colour: UI/tower colour · body: main paint · accent: wings and stripes
  { team_id: 'mclaren', name: 'McLaren', tier: 0, colour: '#FF8000', body: '#FF8000', accent: '#141414' },
  { team_id: 'mercedes', name: 'Mercedes', tier: 1, colour: '#27F4D2', body: '#1B1C1F', accent: '#27F4D2' },
  { team_id: 'red_bull', name: 'Red Bull', tier: 1, colour: '#3671C6', body: '#1B2A55', accent: '#E8002D' },
  { team_id: 'ferrari', name: 'Ferrari', tier: 2, colour: '#E8002D', body: '#D40020', accent: '#FFE600' },
  { team_id: 'williams', name: 'Williams', tier: 3, colour: '#64C4FF', body: '#0A2552', accent: '#64C4FF' },
  { team_id: 'rb', name: 'Racing Bulls', tier: 4, colour: '#6692FF', body: '#EEF0F4', accent: '#1F3FCC' },
  { team_id: 'aston_martin', name: 'Aston Martin', tier: 4, colour: '#229971', body: '#0B4D3F', accent: '#CEDC00' },
  { team_id: 'haas', name: 'Haas', tier: 5, colour: '#B6BABD', body: '#F2F2F2', accent: '#E10600' },
  { team_id: 'audi', name: 'Audi', tier: 5, colour: '#B3B9C0', body: '#A9AFB6', accent: '#E30613' },
  { team_id: 'alpine', name: 'Alpine', tier: 6, colour: '#0093CC', body: '#0B2D5C', accent: '#FF87BC' },
  { team_id: 'cadillac', name: 'Cadillac', tier: 7, colour: '#D7D9DC', body: '#141414', accent: '#E9E9E9' },
]

// Permanent race numbers (a champion may run #1 instead).
export const DRIVERS: Driver[] = ([
  ['norris', 4, 'NOR', 'Lando Norris', 'mclaren'], ['piastri', 81, 'PIA', 'Oscar Piastri', 'mclaren'],
  ['russell', 63, 'RUS', 'George Russell', 'mercedes'], ['antonelli', 12, 'ANT', 'Kimi Antonelli', 'mercedes'],
  ['max_verstappen', 33, 'VER', 'Max Verstappen', 'red_bull'], ['hadjar', 6, 'HAD', 'Isack Hadjar', 'red_bull'],
  ['leclerc', 16, 'LEC', 'Charles Leclerc', 'ferrari'], ['hamilton', 44, 'HAM', 'Lewis Hamilton', 'ferrari'],
  ['albon', 23, 'ALB', 'Alexander Albon', 'williams'], ['sainz', 55, 'SAI', 'Carlos Sainz', 'williams'],
  ['lawson', 30, 'LAW', 'Liam Lawson', 'rb'], ['lindblad', 41, 'LIN', 'Arvid Lindblad', 'rb'],
  ['alonso', 14, 'ALO', 'Fernando Alonso', 'aston_martin'], ['stroll', 18, 'STR', 'Lance Stroll', 'aston_martin'],
  ['ocon', 31, 'OCO', 'Esteban Ocon', 'haas'], ['bearman', 87, 'BEA', 'Oliver Bearman', 'haas'],
  ['hulkenberg', 27, 'HUL', 'Nico Hülkenberg', 'audi'], ['bortoleto', 5, 'BOR', 'Gabriel Bortoleto', 'audi'],
  ['gasly', 10, 'GAS', 'Pierre Gasly', 'alpine'], ['colapinto', 43, 'COL', 'Franco Colapinto', 'alpine'],
  ['perez', 11, 'PER', 'Sergio Pérez', 'cadillac'], ['bottas', 77, 'BOT', 'Valtteri Bottas', 'cadillac'],
] as [string, number, string, string, string][]).map(([driver_id, number, code, name, team_id]) => ({ driver_id, number, code, name, team_id }))

export const teamOf = (d: Driver) => TEAMS.find((t) => t.team_id === d.team_id)!
