import { useEffect, useMemo, useRef, useState } from 'react'
import { Loader } from '@react-three/drei'
import { circuits } from '../data/circuits'
import { COMPOUNDS, tyrePerf } from '../data/tyre-model'
import type { Compound } from '../data/types'
import { NIGHT_RACES, racesAt, toConditions } from '../data/weather'
import { TYRE_COLOR, TYRE_LETTER, TYRE_NAME } from '../data/tyres'
import { CREDITS, LANDMARKS } from './Backdrops'
import { Showroom, type Focus } from './Showroom'
import { TYRE_INFO } from './tyre-info'

const PANEL = 420

// Landmark circuits first: they are the showcase.
const ORDER = [...circuits].sort((a, b) => Number(!(a.circuit_id in LANDMARKS)) - Number(!(b.circuit_id in LANDMARKS)))

const outlinePath = (pts: [number, number][]) => pts.map(([x, z], i) => `${i ? 'L' : 'M'}${(x * 40 + 50).toFixed(1)} ${(z * 40 + 50).toFixed(1)}`).join(' ') + 'Z'

export function GarageView() {
  const [ci, setCi] = useState(() => ORDER.findIndex((c) => c.circuit_id === 'vegas'))
  const [compound, setCompound] = useState<Compound>('SOFT')
  const [focus, setFocus] = useState<Focus>('home')
  const [preview, setPreview] = useState<Compound>('SOFT')
  const circuit = ORDER[ci]
  const races = useMemo(() => racesAt(circuit.circuit_id), [circuit])
  const cond = toConditions(races[0])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFocus('home')
      else if (focus === 'home' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) setCi((i) => (i + (e.key === 'ArrowRight' ? 1 : -1) + ORDER.length) % ORDER.length)
      else if (focus === 'tyres' && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        setPreview((c) => COMPOUNDS[(COMPOUNDS.indexOf(c) + (e.key === 'ArrowDown' ? 1 : -1) + COMPOUNDS.length) % COMPOUNDS.length])
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [focus])
  useEffect(() => { document.getElementById(`gc-${ci}`)?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }) }, [ci])

  const openTyres = () => { setPreview(compound); setFocus('tyres') }
  const hotspot = useRef<HTMLButtonElement>(null)
  const w = races[0]

  return (
    <div className={`garage focus-${focus}`}>
      <Showroom circuitId={circuit.circuit_id} compound={compound} focus={focus} preview={preview} panelPx={PANEL} hotspot={hotspot}
        onTyres={openTyres} onPick={(c) => { setPreview(c); setFocus('tyres') }} />
      {focus === 'home' && (
        <button ref={hotspot} className="hotspot" onClick={openTyres} style={{ ['--tyre' as string]: TYRE_COLOR[compound] }}>
          <i /><span><small>Tyres</small><b>{TYRE_NAME[compound]}</b></span><em>{TYRE_LETTER[compound]}</em>
        </button>
      )}

      <section className="g-hero" key={circuit.circuit_id}>
        <small>Grand Prix · {NIGHT_RACES.has(circuit.circuit_id) ? 'Night race' : 'Day race'}</small>
        <h1>{circuit.name}</h1>
        <p>{circuit.full_name}</p>
        <dl>
          <div><dt>Length</dt><dd>{(circuit.length_m / 1000).toFixed(3)} km</dd></div>
          <div><dt>Laps</dt><dd>{circuit.race_laps}</dd></div>
          <div><dt>Track</dt><dd>{w ? `${w.track_temperature.avg.toFixed(0)}°C · ${w.condition}` : 'no data'}</dd></div>
        </dl>
      </section>

      <nav className="g-menu" aria-label="Garage">
        <button onClick={() => setFocus('home')} aria-current={focus === 'home'}><i>01</i>Circuit</button>
        <button onClick={openTyres} aria-current={focus === 'tyres'}><i>02</i>Tyres <span className="tyre-chip" style={{ ['--tyre' as string]: TYRE_COLOR[compound] }}>{TYRE_LETTER[compound]}</span></button>
      </nav>

      {focus === 'home' && (
        <div className="g-strip" role="listbox" aria-label="Circuit">
          {ORDER.map((c, i) => (
            <button key={c.circuit_id} id={`gc-${i}`} role="option" aria-selected={i === ci} onClick={() => setCi(i)}>
              <svg viewBox="0 0 100 100" aria-hidden><path d={outlinePath(c.outline)} /></svg>
              <b>{c.name}</b>
              <small>{LANDMARKS[c.circuit_id] ?? `${c.race_laps} laps`}</small>
            </button>
          ))}
        </div>
      )}
      <Loader containerStyles={{ background: '#05070b' }} barStyles={{ background: 'var(--accent)' }} dataInterpolation={(p) => `Loading SF-26 · ${p.toFixed(0)}%`} />
      <p className="g-credit">
        Car: <a href="https://sketchfab.com/3d-models/2026-ferrari-sf-26-e5ca6cecdc42449283f4bed27360f2a7" target="_blank" rel="noreferrer">“2026 Ferrari SF-26”</a> by{' '}
        <a href="https://sketchfab.com/Tyler_Dave" target="_blank" rel="noreferrer">Dave Love</a>,{' '}
        <a href="http://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>
        {(CREDITS[circuit.circuit_id] ?? []).map((c) => (
          <span key={c.url}> · <a href={c.url} target="_blank" rel="noreferrer">“{c.title}”</a> by <a href={c.authorUrl} target="_blank" rel="noreferrer">{c.author}</a></span>
        ))}
      </p>
      {focus === 'home' && <p className="g-hint"><kbd>←</kbd><kbd>→</kbd> circuit · drag to look around · click a tyre</p>}

      {focus === 'tyres' && (
        <aside className="g-tyres" style={{ width: PANEL }} aria-label="Tyre compounds">
          <header><small>Tyre selection · {circuit.name}</small><button className="ghost" onClick={() => setFocus('home')}>Back <kbd>Esc</kbd></button></header>
          <div className="g-compounds" role="tablist">
            {COMPOUNDS.map((c) => (
              <button key={c} role="tab" aria-selected={c === preview} onClick={() => setPreview(c)} style={{ ['--tyre' as string]: TYRE_COLOR[c] }}>
                <span className="ring">{TYRE_LETTER[c]}</span><small>{TYRE_NAME[c]}</small>{c === compound && <em>Fitted</em>}
              </button>
            ))}
          </div>
          <TyreDetail c={preview} circuit={circuit.name} laps={circuit.race_laps} cond={cond} hasData={!!w} />
          <button className="cta" disabled={preview === compound} onClick={() => { setCompound(preview); setFocus('home') }}>
            {preview === compound ? 'Fitted' : `Fit ${TYRE_NAME[preview]}`}
          </button>
        </aside>
      )}
    </div>
  )
}

