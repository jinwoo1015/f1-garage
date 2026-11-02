import { useState, type ReactNode } from 'react'
import type { LapRow, UsageLap, WindowPoint } from '../data/insights'
import { buildStints } from '../data/mock-simulator'
import { TYRE_COLOR, TYRE_LETTER, TYRE_NAME } from '../data/tyres'
import type { Compound } from '../data/types'

// Editorial charts on the dark page (#050507), built to the dataviz mark specs: 2px lines, >=8px markers with a
// 2px surface ring, columns capped at 24px with 4px rounded data-ends, hairline solid grid, selective direct labels,
// text in ink tokens (never the series colour), a hover tooltip on every chart and a screen-reader table.
const SURFACE = '#050507', GRID = 'rgba(243,239,232,.14)', MUTED = 'rgba(243,239,232,.45)', NEUTRAL = 'rgba(243,239,232,.32)'
const W = 400

function Frame({ h, children, tip, onMove, onLeave, label, table }: {
  h: number; children: ReactNode; tip: { x: number; y: number; text: string } | null
  onMove: (x: number, y: number) => void; onLeave: () => void; label: string; table: ReactNode
}) {
  return (
    <figure className="g-chart">
      <svg viewBox={`0 0 ${W} ${h}`} role="img" aria-label={label}
        onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); onMove(((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * h) }}
        onPointerLeave={onLeave}>
        {children}
      </svg>
      {tip && <div className="g-tip" style={{ left: `${(tip.x / W) * 100}%`, top: `${(tip.y / h) * 100}%` }}>{tip.text}</div>}
      <div className="sr"><table>{table}</table></div>
    </figure>
  )
}

const axisText = { fill: MUTED, fontSize: 9, fontFamily: 'JetBrains Mono, monospace' } as const

/** 004: your position at the end of each lap, drawn up to the current lap. P1 at the top. */
export function PositionChart({ rows, upto, color }: { rows: LapRow[]; upto: number; color: string }) {
  const [hover, setHover] = useState<number | null>(null)
  const h = 170, L = 28, R = 12, T = 10, B = 22, n = rows.length
  const maxP = Math.max(8, ...rows.map((r) => r.pos)) + 1
  const x = (lap: number) => L + ((lap - 1) / Math.max(1, n - 1)) * (W - L - R)
  const y = (p: number) => T + ((p - 1) / (maxP - 1)) * (h - T - B)
  const shown = rows.filter((r) => r.lap <= upto)
  const d = shown.map((r, i) => `${i ? 'L' : 'M'}${x(r.lap).toFixed(1)} ${y(r.pos).toFixed(1)}`).join(' ')
  const now = shown.at(-1), hv = hover != null ? rows[hover - 1] : null
  return (
    <Frame h={h} label={`Position by lap, ${n} laps`} onLeave={() => setHover(null)}
      onMove={(px) => setHover(Math.min(upto, Math.max(1, Math.round(1 + ((px - L) / (W - L - R)) * (n - 1)))))}
      tip={hv && hv.lap <= upto ? { x: x(hv.lap), y: y(hv.pos), text: `Lap ${hv.lap} · P${hv.pos} · ${TYRE_NAME[hv.compound]}${hv.pitted ? ' · pit' : ''}` } : null}
      table={<tbody>{rows.map((r) => <tr key={r.lap}><td>Lap {r.lap}</td><td>P{r.pos}</td><td>{r.compound}</td></tr>)}</tbody>}>
      {[1, 5, 10, 15, 20].filter((p) => p <= maxP).map((p) => (
        <g key={p}><line x1={L} x2={W - R} y1={y(p)} y2={y(p)} stroke={GRID} /><text x={L - 6} y={y(p) + 3} textAnchor="end" {...axisText}>P{p}</text></g>
      ))}
      {Array.from({ length: Math.floor(n / 10) + 1 }, (_, i) => Math.max(1, i * 10)).map((lap) => (
        <text key={lap} x={x(lap)} y={h - 6} textAnchor="middle" {...axisText}>{lap === 1 ? 'L1' : lap}</text>
      ))}
      <path d={d} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      {shown.filter((r) => r.pitted).map((r) => <circle key={r.lap} cx={x(r.lap)} cy={y(r.pos)} r={4} fill={SURFACE} stroke={color} strokeWidth={2} />)}
      {now && <circle cx={x(now.lap)} cy={y(now.pos)} r={5} fill={color} stroke={SURFACE} strokeWidth={2} />}
      {hv && hv.lap <= upto && <line x1={x(hv.lap)} x2={x(hv.lap)} y1={T} y2={h - B} stroke={MUTED} />}
    </Frame>
  )
}

