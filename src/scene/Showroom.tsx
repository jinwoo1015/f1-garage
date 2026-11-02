import { Suspense, useEffect, useMemo, useRef, useState, type MutableRefObject, type RefObject } from 'react'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { ContactShadows, Environment, Float, Lightformer, MeshReflectorMaterial, PerformanceMonitor, Text, useGLTF } from '@react-three/drei'
import { Bloom, DepthOfField, EffectComposer, Noise, SMAA, Vignette } from '@react-three/postprocessing'
import { BlendFunction, type DepthOfFieldEffect } from 'postprocessing'
import * as THREE from 'three'
import { DRIVERS, teamOf } from '../data/grid'
import { stateAt, type RaceSim } from '../data/mock-race'
import { TYRE_COLOR } from '../data/tyres'
import type { Compound } from '../data/types'
import { Backdrop } from './Backdrops'
import { paletteFor, type Palette } from './places'
import { compoundUniform, extractWheel, frontWheel, liveryUniforms, TYRE_PART } from './tyres3d'
import { rackFacing, slotWorld, TyreWall } from './TyreWall'

/** Shared with the page every frame, without re-rendering React. */
export interface Stage {
  chapter: number // section index + how far through it: 0 Team, 1 Circuit, 2 Tyres, 3 Strategy, 4 Race, 5 Result, 6 Options
  hold: number // in the current section, the share of its scroll the camera holds before moving on (the race scrubs)
  pointer: THREE.Vector2 // -1..1, for a little parallax
  hoverTyre: boolean
  raceT: number // race clock in seconds during the race scrub
}
export interface PodiumStep { code: string; team: string; colour: string; mine: boolean }
interface Props {
  circuitId: string; tint: string; title: string; titleFit: number; compound: Compound; preview: Compound; tyresActive: boolean; panelPx: number
  racing: boolean // 004: the overhead shot would catch the tyre rack's edge, so it steps out
  stage: MutableRefObject<Stage>
  hotspot: RefObject<HTMLElement | null> // DOM label pinned to the front tyre
  onTyres: () => void; onPick: (c: Compound) => void
  sim: RaceSim; myId: string // the replayed race: every car runs the floor map in 004
  tag: RefObject<HTMLElement | null> // DOM label pinned to your car's dot on the map
  podium: PodiumStep[] // top three of the replayed race
}

const CAR_YAW = 0.12 // nose about 25 deg off the home camera: a three-quarter front view, near-side tyres towards us
const YAW = new THREE.Euler(0, CAR_YAW, 0)
// "2026 Ferrari SF-26" by Dave Love (sketchfab.com/Tyler_Dave), CC BY 4.0; compressed from models-src/sf26 (see README).
const MODEL = '/models/sf26.glb'
useGLTF.preload(MODEL)
// Front tyre on the camera side, in car coordinates. Measured from the model once it loads.
const WHEEL = new THREE.Vector3(0.8, 0.36, 1.75)
const HOME = { pos: new THREE.Vector3(4.5, 0.85, 7.9), look: new THREE.Vector3(0, 0.6, 0) }
const TITLE_FONT = '/fonts/InstrumentSerif-Regular.ttf' // SIL OFL 1.1, public/fonts
const smooth = (x: number) => { const t = THREE.MathUtils.clamp(x, 0, 1); return t * t * (3 - 2 * t) }