function TyreDetail({ c, circuit, laps, cond, hasData }: { c: Compound; circuit: string; laps: number; cond: ReturnType<typeof toConditions>; hasData: boolean }) {
  const info = TYRE_INFO[c]
  const perf = COMPOUNDS.map((x) => ({ x, ...tyrePerf(x, cond) }))
  const best = Math.min(...perf.map((q) => q.pace)), mine = perf.find((q) => q.x === c)!
  return (
    <div className="g-detail" key={c} style={{ ['--tyre' as string]: TYRE_COLOR[c] }}>
      <h2>{TYRE_NAME[c]}</h2>
      <p className="tagline">{info.tagline}</p>
      <ul className="ratings">
        {info.ratings.map(([k, v]) => <li key={k}><span>{k}</span><i><b style={{ width: `${v * 10}%` }} /></i><em className="mono">{v}</em></li>)}
      </ul>
      <div className="pc">
        <ul><li className="h">Pros</li>{info.pros.map((t) => <li key={t}>{t}</li>)}</ul>
        <ul><li className="h">Cons</li>{info.cons.map((t) => <li key={t}>{t}</li>)}</ul>
      </div>
      <div className="here">
        <small>At {circuit} · {hasData ? `${cond.track_temperature.toFixed(0)}°C track${cond.wetness > 0.05 ? ', wet' : ''}` : 'dry baseline'}</small>
        <div><b className="mono">{mine.pace - best < 0.05 ? 'Fastest' : `+${(mine.pace - best).toFixed(1)} s`}</b><span>per lap vs the best tyre</span></div>
        <div><b className="mono">~{Math.round(mine.life * laps)}</b><span>laps before it falls off</span></div>
      </div>
      <small className="muted source">Characteristics: Pirelli. Lap-time numbers: demo tyre model with this circuit's latest real race weather.</small>
    </div>
  )
}
