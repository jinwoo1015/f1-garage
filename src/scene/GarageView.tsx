import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { useProgress } from '@react-three/drei'
import * as THREE from 'three'
import { circuits } from '../data/circuits'
import { DRIVERS, TEAMS, teamOf } from '../data/grid'
import { pitWindow, positionsByLap } from '../data/insights'
import { finishOrder, simulateRace, stateAt } from '../data/mock-race'
import { idealPitLaps, signature, simulate } from '../data/mock-simulator'
import { outcome, rankStrategies, RUNS, type Outcome } from '../data/strategy-options'
import { bestFor, COMPOUNDS, crossovers, tyrePerf, type Conditions } from '../data/tyre-model'
import { DRY, type Circuit, type Compound } from '../data/types'
import { NIGHT_RACES, racesAt, toConditions, type RaceWeather } from '../data/weather'
import { TYRE_COLOR, TYRE_LETTER, TYRE_NAME } from '../data/tyres'
import { DeltaBars, Histogram, PositionChart, WindowChart } from './charts'
import { CREDITS, LANDMARKS, paletteFor } from './places'
import { Showroom, type PodiumStep, type Stage } from './Showroom'
import { TYRE_INFO } from './tyre-info'

const PANEL = 440
// Landmark circuits first: they are the showcase.
const ORDER = [...circuits].sort((a, b) => Number(!(a.circuit_id in LANDMARKS)) - Number(!(b.circuit_id in LANDMARKS)))
const CHAPTERS = ['Circuit', 'Tyres', 'Strategy', 'Race', 'Result', 'Options']
const RACE = 3, RACE_HOLD = 0.78 // the race chapter is tall: the first 78% of its scroll scrubs the race, then the camera moves on
const pad = (n: number, w = 2) => String(n).padStart(w, '0')
const pct = (x: number) => `${Math.round(x * 100)}%`
const planLabel = (compounds: Compound[], pits: number[]) => `${signature(compounds)}${pits.length ? ` · L${pits.join(' · L')}` : ''}`

/** A sensible plan for n stops that starts on `first`: dry races alternate to a different slick, wet races stay on wets. */
function planFor(circuit: Circuit, first: Compound, n: number, cond: Conditions) {
  const wet = bestFor(cond) !== 'SLICK'
  const order: Compound[] = wet ? ['INTERMEDIATE', 'INTERMEDIATE', 'INTERMEDIATE'] : (['HARD', 'MEDIUM', 'SOFT'] as Compound[]).filter((c) => c !== first)
  const compounds = [first, ...Array.from({ length: n }, (_, i) => order[i % order.length])]
  return { compounds, pits: idealPitLaps(circuit.race_laps, n) }
}