/** 005: where you finished across all simulated races. One column per position; podium positions in the accent. */
export function Histogram({ positions, thisRace, color }: { positions: number[]; thisRace: number; color: string }) {
  const [hover, setHover] = useState<number | null>(null)
  const top = Math.max(10, ...positions) + 1, h = 150, L = 6, B = 22, T = 18
  const counts = Array.from({ length: top }, (_, i) => positions.filter((p) => p === i + 1).length)
  const peak = Math.max(...counts), slot = (W - L * 2) / top, bw = Math.min(24, slot - 2)
  const cx = (i: number) => L + slot * i + slot / 2
  const bar = (i: number) => (counts[i] / peak) * (h - T - B)
  const col = (i: number) => {
    const ht = bar(i), x0 = cx(i) - bw / 2, y0 = h - B - ht, r = Math.min(4, ht)
    return ht <= 0 ? '' : `M${x0} ${h - B}V${y0 + r}Q${x0} ${y0} ${x0 + r} ${y0}H${x0 + bw - r}Q${x0 + bw} ${y0} ${x0 + bw} ${y0 + r}V${h - B}Z`
  }
  return (
    <Frame h={h} label={`Finishing position over ${positions.length} simulated races`} onLeave={() => setHover(null)}
      onMove={(px) => setHover(Math.min(top - 1, Math.max(0, Math.floor((px - L) / slot))))}
      tip={hover != null ? { x: cx(hover), y: h - B - bar(hover) - 4, text: `P${hover + 1} · ${counts[hover]} of ${positions.length} races` } : null}
      table={<tbody>{counts.map((c, i) => <tr key={i}><td>P{i + 1}</td><td>{c}</td></tr>)}</tbody>}>
      <line x1={L} x2={W - L} y1={h - B} y2={h - B} stroke={GRID} />
      {counts.map((_, i) => <path key={i} d={col(i)} fill={i < 3 ? color : NEUTRAL} opacity={hover == null || hover === i ? 1 : 0.55} />)}
      {counts.map((c, i) => c === peak && <text key={`v${i}`} x={cx(i)} y={h - B - bar(i) - 5} textAnchor="middle" {...axisText}>{c}</text>)}
      {[0, 2, 4, 9, 14, 19].filter((i) => i < top).map((i) => <text key={i} x={cx(i)} y={h - 8} textAnchor="middle" {...axisText}>P{i + 1}</text>)}
      <text x={cx(thisRace - 1)} y={h - B + 9} textAnchor="middle" fill="#f3efe8" fontSize={9}>▲</text>
      <text x={cx(1)} y={10} textAnchor="middle" {...axisText}>Podium</text>
    </Frame>
  )
}

export interface DeltaRow { key: string; label: string; delta: number; mine: boolean }