export function Showroom(p: Props) {
  const [degraded, degrade] = useState(false)
  const [dpr, setDpr] = useState(1.25) // capped: large Retina canvases were the main cost; drops to 1 if frames slip
  const pal = paletteFor(p.circuitId)
  const dof = useRef<DepthOfFieldEffect>(null)
  return (
    <Canvas className="world" shadows dpr={dpr} camera={{ position: HOME.pos.toArray(), fov: 30, near: 0.1, far: 3000 }}
      gl={{ antialias: false, powerPreference: 'high-performance' }}>
      <Exposure value={pal.exposure} />
      <fog attach="fog" args={[pal.horizon, pal.fog[0], pal.fog[1]]} />
      <ambientLight intensity={pal.night ? 0.25 : 0.5} />
      <spotLight position={[0, 15, 0]} angle={0.35} penumbra={1} castShadow intensity={pal.keyI * 60} decay={1.4} color={pal.key} shadow-bias={-0.0001} />
      {!pal.night && <directionalLight position={[-60, 80, -120]} intensity={pal.keyI * 0.6} color={pal.key} />}

      <Suspense fallback={null}>
        <Garage {...p} />
        <Title key={p.title} text={p.title} fit={p.titleFit} night={pal.night} stage={p.stage} />
        <Podium steps={p.podium} accent={pal.chart} />
      </Suspense>
      <TrackMap sim={p.sim} myId={p.myId} stage={p.stage} tag={p.tag} colour={pal.chart} />
      <ContactShadows position={[0, 0.005, 0]} opacity={0.85} scale={12} blur={2.4} far={2} resolution={256} />
      <Floor pal={pal} />
      <Backdrop key={p.circuitId} id={p.circuitId} tint={p.tint} />

      <PerformanceMonitor onDecline={() => { degrade(true); setDpr(1) }} />
      {/* Moving light panels rendered live into the environment map: the streaks that sweep across the paint. */}
      <Environment frames={degraded ? 1 : Infinity} resolution={128}>
        <Lightformers pal={pal} />
      </Environment>
      <ScrollRig {...p} dof={dof} />

      <EffectComposer multisampling={0}>
        <SMAA />
        {/* The car and the title stay sharp; the city melts into bokeh, so it reads as atmosphere, not a level. */}
        <DepthOfField ref={dof} focusDistance={11} focusRange={9} bokehScale={4} />
        <Bloom intensity={pal.night ? 1.1 : 0.5} luminanceThreshold={1} luminanceSmoothing={0.15} mipmapBlur />
        <Noise opacity={0.07} blendFunction={BlendFunction.OVERLAY} />
        <Vignette offset={0.3} darkness={0.75} />
      </EffectComposer>
    </Canvas>
  )
}

/** The circuit name as giant letters standing on the floor behind the car, rising out of it when it changes.
 *  Measured after layout and scaled to span ~88% of the frame at its distance, whatever the name or window. */
function Title({ text, fit, night, stage }: { text: string; fit: number; night: boolean; stage: MutableRefObject<Stage> }) {
  const ref = useRef<THREE.Group>(null)
  const born = useRef(-1)
  const [width, setWidth] = useState(0) // of the laid-out word at fontSize 1
  const { size } = useThree()
  const { pos, yaw, dist } = useMemo(() => {
    const dir = HOME.look.clone().sub(HOME.pos).setY(0).normalize()
    const pos = dir.clone().multiplyScalar(8)
    return { pos, yaw: Math.atan2(-dir.x, -dir.z), dist: pos.distanceTo(HOME.pos) }
  }, [])
  const frame = 2 * Math.tan(THREE.MathUtils.degToRad(15)) * dist * (size.width / size.height)
  const scale = width ? Math.min(4.5, (frame * fit) / width) : 0
  useFrame(({ clock }) => {
    if (!scale) return
    if (born.current < 0) born.current = clock.elapsedTime
    const k = smooth((clock.elapsedTime - born.current) / 1.3)
    const away = smooth((stage.current.chapter - 2.2) / 0.6) // sinks back into the floor after the tyre chapter
    ref.current!.position.y = (k - 1 - away) * scale * 1.1
  })
  return (
    <group position={pos} rotation-y={yaw}>
      <group ref={ref} scale={scale || 0.0001}>
        <Text font={TITLE_FONT} fontSize={1} anchorX="center" anchorY="bottom" letterSpacing={-0.02}
          color={night ? '#efe7da' : '#121212'} material-toneMapped={false} material-fog={false}
          onSync={(m: { textRenderInfo?: { blockBounds: number[] } }) => { const b = m.textRenderInfo?.blockBounds; if (b) setWidth(b[2] - b[0]) }}>
          {text.toUpperCase()}
        </Text>
      </group>
    </group>
  )
}

