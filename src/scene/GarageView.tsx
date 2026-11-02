import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useProgress } from '@react-three/drei'
import * as THREE from 'three'
import { circuits } from '../data/circuits'
import { COMPOUNDS, tyrePerf } from '../data/tyre-model'
import type { Compound } from '../data/types'
import { NIGHT_RACES, racesAt, toConditions } from '../data/weather'
import { TYRE_COLOR, TYRE_LETTER, TYRE_NAME } from '../data/tyres'
import { CREDITS, LANDMARKS, paletteFor } from './places'
import { Showroom, type Stage } from './Showroom'
import { TYRE_INFO } from './tyre-info'

const PANEL = 440
// Landmark circuits first: they are the showcase.
const ORDER = [...circuits].sort((a, b) => Number(!(a.circuit_id in LANDMARKS)) - Number(!(b.circuit_id in LANDMARKS)))
const CHAPTERS = ['Circuit', 'Tyres']
const pad = (n: number, w = 2) => String(n).padStart(w, '0')
const toChapter = (i: number) => window.scrollTo({ top: i * window.innerHeight, behavior: 'smooth' })

export function GarageView() {
  const [ci, setCi] = useState(() => ORDER.findIndex((c) => c.circuit_id === 'vegas'))
  const [compound, setCompound] = useState<Compound>('SOFT')
  const [preview, setPreview] = useState<Compound>('SOFT')
  const [chapter, setChapter] = useState(0)
  const [entered, setEntered] = useState(false)
  const circuit = ORDER[ci], pal = paletteFor(circuit.circuit_id)
  const races = useMemo(() => racesAt(circuit.circuit_id), [circuit])
  const w = races[0], cond = toConditions(w)
  const stage = useRef<Stage>({ chapter: 0, pointer: new THREE.Vector2(), hoverTyre: false })
  const hotspot = useRef<HTMLButtonElement>(null)
  const cursor = useRef<HTMLDivElement>(null)

  // Scroll drives the 3D camera through the stage ref; React only hears about whole chapters.
  useEffect(() => {
    const onScroll = () => {
      const c = THREE.MathUtils.clamp(window.scrollY / window.innerHeight, 0, CHAPTERS.length - 1)
      stage.current.chapter = c
      setChapter(Math.round(c))
    }
    const onMove = (e: PointerEvent) => {
      stage.current.pointer.set((e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2)
      const el = cursor.current
      if (el) {
        el.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`
        const onUi = (e.target as Element).closest?.('button, a, aside')
        el.dataset.mode = onUi ? 'off' : stage.current.hoverTyre ? 'tyre' : stage.current.chapter < 0.4 ? 'drag' : 'off'
      }
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true }); window.addEventListener('pointermove', onMove)
    return () => { window.removeEventListener('scroll', onScroll); window.removeEventListener('pointermove', onMove) }
  }, [])

  const openTyres = useCallback(() => { setPreview(compound); toChapter(1) }, [compound])
  const step = (d: number) => setCi((i) => (i + d + ORDER.length) % ORDER.length)
  const fit = () => { setCompound(preview); toChapter(0) }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!entered) return
      if (chapter === 0 && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) step(e.key === 'ArrowRight' ? 1 : -1)
      else if (chapter === 1 && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        e.preventDefault()
        setPreview((c) => COMPOUNDS[(COMPOUNDS.indexOf(c) + (e.key === 'ArrowDown' ? 1 : -1) + COMPOUNDS.length) % COMPOUNDS.length])
      } else if (chapter === 1 && e.key === 'Enter') fit()
      else if (e.key === 'Escape') toChapter(0)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div className={`garage ch-${chapter} ${entered ? 'entered' : ''}`} style={{ ['--accent' as string]: pal.accent }}>
      <Showroom circuitId={circuit.circuit_id} title={circuit.name} compound={compound} preview={preview} tyresActive={chapter === 1}
        panelPx={PANEL} stage={stage} hotspot={hotspot} onTyres={openTyres} onPick={(c) => { setPreview(c); toChapter(1) }} />

      {/* Corner chrome */}
      <header className="g-top">
        <span className="g-brand"><img src="/f1-logo.svg" alt="F1" /> Garage</span>
        <span className="g-bracket">[ {pad(chapter + 1, 3)} · {CHAPTERS[chapter]} ]</span>
        <span className="g-bracket">[ {pad(ci + 1)} / {ORDER.length} ]</span>
        <span className="g-bracket dim">[ Prototype ]</span>
      </header>

      <button ref={hotspot} className="g-pin" onClick={openTyres} style={{ ['--tyre' as string]: TYRE_COLOR[compound] }}>
        <span>[ Tyres · {TYRE_NAME[compound]} ]</span><i />
      </button>
      <div ref={cursor} className="g-cursor" aria-hidden><span className="drag">Hold and drag</span><span className="tyre">Tyres</span></div>

      <main className="g-chapters">
        {/* 001 Circuit. The name itself is 3D, standing behind the car. */}
        <section className="g-ch" aria-label="Circuit">
          <div className="g-foot">
            <div className="g-facts" key={circuit.circuit_id}>
              <p className="g-kicker">001 — {NIGHT_RACES.has(circuit.circuit_id) ? 'Night race' : 'Day race'}</p>
              <p className="g-full">{circuit.full_name}</p>
              <dl>
                <div><dt>Length</dt><dd>{(circuit.length_m / 1000).toFixed(3)} km</dd></div>
                <div><dt>Laps</dt><dd>{circuit.race_laps}</dd></div>
                <div><dt>Track</dt><dd>{w ? `${w.track_temperature.avg.toFixed(0)}°C` : '—'}</dd></div>
                <div><dt>Conditions</dt><dd>{w?.condition ?? 'No data'}</dd></div>
              </dl>
            </div>
            <button className="g-scroll" onClick={() => toChapter(1)}>Scroll for tyres ↓</button>
            <nav className="g-switch" aria-label="Circuit">
              <button onClick={() => step(-1)} aria-label="Previous circuit">[ ← ]</button>
              <span><b>{ORDER[(ci + ORDER.length - 1) % ORDER.length].name}</b><em>{circuit.name}</em><b>{ORDER[(ci + 1) % ORDER.length].name}</b></span>
              <button onClick={() => step(1)} aria-label="Next circuit">[ → ]</button>
            </nav>
          </div>
        </section>

        {/* 002 Tyres. The camera has arced over to the wall; the panel reads like an editorial spread. */}
        <section className="g-ch" aria-label="Tyres">
          <aside className="g-spread" style={{ width: PANEL }}>
            <div className="g-head"><span className="g-num">002</span><span className="g-word">Tyres</span></div>
            <ol className="g-list" role="listbox" aria-label="Compound">
              {COMPOUNDS.map((c, i) => (
                <li key={c}>
                  <button role="option" aria-selected={c === preview} onClick={() => setPreview(c)} style={{ ['--tyre' as string]: TYRE_COLOR[c] }}>
                    <small>{pad(i + 1)}</small><span>{TYRE_NAME[c]}</span><i>{TYRE_LETTER[c]}</i>{c === compound && <em>[ Fitted ]</em>}
                  </button>
                </li>
              ))}
            </ol>
            <TyreDetail c={preview} circuit={circuit.name} laps={circuit.race_laps} cond={cond} hasData={!!w} />
            <button className="g-fit" disabled={preview === compound} onClick={fit}>
              {preview === compound ? '[ Fitted ]' : `[ Fit ${TYRE_NAME[preview]} ]`}
            </button>
          </aside>
        </section>
      </main>

      <p className="g-credit">
        Car: <a href="https://sketchfab.com/3d-models/2026-ferrari-sf-26-e5ca6cecdc42449283f4bed27360f2a7" target="_blank" rel="noreferrer">“2026 Ferrari SF-26”</a> by{' '}
        <a href="https://sketchfab.com/Tyler_Dave" target="_blank" rel="noreferrer">Dave Love</a>,{' '}
        <a href="http://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>
        {(CREDITS[circuit.circuit_id] ?? []).map((c) => (
          <span key={c.url}> · <a href={c.url} target="_blank" rel="noreferrer">“{c.title}”</a> by <a href={c.authorUrl} target="_blank" rel="noreferrer">{c.author}</a></span>
        ))}
      </p>

      <Gate entered={entered} onEnter={() => setEntered(true)} />
    </div>
  )
}

/** Loading gate: a big counter while the models stream in, then [ Enter ]. */
function Gate({ entered, onEnter }: { entered: boolean; onEnter: () => void }) {
  const { progress, active } = useProgress()
  const ready = !active && progress >= 100
  useEffect(() => {
    document.documentElement.style.overflow = entered ? '' : 'hidden'
    if (!ready || entered) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Enter') onEnter() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ready, entered, onEnter])
  return (
    <div className={`g-gate ${entered ? 'gone' : ''}`} aria-hidden={entered}>
      <span className="g-bracket">[ F1 · Garage ]</span>
      <b className="g-count">{pad(Math.round(progress), 3)}</b>
      <button className="g-enter" disabled={!ready} onClick={onEnter}>{ready ? '[ Enter ]' : '[ Loading ]'}</button>
    </div>
  )
}

function TyreDetail({ c, circuit, laps, cond, hasData }: { c: Compound; circuit: string; laps: number; cond: ReturnType<typeof toConditions>; hasData: boolean }) {
  const info = TYRE_INFO[c]
  const perf = COMPOUNDS.map((x) => ({ x, ...tyrePerf(x, cond) }))
  const best = Math.min(...perf.map((q) => q.pace)), mine = perf.find((q) => q.x === c)!
  const fastest = mine.pace - best < 0.05
  return (
    <div className="g-detail" key={c} style={{ ['--tyre' as string]: TYRE_COLOR[c] }}>
      <p className="g-tagline">{info.tagline}</p>
      <div className="g-here">
        <div><b>{fastest ? 'Best' : `+${(mine.pace - best).toFixed(1)}`}</b><span>{fastest ? 'fastest tyre here' : 's / lap vs the best'}</span></div>
        <div><b>{Math.round(mine.life * laps)}</b><span>laps before it falls off</span></div>
      </div>
      <small className="g-ctx">At {circuit} · {hasData ? `${cond.track_temperature.toFixed(0)}°C track${cond.wetness > 0.05 ? ', wet' : ''}` : 'dry baseline'}</small>
      <ul className="g-ratings">
        {info.ratings.map(([k, v]) => <li key={k}><span>{k}</span><i><b style={{ width: `${v * 10}%` }} /></i><em>{pad(v)}</em></li>)}
      </ul>
      <div className="g-pc">
        <ul><li className="h">[ + ]</li>{info.pros.map((t) => <li key={t}>{t}</li>)}</ul>
        <ul><li className="h">[ − ]</li>{info.cons.map((t) => <li key={t}>{t}</li>)}</ul>
      </div>
      <small className="g-ctx">Characteristics: Pirelli. Lap-time numbers: demo tyre model with this circuit's latest real race weather.</small>
    </div>
  )
}