/** 006: seconds lost against the best strategy found. Yours in the accent; the rest neutral. */
export function DeltaBars({ rows, color }: { rows: DeltaRow[]; color: string }) {
  const [hover, setHover] = useState<number | null>(null)
  const rowH = 30, h = rows.length * rowH + 6, L = 168, R = 56 // L fits a three-stop label (S-M-H-S · L13 · L25 · L38)
  const max = Math.max(1, ...rows.map((r) => r.delta))
  const len = (d: number) => Math.max(2, (d / max) * (W - L - R))
  return (
    <Frame h={h} label="Seconds lost against the best strategy" onLeave={() => setHover(null)}
      onMove={(_, py) => setHover(Math.min(rows.length - 1, Math.max(0, Math.floor(py / rowH))))}
      tip={hover != null ? { x: L + len(rows[hover].delta), y: hover * rowH + 6, text: `${rows[hover].label} · ${rows[hover].delta < 0.05 ? 'best' : `+${rows[hover].delta.toFixed(1)} s`}` } : null}
      table={<tbody>{rows.map((r) => <tr key={r.key}><td>{r.label}</td><td>{r.delta.toFixed(1)} s</td></tr>)}</tbody>}>
      <line x1={L} x2={L} y1={0} y2={h} stroke={GRID} />
      {rows.map((r, i) => {
        const y0 = i * rowH + 8, bh = 14, w = len(r.delta)
        return (
          <g key={r.key} opacity={hover == null || hover === i ? 1 : 0.6}>
            <text x={L - 10} y={y0 + 11} textAnchor="end" fill={r.mine ? "#f3efe8" : MUTED} fontSize={9} fontFamily="JetBrains Mono, monospace">{r.label}</text>
            <path d={`M${L} ${y0}H${L + w - 4}Q${L + w} ${y0} ${L + w} ${y0 + 4}V${y0 + bh - 4}Q${L + w} ${y0 + bh} ${L + w - 4} ${y0 + bh}H${L}Z`} fill={r.mine ? color : NEUTRAL} />
            <text x={L + w + 6} y={y0 + 11} fill={r.mine ? '#f3efe8' : MUTED} fontSize={10} fontFamily="JetBrains Mono, monospace">{r.delta < 0.05 ? 'Best' : `+${r.delta.toFixed(1)}s`}</text>
          </g>
        )
      })}
    </Frame>
  )
}