// 004: the circuit drawn on the showroom floor around the car, and the whole field running your race as you scroll:
// a dot per car in its team colour, yours larger with a label.
const MAP_R = 4.4 // metres from the car to the edge of the map
const MY_DOT = 0.13, RIVAL_DOT = 0.07
function TrackMap({ sim, myId, stage, tag, colour }: { sim: RaceSim; myId: string; stage: MutableRefObject<Stage>; tag: RefObject<HTMLElement | null>; colour: string }) {
  const group = useRef<THREE.Group>(null), dot = useRef<THREE.Mesh>(null), rivals = useRef<THREE.InstancedMesh>(null), mat = useRef<THREE.LineBasicMaterial>(null)
  const { camera, size } = useThree()
  const outline = sim.circuit.outline
  const { points, lengths, total } = useMemo(() => {
    const pts = outline.map(([x, z]) => new THREE.Vector3(x * MAP_R, 0.02, z * MAP_R))
    if (pts.length) pts.push(pts[0].clone())
    const lengths = [0]
    for (let i = 1; i < pts.length; i++) lengths.push(lengths[i - 1] + pts[i].distanceTo(pts[i - 1]))
    return { points: pts, lengths, total: lengths.at(-1) ?? 1 }
  }, [outline])
  const geo = useMemo(() => new THREE.BufferGeometry().setFromPoints(points), [points])
  useEffect(() => () => geo.dispose(), [geo])
  const glow = useMemo(() => new THREE.Color(colour).multiplyScalar(2.2), [colour])
  const me = sim.cars.find((c) => c.driver.driver_id === myId)!
  const others = useMemo(() => sim.cars.filter((c) => c !== me), [sim, me])
  const myColour = useMemo(() => new THREE.Color(teamOf(me.driver).colour).multiplyScalar(1.6), [me])
  useEffect(() => {
    const m = rivals.current
    if (!m) return
    others.forEach((c, i) => m.setColorAt(i, new THREE.Color(teamOf(c.driver).colour)))
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }, [others])
  const at = (frac: number, out: THREE.Vector3) => {
    const d = frac * total
    let i = 1
    while (i < lengths.length - 1 && lengths[i] < d) i++
    const f = (d - lengths[i - 1]) / Math.max(1e-6, lengths[i] - lengths[i - 1])
    return out.lerpVectors(points[i - 1], points[i], THREE.MathUtils.clamp(f, 0, 1))
  }
  const tmp = useMemo(() => ({ p: new THREE.Vector3(), m: new THREE.Matrix4() }), [])
  useFrame(() => {
    const c = stage.current.chapter, show = smooth((c - 3.45) / 0.4) * (1 - smooth((c - 4.85) / 0.3))
    group.current!.visible = show > 0.01
    if (mat.current) mat.current.opacity = show
    if (tag.current) tag.current.style.opacity = String(show)
    if (show <= 0.01 || points.length < 2) return
    const t = stage.current.raceT, L = sim.lapLength
    const frac = (car: typeof me) => { const a = stateAt(car, t).a; return (((a % L) + L) % L) / L }
    at(frac(me), dot.current!.position)
    others.forEach((car, i) => rivals.current!.setMatrixAt(i, tmp.m.makeTranslation(at(frac(car), tmp.p))))
    rivals.current!.instanceMatrix.needsUpdate = true
    if (tag.current) {
      const q = tmp.p.copy(dot.current!.position).project(camera)
      tag.current.style.transform = `translate(${((q.x + 1) / 2) * size.width}px, ${((1 - q.y) / 2) * size.height}px) translate(-50%, calc(-100% - 10px))`
    }
  })
  return (
    <group ref={group} visible={false}>
      <lineLoop geometry={geo}><lineBasicMaterial ref={mat} color={glow} transparent toneMapped={false} /></lineLoop>
      {points[0] && <mesh position={points[0]}><boxGeometry args={[0.04, 0.02, 0.5]} /><meshBasicMaterial color="#f3efe8" toneMapped={false} /></mesh>}
      <instancedMesh ref={rivals} args={[undefined, undefined, others.length]} key={others.length}>
        <sphereGeometry args={[RIVAL_DOT, 12, 8]} /><meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <mesh ref={dot} renderOrder={1}><sphereGeometry args={[MY_DOT, 20, 14]} /><meshBasicMaterial color={myColour} toneMapped={false} /></mesh>
    </group>
  )
}

