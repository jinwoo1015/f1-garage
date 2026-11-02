import { Suspense, useEffect, useMemo, useRef, useState, type MutableRefObject, type RefObject } from 'react'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { ContactShadows, Environment, Float, Lightformer, MeshReflectorMaterial, PerformanceMonitor, Text, useGLTF } from '@react-three/drei'
import { Bloom, DepthOfField, EffectComposer, Noise, SMAA, Vignette } from '@react-three/postprocessing'
import { BlendFunction, type DepthOfFieldEffect } from 'postprocessing'
import * as THREE from 'three'
import { TYRE_COLOR } from '../data/tyres'
import type { Compound } from '../data/types'
import { Backdrop } from './Backdrops'
import { paletteFor, type Palette } from './places'
import { compoundUniform, extractWheel, frontWheel, TYRE_PART } from './tyres3d'
import { rackFacing, slotWorld, TyreWall } from './TyreWall'

/** Shared with the page every frame, without re-rendering React. */
export interface Stage {
  chapter: number // scroll position in chapters: 0 = 001 Circuit, 1 = 002 Tyres (fractional in between)
  pointer: THREE.Vector2 // -1..1, for a little parallax
  hoverTyre: boolean
}
interface Props {
  circuitId: string; title: string; compound: Compound; preview: Compound; tyresActive: boolean; panelPx: number
  stage: MutableRefObject<Stage>
  hotspot: RefObject<HTMLElement | null> // DOM label pinned to the front tyre
  onTyres: () => void; onPick: (c: Compound) => void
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
  const pal = paletteFor(p.circuitId)
  const dof = useRef<DepthOfFieldEffect>(null)
  return (
    <Canvas className="world" shadows dpr={[1, 1.5]} camera={{ position: HOME.pos.toArray(), fov: 30, near: 0.1, far: 3000 }}
      gl={{ antialias: false, powerPreference: 'high-performance' }}>
      <Exposure value={pal.exposure} />
      <fog attach="fog" args={[pal.horizon, pal.fog[0], pal.fog[1]]} />
      <ambientLight intensity={pal.night ? 0.25 : 0.5} />
      <spotLight position={[0, 15, 0]} angle={0.35} penumbra={1} castShadow intensity={pal.keyI * 60} decay={1.4} color={pal.key} shadow-bias={-0.0001} />
      {!pal.night && <directionalLight position={[-60, 80, -120]} intensity={pal.keyI * 0.6} color={pal.key} />}

      <Suspense fallback={null}>
        <Garage {...p} />
        <Title key={p.title} text={p.title} night={pal.night} />
      </Suspense>
      <ContactShadows position={[0, 0.005, 0]} opacity={0.85} scale={12} blur={2.4} far={2} resolution={512} />
      <Floor pal={pal} />
      <Backdrop key={p.circuitId} id={p.circuitId} />

      <PerformanceMonitor onDecline={() => degrade(true)} />
      {/* Moving light panels rendered live into the environment map: the streaks that sweep across the paint. */}
      <Environment frames={degraded ? 1 : Infinity} resolution={256}>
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
function Title({ text, night }: { text: string; night: boolean }) {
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
  const scale = width ? Math.min(4.5, (frame * 0.88) / width) : 0
  useFrame(({ clock }) => {
    if (!scale) return
    if (born.current < 0) born.current = clock.elapsedTime
    const k = smooth((clock.elapsedTime - born.current) / 1.3)
    ref.current!.position.y = (k - 1) * scale * 1.1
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

function Exposure({ value }: { value: number }) {
  const gl = useThree((s) => s.gl)
  useEffect(() => { gl.toneMappingExposure = value }, [gl, value])
  return null
}

function Floor({ pal }: { pal: Palette }) {
  return (
    <mesh rotation-x={-Math.PI / 2}>
      <planeGeometry args={[1800, 1800]} />
      <MeshReflectorMaterial blur={[400, 120]} resolution={1024} mixBlur={1} mixStrength={pal.night ? 30 : 12} roughness={0.9}
        depthScale={1.1} minDepthThreshold={0.4} maxDepthThreshold={1.4} color={pal.ground} metalness={0.6} mirror={0.6} />
    </mesh>
  )
}

/** The still car (hold and drag turns it a little) and the tyre wall, which borrows the car's own front wheel. */
function Garage({ compound, preview, tyresActive, stage, onTyres, onPick }: Props) {
  const { scene } = useGLTF(MODEL)
  const gl = useThree((s) => s.gl)
  const [hover, setHover] = useState(false)
  const turn = useRef<THREE.Group>(null)
  const drag = useRef({ active: false, x: 0, base: 0, target: 0, released: 0 })
  const car = useMemo(() => {
    const parts = new Set<THREE.Material>()
    let sides: THREE.Material | undefined
    scene.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      m.castShadow = m.receiveShadow = true
      const mat = m.material as THREE.MeshStandardMaterial
      if (TYRE_PART.test(mat.name)) parts.add(mat)
      if (mat.name === 'tyre_sides') sides = mat
      if (mat.name === 'sf25_paints') { mat.envMapIntensity = 2.2; mat.roughness = Math.min(mat.roughness, 0.3) } // showroom gloss
    })
    const w = frontWheel(scene)
    if (w) WHEEL.copy(w.centre)
    // Cut the wheel out before the car's sidewall gets its uniform, so the copies start clean.
    const template = (scene.userData.wheel as THREE.Group | undefined) ?? (w ? (scene.userData.wheel = extractWheel(scene, w)) : null)
    return { parts, colour: sides ? compoundUniform(sides) : null, template }
  }, [scene])
  useEffect(() => { car.colour?.value.set(TYRE_COLOR[compound]) }, [car, compound])
  useEffect(() => { car.parts.forEach((m) => (m as THREE.MeshStandardMaterial).emissive?.set(hover ? '#2a2a2a' : '#000')) }, [car, hover])
  useEffect(() => { stage.current.hoverTyre = hover }, [hover, stage])
  const isTyre = (e: ThreeEvent<PointerEvent | MouseEvent>) => car.parts.has((e.object as THREE.Mesh).material as THREE.Material)

  // Hold and drag anywhere on the first chapter to turn the car up to ~40 degrees; it eases back when let go.
  useEffect(() => {
    const el = gl.domElement, d = drag.current
    const down = (e: PointerEvent) => { if (stage.current.chapter < 0.4) Object.assign(d, { active: true, x: e.clientX, base: d.target }) }
    const move = (e: PointerEvent) => { if (d.active) d.target = THREE.MathUtils.clamp(d.base + (e.clientX - d.x) * 0.005, -0.7, 0.7) }
    const up = () => { if (d.active) { d.active = false; d.released = performance.now() } }
    el.addEventListener('pointerdown', down); window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
    return () => { el.removeEventListener('pointerdown', down); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up) }
  }, [gl, stage])
  useFrame((_, dt) => {
    const d = drag.current
    if (!d.active && performance.now() - d.released > 1800) d.target *= Math.exp(-dt * 1.5)
    turn.current!.rotation.y = THREE.MathUtils.lerp(turn.current!.rotation.y, CAR_YAW + d.target, 1 - Math.exp(-dt * 6))
  })

  return (
    <>
      <group ref={turn} rotation-y={CAR_YAW}>
        <primitive object={scene}
          onPointerMove={(e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); setHover(isTyre(e)) }}
          onPointerOut={() => setHover(false)}
          onClick={(e: ThreeEvent<MouseEvent>) => { if (isTyre(e) && e.delta < 6) { e.stopPropagation(); onTyres() } }} />
      </group>
      <TyreWall template={car.template} picked={preview} fitted={compound} active={tyresActive} onPick={onPick} />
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

// The camera follows the scroll: 001 frames the car, 002 arcs over to the tyre wall and aims at the picked wheel.
// No free orbit, so the empty side of the world never shows; the pointer only adds a little parallax.
function ScrollRig({ stage, preview, panelPx, hotspot, dof }: Props & { dof: RefObject<DepthOfFieldEffect | null> }) {
  const { camera, size } = useThree()
  const pos = useRef(HOME.pos.clone()), look = useRef(HOME.look.clone()), offset = useRef(0)
  useFrame((_, dt) => {
    const st = stage.current, k = smooth(st.chapter), ease = 1 - Math.exp(-dt * 5)
    const wheel = slotWorld(preview, true)
    const wallPos = wheel.clone().addScaledVector(rackFacing(), 4.4).add(new THREE.Vector3(0, 0.45, 0))
    const p = HOME.pos.clone().lerp(wallPos, k).add(new THREE.Vector3(0, Math.sin(Math.PI * k) * 1.4, 0)) // arc up and over
    const l = HOME.look.clone().lerp(wheel, k)
    const right = new THREE.Vector3().subVectors(l, p).cross(THREE.Object3D.DEFAULT_UP).normalize()
    p.addScaledVector(right, st.pointer.x * 0.35 * (1 - k)).add(new THREE.Vector3(0, st.pointer.y * 0.12 * (1 - k), 0))
    pos.current.lerp(p, ease); look.current.lerp(l, ease)
    camera.position.copy(pos.current); camera.lookAt(look.current)
    if (dof.current) dof.current.cocMaterial.focusDistance = camera.position.distanceTo(look.current) + 1.5
    // On 002 the projection slides so the wall sits left of the panel.
    offset.current = THREE.MathUtils.lerp(offset.current, (panelPx / 2) * k, ease)
    ;(camera as THREE.PerspectiveCamera).setViewOffset(size.width, size.height, offset.current, 0, size.width, size.height)
    const el = hotspot.current
    if (el) {
      camera.updateMatrixWorld()
      const v = WHEEL.clone().add(new THREE.Vector3(0.3, 0.75, 0)).applyEuler(YAW).project(camera) // just above the tyre
      el.style.opacity = String(Math.max(0, 1 - st.chapter * 4))
      el.style.transform = `translate(${((v.x + 1) / 2) * size.width}px, ${((1 - v.y) / 2) * size.height}px) translate(-50%, -100%)`
    }
  })
  return null
}