/** 006: average race time against the lap of the first stop. The dip is the window; your lap and the best marked. */
export function WindowChart({ points, best, mine, color }: { points: WindowPoint[]; best: number; mine: number; color: string }) {
  const [hover, setHover] = useState<number | null>(null)
  if (points.length < 2) return null
  const h = 160, L = 32, R = 12, T = 22, B = 22
  const lo = points[0].lap, hi = points.at(-1)!.lap, max = Math.max(1, ...points.map((p) => p.delta))
  const x = (lap: number) => L + ((lap - lo) / (hi - lo)) * (W - L - R)
  const y = (d: number) => h - B - (d / max) * (h - T - B) // seconds lost go up: the window is the valley
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.lap).toFixed(1)} ${y(p.delta).toFixed(1)}`).join(' ')
  const hv = hover != null ? points[hover] : null
  const mineIn = mine >= lo && mine <= hi
  return (
    <Frame h={h} label="Race time against the lap of the first stop" onLeave={() => setHover(null)}
      onMove={(px) => { const lap = lo + ((px - L) / (W - L - R)) * (hi - lo); setHover(points.reduce((b, p, i) => (Math.abs(p.lap - lap) < Math.abs(points[b].lap - lap) ? i : b), 0)) }}
      tip={hv ? { x: x(hv.lap), y: y(hv.delta), text: `Stop on lap ${hv.lap} · ${hv.delta < 0.05 ? 'best' : `+${hv.delta.toFixed(1)} s`}` } : null}
      table={<tbody>{points.map((p) => <tr key={p.lap}><td>Lap {p.lap}</td><td>+{p.delta.toFixed(1)} s</td></tr>)}</tbody>}>
      {[0, max / 2, max].map((d) => (
        <g key={d}><line x1={L} x2={W - R} y1={y(d)} y2={y(d)} stroke={GRID} /><text x={L - 6} y={y(d) + 3} textAnchor="end" {...axisText}>{d === 0 ? '0' : `+${d.toFixed(0)}s`}</text></g>
      ))}
      {[lo, Math.round((lo + hi) / 2), hi].map((l) => <text key={l} x={x(l)} y={h - 6} textAnchor="middle" {...axisText}>L{l}</text>)}
      <path d={`${line}L${x(hi)} ${h - B}L${x(lo)} ${h - B}Z`} fill={color} opacity={0.1} />
      <path d={line} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(best)} cy={y(0)} r={4} fill={color} stroke={SURFACE} strokeWidth={2} />
      <text x={x(best)} y={y(0) - 10} textAnchor="middle" fill="#f3efe8" fontSize={9} fontFamily="JetBrains Mono, monospace">Best · L{best}</text>
      {mineIn && <><line x1={x(mine)} x2={x(mine)} y1={T} y2={h - B} stroke="#f3efe8" strokeWidth={1} />
        <text x={x(mine) + 4} y={T + 6} fill="#f3efe8" fontSize={9} fontFamily="JetBrains Mono, monospace">You · L{mine}</text></>}
      {hv && <line x1={x(hv.lap)} x2={x(hv.lap)} y1={T} y2={h - B} stroke={MUTED} />}
    </Frame>
  )
}

const STACK: Compound[] = ['SOFT', 'MEDIUM', 'HARD', 'INTERMEDIATE', 'WET'] // bottom to top

/**
 * 004: which tyre the field has run on each lap here (100% stacked, one column per lap), with your plan as a strip
 * on the same lap axis underneath. Tyre colours carry identity, so the legend spells out each letter and name.
 */
export function UsageChart({ usage, compounds, pits }: { usage: UsageLap[]; compounds: Compound[]; pits: number[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const n = usage.length, h = 150, L = 30, R = 6, T = 6, B = 40, ph = h - T - B
  const bw = (W - L - R) / n, x = (lap: number) => L + (lap - 1) * bw
  const used = STACK.filter((c) => usage.some((u) => (u.share[c] ?? 0) > 0))
  const mine = buildStints(n, compounds, pits)
  const onLap = (lap: number) => mine.find((s) => lap >= s.lap_start && lap <= s.lap_end)?.compound
  const hv = hover != null ? usage[hover - 1] : null
  const tipText = (u: UsageLap) => `Lap ${u.lap} · ${used.map((c) => `${TYRE_LETTER[c]} ${Math.round((u.share[c] ?? 0) * 100)}%`).join(' · ')} · you ${TYRE_LETTER[onLap(u.lap) ?? compounds[0]]}`
  return (
    <>
      <ul className="g-legend">{used.map((c) => <li key={c} style={{ ['--tyre' as string]: TYRE_COLOR[c] }}><i />{TYRE_NAME[c]}</li>)}</ul>
      <Frame h={h} label={`Share of historical starts on each tyre, by lap, ${n} laps`} onLeave={() => setHover(null)}
        onMove={(px) => setHover(Math.min(n, Math.max(1, Math.floor((px - L) / bw) + 1)))}
        tip={hv ? { x: x(hv.lap) + bw / 2, y: T, text: tipText(hv) } : null}
        table={<tbody>{usage.map((u) => <tr key={u.lap}><td>Lap {u.lap}</td>{used.map((c) => <td key={c}>{TYRE_NAME[c]} {Math.round((u.share[c] ?? 0) * 100)}%</td>)}<td>Your plan {onLap(u.lap)}</td></tr>)}</tbody>}>
        {[0, 0.5, 1].map((v) => (
          <g key={v}><line x1={L} x2={W - R} y1={T + ph * (1 - v)} y2={T + ph * (1 - v)} stroke={GRID} /><text x={L - 6} y={T + ph * (1 - v) + 3} textAnchor="end" {...axisText}>{v * 100}%</text></g>
        ))}
        {usage.map((u) => {
          let acc = 0
          return (
            <g key={u.lap} opacity={hover == null || hover === u.lap ? 1 : 0.55}>
              {used.map((c) => {
                const v = u.share[c] ?? 0, y0 = T + ph * (1 - acc - v)
                acc += v
                return v > 0 ? <rect key={c} x={x(u.lap) + 0.5} y={y0} width={Math.max(1, bw - 1)} height={Math.max(0, ph * v - 1)} fill={TYRE_COLOR[c]} /> : null
              })}
            </g>
          )
        })}
        <text x={L - 6} y={h - B + 16} textAnchor="end" {...axisText}>You</text>
        {mine.map((st) => (
          <rect key={st.stint_number} x={x(st.lap_start) + 0.5} y={h - B + 10} width={Math.max(1, (st.lap_end - st.lap_start + 1) * bw - 2)} height={8} rx={2} fill={TYRE_COLOR[st.compound]} />
        ))}
        {Array.from({ length: Math.floor(n / 10) + 1 }, (_, i) => Math.max(1, i * 10)).map((lap) => (
          <text key={lap} x={x(lap) + bw / 2} y={h - 6} textAnchor="middle" {...axisText}>{lap === 1 ? 'L1' : lap}</text>
        ))}
        {hv && <line x1={x(hv.lap) + bw / 2} x2={x(hv.lap) + bw / 2} y1={T} y2={h - B + 20} stroke={MUTED} />}
      </Frame>
    </>
  )
}