// 005: a polished three-step podium off to the side of the set; your step's edge lights in the accent.
export const PODIUM = new THREE.Vector3(13.5, 0, -1.5)
const STEPS = [{ x: -1.75, h: 0.9, n: '2' }, { x: 0, h: 1.3, n: '1' }, { x: 1.75, h: 0.62, n: '3' }]
function Podium({ steps, accent }: { steps: PodiumStep[]; accent: string }) {
  const glow = useMemo(() => new THREE.Color(accent).multiplyScalar(2.4), [accent])
  const order = [steps[1], steps[0], steps[2]] // left to right: P2, P1, P3
  const aim = useMemo(() => new THREE.Object3D(), []) // a spotlight's target must be in the scene to be followed
  return (
    <group position={PODIUM}>
      <primitive object={aim} position={[0, 0.6, 0]} />
      <spotLight position={[0, 9, 4]} angle={0.5} penumbra={1} intensity={90} decay={1.4} color="#fff3e6" castShadow target={aim} />
      {STEPS.map((s, i) => {
        const who = order[i]
        return (
          <group key={s.n} position-x={s.x}>
            <mesh position-y={s.h / 2} castShadow receiveShadow><boxGeometry args={[1.62, s.h, 1.4]} /><meshStandardMaterial color="#121216" metalness={0.65} roughness={0.32} /></mesh>
            <Text font={TITLE_FONT} fontSize={s.h * 0.62} anchorX="center" anchorY="middle" position={[0, s.h / 2, 0.71]} color="#efe7da" material-toneMapped={false}>{s.n}</Text>
            {who && <>
              <Text font={TITLE_FONT} fontSize={0.42} anchorX="center" anchorY="bottom" position={[0, s.h + 0.02, 0.1]} color="#efe7da" material-toneMapped={false}>{who.code}</Text>
              <mesh position={[0, s.h + 0.004, 0.5]}><boxGeometry args={[1.0, 0.008, 0.02]} /><meshBasicMaterial color={who.colour} toneMapped={false} /></mesh>
              {who.mine && <mesh position={[0, 0.02, 0.72]}><boxGeometry args={[1.62, 0.04, 0.02]} /><meshBasicMaterial color={glow} toneMapped={false} /></mesh>}
            </>}
          </group>
        )
      })}
    </group>
  )
}

function Exposure({ value }: { value: number }) {
  const gl = useThree((s) => s.gl)
  useEffect(() => { gl.toneMappingExposure = value }, [gl, value])
  return null
}

function Floor({ pal }: { pal: Palette }) {
  return (
    <mesh rotation-x={-Math.PI / 2}>
      <planeGeometry args={[1800, 1800]} />
      <MeshReflectorMaterial blur={[300, 100]} resolution={512} mixBlur={1} mixStrength={pal.night ? 30 : 12} roughness={0.9}
        depthScale={1.1} minDepthThreshold={0.4} maxDepthThreshold={1.4} color={pal.ground} metalness={0.6} mirror={0.6} />
    </mesh>
  )
}