export function GarageView() {
  const [ci, setCi] = useState(() => ORDER.findIndex((c) => c.circuit_id === 'vegas'))
  const circuit = ORDER[ci], pal = paletteFor(circuit.circuit_id)
  const races = useMemo(() => racesAt(circuit.circuit_id), [circuit])
  const [raceKey, setRaceKey] = useState<number>()
  const w = races.find((r) => r.session_key === raceKey) ?? races[0] // a new circuit falls back to its latest race
  const cond = useMemo(() => toConditions(w), [w])
  const [myId, setMyId] = useState('hamilton') // the SF-26 model wears #44
  const [plan, setPlan] = useState(() => planFor(circuit, 'SOFT', 1, cond))
  const compound = plan.compounds[0]
  const [preview, setPreview] = useState<Compound>('SOFT')
  const [chapter, setChapter] = useState(0)
  const [lap, setLap] = useState(1)
  const [entered, setEntered] = useState(false)
  const stage = useRef<Stage>({ chapter: 0, hold: 0, pointer: new THREE.Vector2(), hoverTyre: false, raceT: 0 })
  const sections = useRef<(HTMLElement | null)[]>([])
  const hotspot = useRef<HTMLButtonElement>(null)
  const cursor = useRef<HTMLDivElement>(null)
  const tag = useRef<HTMLDivElement>(null)

  // New circuit or race: same stop count with pit laps re-spaced for the distance; the tyres stay unless the weather
  // flips between dry and wet, which brings a plan that suits it.
  useEffect(() => {
    setPlan((p) => {
      const best = bestFor(cond), wet = best !== 'SLICK', n = p.compounds.length - 1
      return p.compounds.every((c) => DRY.includes(c) !== wet) ? { compounds: p.compounds, pits: idealPitLaps(circuit.race_laps, n) }
        : planFor(circuit, wet ? (best as Compound) : 'MEDIUM', n, cond)
    })
  }, [circuit, cond])

  // The numbers every insight chapter reads. Demo models; seed 0 is the race the 004 replay shows.
  // Heavy numbers follow a deferred copy of the plan, so sliders and tyre chips respond before the re-simulation.
  // The driver and the weather are deferred too: a new pick re-ranks every strategy (~300 races).
  const calm = useDeferredValue(plan), id = useDeferredValue(myId), wx = useDeferredValue(cond)
  const me = DRIVERS.find((d) => d.driver_id === id)!, team = teamOf(me)
  const sim = useMemo(() => simulateRace(circuit, id, calm.compounds, calm.pits, wx), [circuit, id, calm, wx])
  const rows = useMemo(() => positionsByLap(sim, id), [sim, id])
  const mine = useMemo(() => outcome(circuit, id, calm.compounds, calm.pits, wx), [circuit, id, calm, wx])
  const ranked = useMemo(() => rankStrategies(circuit, id, wx), [circuit, id, wx])
  const needWindow = chapter >= 4 // ~100 simulated races: only once you reach 005/006
  const pitWin = useMemo(() => (needWindow ? pitWindow(circuit, id, calm.compounds, calm.pits, wx) : { points: [], best: 0 }), [needWindow, circuit, id, calm, wx])
  const check = useMemo(() => simulate(circuit, calm.compounds, calm.pits, wx), [circuit, calm, wx])
  const order = useMemo(() => finishOrder(sim), [sim])
  const finish = order.findIndex((c) => c.driver.driver_id === id) + 1
  const podium: PodiumStep[] = order.slice(0, 3).map((c) => ({ code: c.driver.code, team: teamOf(c.driver).name, colour: teamOf(c.driver).colour, mine: c.driver.driver_id === id }))
  const myCar = sim.cars.find((c) => c.driver.driver_id === id)!

  // Scroll -> section index + fraction. The 3D camera reads it every frame through the stage ref; React hears whole
  // chapters and, during the race, whole laps.
  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY, tops = sections.current.map((el) => el?.offsetTop ?? 0)
      let i = 0
      while (i < tops.length - 1 && y >= tops[i + 1]) i++
      const f = i < tops.length - 1 ? THREE.MathUtils.clamp((y - tops[i]) / (tops[i + 1] - tops[i]), 0, 1) : 0
      Object.assign(stage.current, { chapter: i + f, hold: i === RACE ? RACE_HOLD : 0 })
      setChapter(i === RACE ? (f > 0.92 ? i + 1 : i) : f > 0.5 ? i + 1 : i)
      const race = i < RACE ? 0 : i === RACE ? Math.min(1, f / RACE_HOLD) : 1
      stage.current.raceT = race * myCar.finishTime
      const s = stateAt(myCar, stage.current.raceT), L = sim.lapLength
      setLap(Math.min(sim.laps, Math.max(1, Math.floor(s.a / L) + (race >= 1 ? 0 : 1))))
    }
    const onMove = (e: PointerEvent) => {
      stage.current.pointer.set((e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2)
      const el = cursor.current
      if (el) {
        el.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`
        const onUi = (e.target as Element).closest?.('button, a, aside, input, select, figure')
        const mode = onUi ? 'off' : stage.current.hoverTyre ? 'tyre' : stage.current.chapter < 0.4 ? 'drag' : 'off'
        el.dataset.mode = mode
        document.body.dataset.ring = mode === 'off' ? '' : 'on' // the system pointer hides only while the ring stands in for it
      }
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true }); window.addEventListener('pointermove', onMove)
    return () => { window.removeEventListener('scroll', onScroll); window.removeEventListener('pointermove', onMove) }
  }, [sim, myCar])

  const toChapter = (i: number) => window.scrollTo({ top: sections.current[i]?.offsetTop ?? 0, behavior: 'smooth' })
  const openTyres = useCallback(() => { setPreview(compound); toChapter(1) }, [compound])
  const step = (d: number) => setCi((i) => (i + d + ORDER.length) % ORDER.length)
  const fit = () => { setPlan((p) => ({ ...p, compounds: [preview, ...p.compounds.slice(1)] })); toChapter(0) }
  const setStops = (n: number) => setPlan((p) => planFor(circuit, p.compounds[0], n, cond))
  const setStint = (i: number, c: Compound) => setPlan((p) => ({ ...p, compounds: p.compounds.map((x, j) => (j === i ? c : x)) }))
  const setPit = (i: number, lapN: number) => setPlan((p) => ({ ...p, pits: p.pits.map((x, j) => (j === i ? lapN : x)) }))
  const applyPlan = (o: Outcome) => setPlan({ compounds: o.compounds, pits: o.pitLaps })
  const raceIt = (o: Outcome) => { applyPlan(o); toChapter(RACE) }
  const pickTeam = (t: string) => setMyId(DRIVERS.find((d) => d.team_id === t)!.driver_id)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!entered || (e.target as Element).closest?.('input, select')) return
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

  const best = ranked[0]
  const same = (o: Outcome) => o.signature === mine.signature && o.pitLaps.join() === calm.pits.join()
  const options = [...ranked.slice(0, 4), ...(ranked.slice(0, 4).some(same) ? [] : [mine])]
    .sort((a, b) => a.avgTime - b.avgTime)
    .map((o) => ({ key: o.signature + o.pitLaps.join(), label: planLabel(o.compounds, o.pitLaps), delta: o.avgTime - best.avgTime, mine: same(o) || o === mine }))
  const placeGain = mine.avgPos - best.avgPos, timeGain = mine.avgTime - best.avgTime
  const tied = same(best) || (placeGain < 0.2 && Math.abs(timeGain) < 1)
  const now = rows[Math.max(0, lap - 1)]
  const stop = myCar.stops.find((s) => s.lap === lap || s.lap === lap - 1)
  const spread = chapter === 1 || chapter === 2 || chapter >= 4

  return (
    <div className={`garage ch-${chapter} ${spread ? 'spread-on' : ''} ${entered ? 'entered' : ''}`} style={{ ['--accent' as string]: pal.accent, ['--chart' as string]: pal.chart, ['--team' as string]: team.colour }}>
      <Showroom circuitId={circuit.circuit_id} title={circuit.name} compound={compound} preview={preview} tyresActive={chapter === 1} racing={chapter === RACE}
        panelPx={PANEL} stage={stage} hotspot={hotspot} onTyres={openTyres} onPick={(c) => { setPreview(c); toChapter(1) }}
        sim={sim} myId={id} tag={tag} podium={podium} />

      <header className="g-top">
        <span className="g-brand"><img src="/f1-logo.svg" alt="F1" /> Garage</span>
        <span className="g-bracket">[ {pad(chapter + 1, 3)} · {CHAPTERS[chapter]} ]</span>
        <span className="g-bracket">[ {circuit.name}{w ? ` ${w.year}` : ''} · {me.code} · {planLabel(plan.compounds, plan.pits)} ]</span>
        <span className="g-bracket dim">[ Prototype · demo model ]</span>
      </header>

      <button ref={hotspot} className="g-pin" onClick={openTyres} style={{ ['--tyre' as string]: TYRE_COLOR[compound] }}>
        <span>[ Tyres · {TYRE_NAME[compound]} ]</span><i />
      </button>
      <div ref={tag} className="g-tag" aria-hidden><b>{me.number}</b>{me.code}<span>P{now?.pos ?? '—'}</span></div>
      <div ref={cursor} className="g-cursor" aria-hidden><span className="drag">Hold and drag</span><span className="tyre">Tyres</span></div>

      <main className="g-chapters">
        {/* 001 Circuit. The name itself is 3D, standing behind the car. */}
        <section ref={(el) => { sections.current[0] = el }} className="g-ch" aria-label="Circuit">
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
              <Setup races={races} race={w} onRace={setRaceKey} myId={myId} onDriver={setMyId} onTeam={pickTeam} />
            </div>
            <button className="g-scroll" onClick={() => toChapter(1)}>Scroll for tyres ↓</button>
            <nav className="g-switch" aria-label="Circuit">
              <button onClick={() => step(-1)} aria-label="Previous circuit">[ ← ]</button>
              <span><b>{ORDER[(ci + ORDER.length - 1) % ORDER.length].name}</b><em>{circuit.name}</em><b>{ORDER[(ci + 1) % ORDER.length].name}</b></span>
              <button onClick={() => step(1)} aria-label="Next circuit">[ → ]</button>
            </nav>
          </div>
        </section>

        {/* 002 Tyres. The camera has arced over to the wall. */}
        <section ref={(el) => { sections.current[1] = el }} className="g-ch" aria-label="Tyres">
          <aside className="g-spread" style={{ width: PANEL }}>
            <div className="g-head"><span className="g-num">002</span><span className="g-word">Tyres</span></div>
            <ol className="g-list" role="listbox" aria-label="Starting compound">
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
              {preview === compound ? '[ Fitted · scroll for strategy ↓ ]' : `[ Fit ${TYRE_NAME[preview]} ]`}
            </button>
          </aside>
        </section>

        {/* 003 Strategy. Stops, pit laps and the tyre for each stint; the verdict updates as you plan. */}
        <section ref={(el) => { sections.current[2] = el }} className="g-ch" aria-label="Strategy">
          <aside className="g-spread" style={{ width: PANEL }}>
            <div className="g-head"><span className="g-num">003</span><span className="g-word">Strategy</span></div>
            <RaceConditions w={w} cond={cond} circuit={circuit.name} driver={`${me.code} · ${team.name}`} />
            <div className="g-row">
              <span className="g-label">Stops</span>
              <div className="g-seg" role="group" aria-label="Number of stops">
                {[1, 2, 3].map((n) => <button key={n} aria-pressed={plan.pits.length === n} onClick={() => setStops(n)}>[ {n} ]</button>)}
              </div>
            </div>
            <Stints circuit={circuit} compounds={plan.compounds} pits={plan.pits} onStint={setStint} onPit={setPit} />
            <dl className="g-stats g-kpis">
              <div><dt>Expected</dt><dd>P{mine.avgPos.toFixed(1)}</dd></div>
              <div><dt>Podium</dt><dd>{pct(mine.podium)}</dd></div>
              <div><dt>Points</dt><dd>{pct(mine.points)}</dd></div>
              <div><dt>vs best</dt><dd>{tied ? '—' : `+${timeGain.toFixed(1)}s`}</dd></div>
            </dl>
            {check.notes.length > 0 && <ul className="g-notes">{check.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
            <div className="g-top3">
              <small className="g-ctx">Best plans here for {me.code} · {RUNS} simulated races each</small>
              <ol>
                {ranked.slice(0, 3).map((o, i) => (
                  <li key={o.signature + o.pitLaps.join()} className={same(o) ? 'on' : ''}>
                    <small>{pad(i + 1)}</small>
                    <span className="g-plan">{o.compounds.map((c, j) => <i key={j} style={{ ['--tyre' as string]: TYRE_COLOR[c] }}>{TYRE_LETTER[c]}</i>)}<em>{o.pitLaps.length ? `L${o.pitLaps.join(' · L')}` : 'no stop'}</em></span>
                    <span>P{o.avgPos.toFixed(1)}</span><span>{pct(o.podium)}</span>
                    <button onClick={() => applyPlan(o)} disabled={same(o)}>{same(o) ? '[ Yours ]' : '[ Use ]'}</button>
                  </li>
                ))}
              </ol>
            </div>
            <button className="g-fit" disabled={!check.valid} onClick={() => toChapter(RACE)}>{check.valid ? '[ Run the race ↓ ]' : '[ Not a legal plan ]'}</button>
          </aside>
        </section>

        {/* 004 Race. Scrolling scrubs the replay: the dot runs the map on the floor, the counters and chart follow. */}
        <section ref={(el) => { sections.current[3] = el }} className="g-ch g-race" aria-label="Race">
          <div className="g-sticky">
            <p className="g-kicker">004 — Race · {me.code} · {team.name}</p>
            <div className="g-lap"><b>{pad(lap)}</b><span>/ {sim.laps}</span></div>
            <div className="g-now">
              <div><small>Position</small><b>P{now?.pos ?? '—'}</b></div>
              <div><small>Tyre</small><b style={{ ['--tyre' as string]: TYRE_COLOR[now?.compound ?? compound] }}><i />{TYRE_NAME[now?.compound ?? compound]}</b></div>
              <div><small>Event</small><b className="ev">{lap === 1 ? 'Lights out' : stop ? `Pit stop · ${stop.stationary.toFixed(1)} s` : lap >= sim.laps ? 'Chequered flag' : '—'}</b></div>
            </div>
            <div className="g-trace">
              <small className="g-ctx">Position by lap · ○ pit stop</small>
              <PositionChart rows={rows} upto={lap} color={pal.chart} />
            </div>
            <span className="g-hint">Keep scrolling to run the race ↓</span>
          </div>
        </section>

        {/* 005 Result. The podium; the verdict and the spread of outcomes. */}
        <section ref={(el) => { sections.current[4] = el }} className="g-ch" aria-label="Result">
          <aside className="g-spread" style={{ width: PANEL }}>
            <div className="g-head"><span className="g-num">005</span><span className="g-word">Result</span></div>
            <div className="g-verdict"><b>P{finish}</b><span>{me.code} · {team.name}<br />{planLabel(plan.compounds, plan.pits)}</span></div>
            <dl className="g-stats">
              <div><dt>Expected</dt><dd>P{mine.avgPos.toFixed(1)}</dd></div>
              <div><dt>Win</dt><dd>{pct(mine.win)}</dd></div>
              <div><dt>Podium</dt><dd>{pct(mine.podium)}</dd></div>
              <div><dt>Points</dt><dd>{pct(mine.points)}</dd></div>
            </dl>
            <small className="g-ctx">Finishing position over {RUNS} simulated races · ▲ this replay</small>
            <Histogram positions={mine.positions} thisRace={finish} color={pal.chart} />
            <p className="g-why">{why(circuit, plan.compounds, wx, w)}</p>
          </aside>
        </section>

        {/* 006 Options. Your plan against the best ones found, and where to stop. */}
        <section ref={(el) => { sections.current[5] = el }} className="g-ch" aria-label="Options">
          <aside className="g-spread" style={{ width: PANEL }}>
            <div className="g-head"><span className="g-num">006</span><span className="g-word">Options</span></div>
            <small className="g-ctx">Seconds lost against the best plan · average of {RUNS} races</small>
            <DeltaBars rows={options} color={pal.chart} />
            <p className="g-verdict-line">
              {tied ? 'Your plan matches the best one found, within the noise of the model.'
                : `${planLabel(best.compounds, best.pitLaps)} is ${placeGain > 0.05 ? `${placeGain.toFixed(1)} places better and ` : ''}${Math.abs(timeGain).toFixed(1)} s ${timeGain > 0 ? 'faster' : 'slower'} on average.`}
            </p>
            {!tied && <button className="g-fit" onClick={() => raceIt(best)}>[ Race the best plan ↑ ]</button>}
            <small className="g-ctx">Race time against the lap of your first stop · rest of the plan unchanged</small>
            <WindowChart points={pitWin.points} best={pitWin.best} mine={plan.pits[0] ?? 0} color={pal.chart} />
            <button className="g-scroll back" onClick={() => toChapter(0)}>[ Back to 001 ↑ ]</button>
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

/** One line on why the starting tyre suits (or fights) this circuit's real race weather. */
function why(circuit: Circuit, compounds: Compound[], cond: Conditions, w?: RaceWeather) {
  const perf = COMPOUNDS.map((c) => ({ c, ...tyrePerf(c, cond) }))
  const fastest = perf.reduce((a, b) => (b.pace < a.pace ? b : a))
  const first = perf.find((p) => p.c === compounds[0])!
  const loss = first.pace - fastest.pace
  return `${circuit.name}${w ? ` ${w.year}` : ''} ran at ${cond.track_temperature.toFixed(0)}°C track${cond.wetness > 0.05 ? ' and wet' : ''}. `
    + (loss < 0.05 ? `${TYRE_NAME[first.c]} was the fastest tyre in those conditions.` : `${TYRE_NAME[first.c]} gives up ${loss.toFixed(1)} s a lap to ${TYRE_NAME[fastest.c].toLowerCase()} there, but lasts ${Math.round(first.life * circuit.race_laps)} laps.`)
}

/** 003: one row per stint (its laps and tyre), a range per stop, and a hairline timeline of the plan. */
function Stints({ circuit, compounds, pits, onStint, onPit }: { circuit: Circuit; compounds: Compound[]; pits: number[]; onStint: (i: number, c: Compound) => void; onPit: (i: number, lap: number) => void }) {
  const laps = circuit.race_laps, ends = [...pits, laps]
  return (
    <div className="g-stints">
      <div className="g-timeline" aria-hidden>
        {compounds.map((c, i) => {
          const start = i ? pits[i - 1] : 0
          return <i key={i} style={{ flexGrow: ends[i] - start, ['--tyre' as string]: TYRE_COLOR[c] }} />
        })}
      </div>
      {compounds.map((c, i) => (
        <div key={i} className="g-stint">
          <span className="g-label">Stint {pad(i + 1)} <em>L{i ? pits[i - 1] + 1 : 1}–{ends[i]}</em></span>
          <div className="g-chips" role="group" aria-label={`Stint ${i + 1} tyre`}>
            {COMPOUNDS.map((t) => (
              <button key={t} aria-pressed={c === t} title={TYRE_NAME[t]} onClick={() => onStint(i, t)} style={{ ['--tyre' as string]: TYRE_COLOR[t] }}>{TYRE_LETTER[t]}</button>
            ))}
          </div>
          {i < pits.length && (
            <label className="g-pit">
              <span>Stop {i + 1} · lap {pits[i]}</span>
              <input type="range" min={i ? pits[i - 1] + 1 : 2} max={i < pits.length - 1 ? pits[i + 1] - 1 : laps - 1} value={pits[i]}
                onChange={(e) => onPit(i, Number(e.target.value))} />
            </label>
          )}
        </div>
      ))}
    </div>
  )
}

const ICON: Record<RaceWeather['condition'], string> = { Hot: '☀\uFE0E', Dry: '☀\uFE0E', Cool: '☁\uFE0E', Mixed: '☂\uFE0E', Wet: '☔\uFE0E' }

/** 001: which real race's weather to plan for, and whose car. */
function Setup({ races, race, onRace, myId, onDriver, onTeam }: {
  races: RaceWeather[]; race?: RaceWeather; onRace: (k: number) => void; myId: string; onDriver: (id: string) => void; onTeam: (t: string) => void
}) {
  const d = DRIVERS.find((x) => x.driver_id === myId)!
  return (
    <div className="g-setup">
      <div>
        <span className="g-label">Race weather</span>
        <div className="g-seg" role="group" aria-label="Race weather">
          {races.map((r) => (
            <button key={r.session_key} aria-pressed={r === race} onClick={() => onRace(r.session_key)} title={`${r.track_temperature.avg.toFixed(0)}°C track`}>
              [ {r.year} {ICON[r.condition]} {r.condition} ]
            </button>
          ))}
          {!races.length && <span className="dim">No race yet · dry 30°C baseline</span>}
        </div>
      </div>
      <div>
        <span className="g-label">Team · driver</span>
        <div className="g-seg">
          <select value={d.team_id} onChange={(e) => onTeam(e.target.value)} aria-label="Team">
            {TEAMS.map((t) => <option key={t.team_id} value={t.team_id}>{t.name}</option>)}
          </select>
          <span role="group" aria-label="Driver">
            {DRIVERS.filter((x) => x.team_id === d.team_id).map((x) => (
              <button key={x.driver_id} aria-pressed={x.driver_id === myId} onClick={() => onDriver(x.driver_id)}>[ {x.number} {x.code} ]</button>
            ))}
          </span>
        </div>
      </div>
    </div>
  )
}

/** 003: the chosen race's real readings, and where they sit on the slick / inter / wet crossover. */
function RaceConditions({ w, cond, circuit, driver }: { w?: RaceWeather; cond: Conditions; circuit: string; driver: string }) {
  const x = crossovers(cond.track_temperature)
  return (
    <div className="g-wx">
      <small className="g-ctx">{driver} · {w ? `${circuit} ${w.year} · ${w.samples} OpenF1 readings` : 'no race data · dry 30°C baseline'}</small>
      {w && (
        <dl>
          <div><dt>Sky</dt><dd>{ICON[w.condition]} {w.condition}</dd></div>
          <div><dt>Track</dt><dd>{w.track_temperature.avg.toFixed(0)}°C</dd></div>
          <div><dt>Air</dt><dd>{w.air_temperature.avg.toFixed(0)}°C</dd></div>
          <div><dt>Humidity</dt><dd>{w.humidity.toFixed(0)}%</dd></div>
          <div><dt>Wind</dt><dd>{w.wind_speed.toFixed(1)} m/s</dd></div>
          <div><dt>Rain</dt><dd>{pct(w.rainfall_share)}</dd></div>
        </dl>
      )}
      <div className="g-scale" aria-label={`Best tyre: ${bestFor(cond).toLowerCase()}`}>
        <span style={{ width: `${x.slickToInter * 100}%` }}>Slicks</span>
        <span style={{ width: `${(x.interToWet - x.slickToInter) * 100}%` }}>Inters</span>
        <span style={{ flex: 1 }}>Wets</span>
        <i style={{ left: `${cond.wetness * 100}%` }} />
      </div>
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

function TyreDetail({ c, circuit, laps, cond, hasData }: { c: Compound; circuit: string; laps: number; cond: Conditions; hasData: boolean }) {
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
