import { Suspense, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { CameraControls, ContactShadows, Environment, Float, Lightformer, MeshReflectorMaterial, PerformanceMonitor, useGLTF } from '@react-three/drei'
import { Bloom, EffectComposer, SMAA, Vignette } from '@react-three/postprocessing'
import CameraControlsImpl from 'camera-controls'
import * as THREE from 'three'
import { TYRE_COLOR } from '../data/tyres'
import type { Compound } from '../data/types'
import { Backdrop } from './Backdrops'
import { paletteFor, type Palette } from './places'
import { compoundUniform, extractWheel, frontWheel, TYRE_PART } from './tyres3d'
import { rackFacing, slotWorld, TyreWall } from './TyreWall'

export type Focus = 'home' | 'tyres'
interface Props {
  circuitId: string; compound: Compound; focus: Focus; panelPx: number
  preview: Compound // compound picked on the tyre wall
  onTyres: () => void; onPick: (c: Compound) => void
  hotspot: RefObject<HTMLElement | null> // DOM label pinned to the front-left tyre
}

const CAR_YAW = 0.12 // nose about 25 deg off the home camera: a three-quarter front view, near-side tyres towards us
const YAW = new THREE.Euler(0, CAR_YAW, 0)
const LOOK_AROUND = 0.4 // radians either side of the framed shot (about 23 deg)
// "2026 Ferrari SF-26" by Dave Love (sketchfab.com/Tyler_Dave), CC BY 4.0; compressed from models-src/sf26 (see README).
const MODEL = '/models/sf26.glb'
useGLTF.preload(MODEL)
// Front tyre on the camera side, in car coordinates. Measured from the model once it loads.
const WHEEL = new THREE.Vector3(0.8, 0.36, 1.75)

export function Showroom(p: Props) {
  const [degraded, degrade] = useState(false)
  const pal = paletteFor(p.circuitId)
  return (
    <Canvas className="world" shadows dpr={[1, 1.5]} camera={{ position: [5.3, 0.9, 9.2], fov: 30, near: 0.1, far: 3000 }}
      gl={{ antialias: false, powerPreference: 'high-performance' }}>
      <Exposure value={pal.exposure} />
      <fog attach="fog" args={[pal.horizon, pal.fog[0], pal.fog[1]]} />
      <ambientLight intensity={pal.night ? 0.25 : 0.5} />
      <spotLight position={[0, 15, 0]} angle={0.35} penumbra={1} castShadow intensity={pal.keyI * 60} decay={1.4} color={pal.key} shadow-bias={-0.0001} />
      {!pal.night && <directionalLight position={[-60, 80, -120]} intensity={pal.keyI * 0.6} color={pal.key} />}

      <Suspense fallback={null}><Garage {...p} /></Suspense>
      <ContactShadows position={[0, 0.005, 0]} opacity={0.85} scale={12} blur={2.4} far={2} resolution={512} />
      <Floor pal={pal} />
      <Backdrop key={p.circuitId} id={p.circuitId} />

      <PerformanceMonitor onDecline={() => degrade(true)} />
      {/* Moving light panels rendered live into the environment map: the streaks that sweep across the paint. */}
      <Environment frames={degraded ? 1 : Infinity} resolution={256}>
        <Lightformers pal={pal} />
      </Environment>
      <Rig focus={p.focus} preview={p.preview} panelPx={p.panelPx} hotspot={p.hotspot} />

      <EffectComposer multisampling={0}>
        <SMAA />
        <Bloom intensity={pal.night ? 1.1 : 0.5} luminanceThreshold={1} luminanceSmoothing={0.15} mipmapBlur />
        <Vignette offset={0.3} darkness={0.7} />
      </EffectComposer>
    </Canvas>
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

/** The car (still, like a practice-arena idle) and the tyre wall, which borrows the car's own front wheel. */
function Garage({ compound, focus, preview, onTyres, onPick }: Props) {
  const { scene } = useGLTF(MODEL)
  const [hover, setHover] = useState(false)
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
  useEffect(() => { document.body.style.cursor = hover ? 'pointer' : ''; return () => { document.body.style.cursor = '' } }, [hover])
  const isTyre = (e: ThreeEvent<PointerEvent | MouseEvent>) => car.parts.has((e.object as THREE.Mesh).material as THREE.Material)

  return (
    <>
      <group rotation-y={CAR_YAW}>
        <primitive object={scene}
          onPointerMove={(e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); setHover(isTyre(e)) }}
          onPointerOut={() => setHover(false)}
          onClick={(e: ThreeEvent<MouseEvent>) => { if (isTyre(e)) { e.stopPropagation(); onTyres() } }} />
      </group>
      <TyreWall template={car.template} picked={preview} fitted={compound} active={focus === 'tyres'} onPick={onPick} />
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

// Home: a fixed hero shot of the still car (drag to look around; it drifts back after a while).
// Tyres: glide along the wall to the picked wheel; the projection slides left of the panel.
function Rig({ focus, preview, panelPx, hotspot }: { focus: Focus; preview: Compound; panelPx: number; hotspot: RefObject<HTMLElement | null> }) {
  const ctl = useRef<CameraControlsImpl>(null)
  const { camera, size } = useThree()
  const idle = useRef(0), offset = useRef(0), moved = useRef(false)
  const shot = useMemo(() => {
    if (focus === 'home') return { pos: new THREE.Vector3(5.3, 0.9, 9.2), look: new THREE.Vector3(0, 0.55, 0) }
    const look = slotWorld(preview, true)
    return { pos: look.clone().addScaledVector(rackFacing(), 4.4).add(new THREE.Vector3(0, 0.45, 0)), look }
  }, [focus, preview])

  useEffect(() => {
    const c = ctl.current!
    // Look around the shot, never away from it: the dressed part of the world is only what the shot faces.
    const az = Math.atan2(shot.pos.x - shot.look.x, shot.pos.z - shot.look.z)
    c.minAzimuthAngle = az - LOOK_AROUND; c.maxAzimuthAngle = az + LOOK_AROUND
    c.minPolarAngle = 1.2; c.maxPolarAngle = 1.56 // from a little above down to eye level, never under the floor
    c.minDistance = focus === 'home' ? 8 : 3; c.maxDistance = focus === 'home' ? 13 : 5.5
    c.mouseButtons.right = CameraControlsImpl.ACTION.NONE // no panning off the set
    c.touches.two = CameraControlsImpl.ACTION.TOUCH_DOLLY
    c.smoothTime = 0.55
    c.setLookAt(shot.pos.x, shot.pos.y, shot.pos.z, shot.look.x, shot.look.y, shot.look.z, true)
    idle.current = 0
    const touched = () => { idle.current = 0; moved.current = true }
    c.addEventListener('control', touched)
    return () => c.removeEventListener('control', touched)
  }, [shot, focus])

  useFrame((_, dt) => {
    idle.current += dt
    if (moved.current && idle.current > 8) { // the user looked around and let go: settle back on the shot
      moved.current = false
      ctl.current!.setLookAt(shot.pos.x, shot.pos.y, shot.pos.z, shot.look.x, shot.look.y, shot.look.z, true)
    }
    // Tyres: the wall slides left of the panel. Home: the car sits right of the menu.
    offset.current = THREE.MathUtils.lerp(offset.current, focus === 'tyres' ? panelPx / 2 : -size.width * 0.12, 1 - Math.exp(-dt * 4))
    ;(camera as THREE.PerspectiveCamera).setViewOffset(size.width, size.height, offset.current, 0, size.width, size.height)
    const el = hotspot.current
    if (el) {
      camera.updateMatrixWorld()
      const v = WHEEL.clone().add(new THREE.Vector3(0.3, 0.75, 0)).applyEuler(YAW).project(camera) // just above the tyre
      el.style.opacity = '1' // hidden until the first projected position
      el.style.transform = `translate(${((v.x + 1) / 2) * size.width}px, ${((1 - v.y) / 2) * size.height}px) translate(-50%, -50%)`
    }
  })
  return <CameraControls ref={ctl} makeDefault />
}