/** The still car (hold and drag turns it a little) and the tyre wall, which borrows the car's own front wheel. */
function Garage({ compound, preview, tyresActive, racing, stage, onTyres, onPick, myId }: Props) {
  const { scene } = useGLTF(MODEL)
  const gl = useThree((s) => s.gl)
  const [hover, setHover] = useState(false)
  const turn = useRef<THREE.Group>(null)
  const drag = useRef({ active: false, x: 0, base: 0, target: 0, released: 0 })
  const car = useMemo(() => {
    const parts = new Set<THREE.Material>()
    let sides: THREE.Material | undefined, paint: THREE.Material | undefined
    const ferrariOnly: THREE.Mesh[] = [], number: THREE.Mesh[] = [] // sponsor logos; the #44
    scene.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      m.castShadow = m.receiveShadow = true
      const mat = m.material as THREE.MeshStandardMaterial
      if (TYRE_PART.test(mat.name)) parts.add(mat)
      if (mat.name === 'tyre_sides') sides = mat
      if (mat.name === 'sf25_paints') { paint = mat; mat.envMapIntensity = 2.2; mat.roughness = Math.min(mat.roughness, 0.3) } // showroom gloss
      if (/^sf25_(sw_)?decals/.test(mat.name)) ferrariOnly.push(m)
      if (mat.name === 'numbers') number.push(m)
    })
    const w = frontWheel(scene)
    if (w) WHEEL.copy(w.centre)
    // Cut the wheel out before the car's sidewall gets its uniform, so the copies start clean.
    const template = (scene.userData.wheel as THREE.Group | undefined) ?? (w ? (scene.userData.wheel = extractWheel(scene, w)) : null)
    return { parts, colour: sides ? compoundUniform(sides) : null, template, livery: paint ? liveryUniforms(paint) : null, ferrariOnly, number }
  }, [scene])
  // Your driver's team paint: red to body, white to accent; another team's car drops Ferrari's logos and the #44.
  useEffect(() => {
    const d = DRIVERS.find((x) => x.driver_id === myId)!, t = teamOf(d), ferrari = t.team_id === 'ferrari'
    if (car.livery) { car.livery.on.value = ferrari ? 0 : 1; car.livery.body.value.set(t.body); car.livery.accent.value.set(t.accent) }
    car.ferrariOnly.forEach((m) => (m.visible = ferrari))
    car.number.forEach((m) => (m.visible = d.number === 44))
    gl.shadowMap.needsUpdate = true
  }, [car, myId, gl])
  useEffect(() => { car.colour?.value.set(TYRE_COLOR[compound]) }, [car, compound])
  useEffect(() => { car.parts.forEach((m) => (m as THREE.MeshStandardMaterial).emissive?.set(hover ? '#2a2a2a' : '#000')) }, [car, hover])
  useEffect(() => { stage.current.hoverTyre = hover }, [hover, stage])
  const isTyre = (e: ThreeEvent<PointerEvent | MouseEvent>) => car.parts.has((e.object as THREE.Mesh).material as THREE.Material)

  // Hold and drag anywhere on the team and circuit chapters to turn the car up to ~40 degrees; it eases back when let go.
  useEffect(() => {
    const el = gl.domElement, d = drag.current
    const down = (e: PointerEvent) => { if (stage.current.chapter < 1.4) Object.assign(d, { active: true, x: e.clientX, base: d.target }) }
    const move = (e: PointerEvent) => { if (d.active) d.target = THREE.MathUtils.clamp(d.base + (e.clientX - d.x) * 0.005, -0.7, 0.7) }
    const up = () => { if (d.active) { d.active = false; d.released = performance.now() } }
    el.addEventListener('pointerdown', down); window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
    return () => { el.removeEventListener('pointerdown', down); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up) }
  }, [gl, stage])
  // The set is still, so the shadow maps (which redraw the 270k-triangle car) re-render only when the car turns,
  // plus a slow refresh for anything else that settles (tyre wall, podium).
  const frame = useRef(0)
  useEffect(() => { gl.shadowMap.autoUpdate = false; gl.shadowMap.needsUpdate = true; return () => { gl.shadowMap.autoUpdate = true } }, [gl])
  useFrame((_, dt) => {
    const d = drag.current, car = turn.current!
    if (!d.active && performance.now() - d.released > 1800) d.target *= Math.exp(-dt * 1.5)
    const before = car.rotation.y
    car.rotation.y = THREE.MathUtils.lerp(before, CAR_YAW + d.target, 1 - Math.exp(-dt * 6))
    if (Math.abs(car.rotation.y - before) > 1e-4 || ++frame.current % 45 === 0) gl.shadowMap.needsUpdate = true
  })

  return (
    <>
      <group ref={turn} rotation-y={CAR_YAW}>
        <primitive object={scene}
          onPointerMove={(e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); setHover(isTyre(e)) }}
          onPointerOut={() => setHover(false)}
          onClick={(e: ThreeEvent<MouseEvent>) => { if (isTyre(e) && e.delta < 6) { e.stopPropagation(); onTyres() } }} />
      </group>
      <TyreWall template={car.template} picked={preview} fitted={compound} active={tyresActive} hidden={racing} onPick={onPick} />
    </>
  )
}

function Lightformers({ pal }: { pal: Palette }) {
  const strip = useRef<THREE.Group>(null)
  useFrame((_, dt) => { const g = strip.current!; if ((g.position.z += dt * 2.5) > 20) g.position.z = -60 })
  return (
    <>
      <Lightformer intensity={0.75} rotation-x={Math.PI / 2} position={[0, 5, -9]} scale={[10, 10, 1]} />
      <group rotation={[0, 0.5, 0]}>
        <group ref={strip}>
          {[2, 0, 2, 0, 2, 0, 2, 0].map((x, i) => (
            <Lightformer key={i} form="circle" intensity={2} rotation={[Math.PI / 2, 0, 0]} position={[x, 4, i * 4]} scale={[3, 1, 1]} />
          ))}
        </group>
      </group>
      <Lightformer intensity={4} rotation-y={Math.PI / 2} position={[-5, 1, -1]} scale={[20, 0.1, 1]} />
      <Lightformer rotation-y={Math.PI / 2} position={[-5, -1, -1]} scale={[20, 0.5, 1]} />
      <Lightformer rotation-y={-Math.PI / 2} position={[10, 1, 0]} scale={[20, 1, 1]} />
      <Float speed={1.2} floatIntensity={1} rotationIntensity={0.6}>
        <Lightformer form="ring" color={pal.accent} intensity={1.4} scale={10} position={[-15, 4, -18]} target={[0, 0, 0]} />
      </Float>
      {/* Environment backdrop: the circuit's sky colours, so reflections match the scene. */}
      <mesh scale={100}>
        <sphereGeometry args={[1, 32, 16]} />
        <meshBasicMaterial side={THREE.BackSide} color={new THREE.Color(pal.horizon).multiplyScalar(0.35)} />
      </mesh>
    </>
  )
}

// The camera follows the scroll from shot to shot: 001 the car, 002 the tyre wall (aimed at the picked wheel),
// 003 a low side profile, 004 overhead on the floor map, 005 the podium, 006 closer in. There is no free orbit, so
// the empty side of the world never shows; the pointer only adds a little parallax. `side` is the share of the
// panel width the projection slides by so the subject sits left of the spread.
interface Shot { pos: THREE.Vector3; look: THREE.Vector3; side: number }
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
function ScrollRig({ stage, preview, panelPx, hotspot, dof }: Props & { dof: RefObject<DepthOfFieldEffect | null> }) {
  const { camera, size } = useThree()
  const pos = useRef(HOME.pos.clone()), look = useRef(HOME.look.clone()), offset = useRef(0)
  useFrame((_, dt) => {
    const st = stage.current, ease = 1 - Math.exp(-dt * 5)
    const wheel = slotWorld(preview, true)
    const shots: Shot[] = [
      { pos: HOME.pos, look: HOME.look, side: 0.5 }, // team: the car beside the picker, in the team's paint
      { pos: HOME.pos, look: HOME.look, side: 0 },
      { pos: wheel.clone().addScaledVector(rackFacing(), 4.4).add(v(0, 0.45, 0)), look: wheel, side: 0.5 },
      { pos: v(10.4, 0.9, 3.4), look: v(0, 0.45, 0.2), side: 0.5 }, // the car's far side: the move from the wall stays clear of the rack
      { pos: v(0, 21, 1.4), look: v(0, 0, 0.2), side: 0 }, // near top-down: the map fills the frame, the tyre rack stays out
      { pos: PODIUM.clone().add(v(0.3, 2.2, 10.6)), look: PODIUM.clone().add(v(0, 1.0, 0)), side: 0.5 },
      { pos: PODIUM.clone().add(v(3.6, 1.3, 6.4)), look: PODIUM.clone().add(v(-0.4, 0.9, 0)), side: 0.5 },
    ]
    const i = Math.min(shots.length - 1, Math.floor(st.chapter)), a = shots[i], b = shots[Math.min(shots.length - 1, i + 1)]
    const k = smooth((st.chapter - i - st.hold) / Math.max(0.05, 1 - st.hold))
    const lift = a === b ? 0 : Math.sin(Math.PI * k) * Math.min(1.6, a.pos.distanceTo(b.pos) * 0.12) // arc up and over
    const p = a.pos.clone().lerp(b.pos, k).add(v(0, lift, 0)), l = a.look.clone().lerp(b.look, k)
    const calm = i === 0 ? 1 : i === 1 ? 1 - k : 0 // parallax only on the opening shots
    const right = new THREE.Vector3().subVectors(l, p).cross(THREE.Object3D.DEFAULT_UP).normalize()
    p.addScaledVector(right, st.pointer.x * 0.35 * calm).add(v(0, st.pointer.y * 0.12 * calm, 0))
    pos.current.lerp(p, ease); look.current.lerp(l, ease)
    camera.position.copy(pos.current); camera.lookAt(look.current)
    if (dof.current) dof.current.cocMaterial.focusDistance = camera.position.distanceTo(look.current) + 1.5
    offset.current = THREE.MathUtils.lerp(offset.current, panelPx * THREE.MathUtils.lerp(a.side, b.side, k), ease)
    ;(camera as THREE.PerspectiveCamera).setViewOffset(size.width, size.height, offset.current, 0, size.width, size.height)
    const el = hotspot.current
    if (el) {
      camera.updateMatrixWorld()
      const q = WHEEL.clone().add(v(0.3, 0.75, 0)).applyEuler(YAW).project(camera) // just above the tyre
      const off = Math.abs(st.chapter - 1) // the pin belongs to the circuit chapter
      el.style.opacity = String(Math.max(0, 1 - off * 4))
      el.style.pointerEvents = off < 0.2 ? 'auto' : 'none'
      el.style.transform = `translate(${((q.x + 1) / 2) * size.width}px, ${((1 - q.y) / 2) * size.height}px) translate(-50%, -100%)`
    }
  })
  return null
}
