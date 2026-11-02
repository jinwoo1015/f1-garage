import { createContext, Suspense, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import { Stars, useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { rng } from '../data/circuits'
import { NIGHT_RACES } from '../data/weather'

// Each circuit's backdrop: a sky/light palette plus landmarks. World units are metres; the car sits at the
// origin; at(a, r) is a (deg) off the home camera's line of sight past the car, r metres out. The car sits right of
// the menu, so the open sky is roughly a = -5..25; landmarks go there.
export interface Palette {
  top: string; horizon: string; ground: string; fog: [number, number]
  night: boolean; key: string; keyI: number; accent: string; lit: string; exposure: number
}

const NIGHT: Palette = { top: '#03040a', horizon: '#1a1530', ground: '#07080c', fog: [90, 420], night: true, key: '#b9c6ff', keyI: 1.2, accent: '#ff2bd6', lit: '#ffd9a0', exposure: 1 }
const DAY: Palette = { top: '#3d6ea8', horizon: '#c9d6e2', ground: '#2a2f2a', fog: [120, 520], night: false, key: '#fff1dc', keyI: 2.4, accent: '#e10600', lit: '#fff6d8', exposure: 0.9 }

const P: Record<string, Palette> = {
  vegas: { ...NIGHT, horizon: '#2a1240', accent: '#ff2bd6', lit: '#ffcf7a' },
  marina_bay: { ...NIGHT, horizon: '#0d2236', accent: '#00e5ff', lit: '#e8f4ff' },
  monaco: { ...DAY, top: '#4f6f9a', horizon: '#f2c98f', key: '#ffd39a', accent: '#ff8a3d', fog: [160, 700] },
  suzuka: { ...DAY, top: '#2b2f5c', horizon: '#ff9a62', key: '#ffb37a', keyI: 1.6, accent: '#ff5a1f', exposure: 0.85 },
  silverstone: { ...DAY, top: '#7d8794', horizon: '#c3c8cd', ground: '#2f3a2c', key: '#eef2f6', keyI: 1.4, accent: '#3b82f6', fog: [80, 420] },
  monza: { ...DAY, top: '#3d7cc9', horizon: '#e9e2c8', key: '#fff0d2', accent: '#16a34a' },
}
export const paletteFor = (id: string) => P[id] ?? (NIGHT_RACES.has(id) ? NIGHT : DAY)
export const LANDMARKS: Record<string, string> = {
  vegas: 'The Strip', marina_bay: 'Marina Bay', monaco: 'Monte Carlo harbour', suzuka: 'Suzuka wheel', silverstone: 'The Wing', monza: 'Royal park',
}

const deg = Math.PI / 180
const VIEW = -30 // home camera bearing (Showroom: camera at (7.5, 2, 13) looking at the car)
const at = (a: number, r: number) => new THREE.Vector3(r * Math.sin((a + VIEW) * deg), 0, -r * Math.cos((a + VIEW) * deg))

// ---- shared kit: lit-window facades per palette ----
interface Kit { facade: (color: string) => THREE.Material; glow: (color: string, i?: number) => THREE.Material; p: Palette; dispose: () => void }
const KitCtx = createContext<Kit>(null!)

function windowTexture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64
  const x = cv.getContext('2d')!, r = rng('windows')
  x.fillStyle = '#000'; x.fillRect(0, 0, 64, 64)
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
    const v = r()
    x.fillStyle = v > 0.62 ? '#fff' : v > 0.45 ? '#4a4a4a' : '#0c0c0c'
    x.fillRect(i * 8 + 2, j * 8 + 2, 4, 5)
  }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace
  return t
}

function useKit(p: Palette): Kit {
  const tex = useMemo(windowTexture, [])
  const kit = useMemo(() => {
    const cache = new Map<string, THREE.Material>()
    const get = (k: string, make: () => THREE.Material) => cache.get(k) ?? (cache.set(k, make()), cache.get(k)!)
    return {
      p,
      facade: (color: string) => get(`f${color}`, () => new THREE.MeshStandardMaterial({
        color, roughness: 0.55, metalness: 0.3, emissive: p.lit, emissiveMap: tex, emissiveIntensity: p.night ? 0.75 : 0.04,
      })),
      glow: (color: string, i = 2) => get(`g${color}${i}`, () => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(i), toneMapped: false })),
      dispose: () => cache.forEach((m) => m.dispose()),
    }
  }, [p, tex])
  useEffect(() => () => kit.dispose(), [kit])
  return kit
}

// Box that sits on the ground, with window UVs scaled to its size (one window tile per 4 m).
const boxGeo = new Map<string, THREE.BufferGeometry>()
function tower(w: number, h: number, d: number) {
  const k = `${w}|${h}|${d}`
  if (!boxGeo.has(k)) {
    const g = new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0)
    const uv = g.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(1, w / 4), uv.getY(i) * Math.max(1, h / 4))
    boxGeo.set(k, g)
  }
  return boxGeo.get(k)!
}

/** Places children at (a, r) on the ground, local +z facing the car. */
function Spot({ a, r, y = 0, children }: { a: number; r: number; y?: number; children: ReactNode }) {
  const p = at(a, r)
  return <group position={[p.x, y, p.z]} rotation-y={Math.atan2(-p.x, -p.z)}>{children}</group>
}

function Tower({ w, h, d = w, color = '#252a36' }: { w: number; h: number; d?: number; color?: string }) {
  const k = useContext(KitCtx)
  return <mesh geometry={tower(w, h, d)} material={k.facade(color)} castShadow={false} />
}

function Skyline({ a0, a1, r0, r1, n, h0, h1, colors, seed, y = () => 0, crown }: {
  a0: number; a1: number; r0: number; r1: number; n: number; h0: number; h1: number; colors: string[]; seed: string; y?: (r: number) => number
  crown?: string[] // neon band around each roof
}) {
  const k = useContext(KitCtx)
  const items = useMemo(() => {
    const r = rng(seed)
    return Array.from({ length: n }, () => {
      const dist = r0 + r() * (r1 - r0)
      return { a: a0 + r() * (a1 - a0), dist, w: Math.round(6 + r() * 12), h: Math.round(h0 + r() ** 1.6 * (h1 - h0)), c: colors[Math.floor(r() * colors.length)] }
    })
  }, [a0, a1, r0, r1, n, h0, h1, colors, seed])
  return <>{items.map((b, i) => (
    <Spot key={i} a={b.a} r={b.dist} y={y(b.dist)}>
      <Tower w={b.w} h={b.h} d={Math.round(b.w * 0.8)} color={b.c} />
      {crown && <mesh position-y={b.h - 1.5} material={k.glow(crown[i % crown.length], 2.6)}><boxGeometry args={[b.w + 0.3, 1.2, Math.round(b.w * 0.8) + 0.3]} /></mesh>}
    </Spot>
  ))}</>
}

function Grandstand({ len = 50, tiers = 5, roof = true, crowd = ['#e10600', '#f2f2f2', '#ffd400', '#3671c6'] }) {
  const k = useContext(KitCtx)
  return (
    <group>
      {Array.from({ length: tiers }, (_, i) => (
        <mesh key={i} position={[0, 1 + i * 1.6, -i * 2]} material={k.facade(crowd[i % crowd.length])}>
          <boxGeometry args={[len, 2 + i * 0.2, 2]} />
        </mesh>
      ))}
      {roof && <mesh position={[0, tiers * 1.6 + 4, -tiers]} rotation-x={0.12}><boxGeometry args={[len + 4, 0.4, tiers * 2 + 4]} /><meshStandardMaterial color="#d8dde3" metalness={0.6} roughness={0.35} /></mesh>}
    </group>
  )
}

function Water({ r0 = 34, r1 = 160, color = '#0b3d5a' }) {
  const geo = useMemo(() => new THREE.RingGeometry(r0, r1, 96, 1, -0.15, Math.PI + 0.3).rotateX(-Math.PI / 2), [r0, r1])
  return <mesh geometry={geo} position-y={0.02} rotation-y={-VIEW * deg}><meshStandardMaterial color={color} roughness={0.08} metalness={0.7} /></mesh>
}

function Forest({ n, a0 = -95, a1 = 95, r0, r1, seed, color = '#24402a', h = [8, 16] as [number, number] }: {
  n: number; a0?: number; a1?: number; r0: number; r1: number; seed: string; color?: string; h?: [number, number]
}) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useEffect(() => {
    const r = rng(seed), m = new THREE.Matrix4()
    for (let i = 0; i < n; i++) {
      const p = at(a0 + r() * (a1 - a0), r0 + r() * (r1 - r0)), s = h[0] + r() * (h[1] - h[0])
      ref.current!.setMatrixAt(i, m.compose(p.setY(s / 2), new THREE.Quaternion(), new THREE.Vector3(s * 0.35, s, s * 0.35)))
    }
    ref.current!.instanceMatrix.needsUpdate = true
  }, [n, a0, a1, r0, r1, seed, h])
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, n]}>
      <coneGeometry args={[1, 1, 7]} />
      <meshStandardMaterial color={color} roughness={0.9} />
    </instancedMesh>
  )
}

function Mountains({ r = 380, n = 9, color = '#3e4a5c', seed = 'mtn', h = [90, 160] as [number, number] }) {
  const items = useMemo(() => {
    const g = rng(seed)
    return Array.from({ length: n }, (_, i) => ({ a: -100 + (200 * i) / (n - 1) + (g() - 0.5) * 12, h: h[0] + g() * (h[1] - h[0]) }))
  }, [n, seed, h])
  return <>{items.map((m, i) => { const p = at(m.a, r); return <mesh key={i} position={[p.x, m.h / 2 - 2, p.z]}><coneGeometry args={[m.h * 1.3, m.h, 6]} /><meshStandardMaterial color={color} roughness={1} flatShading /></mesh> })}</>
}

function Wheel({ R = 18, gondolas = 24, rim = '#ffffff', glow = 2 }) {
  const k = useContext(KitCtx)
  const spin = useRef<THREE.Group>(null)
  useFrame((_, dt) => { spin.current!.rotation.z += dt * 0.04 })
  return (
    <group position-y={R + 4}>
      {[-0.4, 0.4].map((x) => <mesh key={x} position={[0, -R / 2 - 2, x * 6]} rotation-x={x * 0.5}><boxGeometry args={[0.8, R + 6, 0.8]} /><meshStandardMaterial color="#555b66" /></mesh>)}
      <group ref={spin}>
        <mesh material={k.glow(rim, glow)}><torusGeometry args={[R, 0.35, 8, 96]} /></mesh>
        {Array.from({ length: gondolas }, (_, i) => {
          const t = (i / gondolas) * Math.PI * 2
          return (
            <group key={i}>
              <mesh rotation-z={t} position={[(Math.cos(t) * R) / 2, (Math.sin(t) * R) / 2, 0]}><boxGeometry args={[R, 0.12, 0.12]} /><meshStandardMaterial color="#9aa3b0" /></mesh>
              <mesh position={[Math.cos(t) * R, Math.sin(t) * R - 1.2, 0]} material={k.facade(['#e10600', '#ffd400', '#3671c6', '#16a34a'][i % 4])}><boxGeometry args={[1.6, 1.8, 1.6]} /></mesh>
            </group>
          )
        })}
      </group>
    </group>
  )
}

// ---- licensed landmark models ----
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
}

// Every GLB in src/assets/landmarks/ (built from models-src/ by `npm run models`) is available by file name; a
// landmark without a file falls back to its hand-built version, so the scene works before the downloads arrive.
const FILES = import.meta.glob('../assets/landmarks/*.glb', { query: '?url', import: 'default', eager: true }) as Record<string, string>
const landmarkUrl = (name: string): string | undefined => FILES[`../assets/landmarks/${name}.glb`]

/** A downloaded model, scaled to a real-world height, set on the ground and centred; yaw turns its front to the car. */
function LandmarkModel({ url, height, yaw = 0, glow = 0 }: { url: string; height: number; yaw?: number; glow?: number }) {
  const { scene } = useGLTF(url)
  const obj = useMemo(() => {
    const o = scene.clone(true)
    const b = new THREE.Box3().setFromObject(o), size = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3())
    const k = height / size.y
    o.position.set(-c.x * k, -b.min.y * k, -c.z * k); o.scale.setScalar(k)
    // Models with their own night-light map keep it; others glow from their colour map so they don't sit dark.
    if (glow) o.traverse((n) => {
      const m = (n as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined
      if (!m || !('emissive' in m)) return
      if (m.emissiveMap) m.emissiveIntensity = glow * 2
      else if (m.map) { m.emissive.set('#ffffff'); m.emissiveMap = m.map; m.emissiveIntensity = glow }
    })
    const g = new THREE.Group(); g.rotation.y = yaw; g.add(o)
    return g
  }, [scene, height, yaw, glow])
  return <primitive object={obj} />
}

/** The downloaded model when its file exists, otherwise the hand-built fallback. */
function Landmark({ name, height, yaw, glow, children }: { name: string; height: number; yaw?: number; glow?: number; children?: ReactNode }) {
  const url = landmarkUrl(name)
  return url ? <Suspense fallback={null}><LandmarkModel url={url} height={height} yaw={yaw} glow={glow} /></Suspense> : <>{children}</>
}

// ---- circuits ----

// The Sphere's LED skin cycles through the content it is known for. Each is an equirect canvas; u = 0.25 faces the
// car (local +z of the Spot), so that is where each picture is centred.
const SPHERE_W = 2048, SPHERE_H = 1024, FRONT = SPHERE_W * 0.25
function sphereCanvas(draw: (x: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas'); cv.width = SPHERE_W; cv.height = SPHERE_H
  draw(cv.getContext('2d')!)
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  return t
}
const eye = () => sphereCanvas((x) => {
  x.fillStyle = '#f1ece4'; x.fillRect(0, 0, SPHERE_W, SPHERE_H)
  const r = rng('veins'); x.strokeStyle = 'rgba(190,40,40,.35)'; x.lineWidth = 3
  for (let i = 0; i < 60; i++) { // bloodshot veins creeping in from the edges of the white
    let px = FRONT + (r() - 0.5) * 900, py = SPHERE_H / 2 + (r() - 0.5) * 700
    x.beginPath(); x.moveTo(px, py)
    for (let k = 0; k < 6; k++) { px += (FRONT - px) * 0.12 + (r() - 0.5) * 40; py += (SPHERE_H / 2 - py) * 0.12 + (r() - 0.5) * 40; x.lineTo(px, py) }
    x.stroke()
  }
  const iris = x.createRadialGradient(FRONT, SPHERE_H / 2, 40, FRONT, SPHERE_H / 2, 230)
  iris.addColorStop(0, '#0a2a1c'); iris.addColorStop(0.35, '#1f8a5a'); iris.addColorStop(0.75, '#3fb4d8'); iris.addColorStop(1, '#0d2033')
  x.fillStyle = iris; x.beginPath(); x.ellipse(FRONT, SPHERE_H / 2, 230, 230, 0, 0, Math.PI * 2); x.fill()
  x.strokeStyle = 'rgba(255,255,255,.12)'; x.lineWidth = 2
  for (let a = 0; a < Math.PI * 2; a += 0.06) { x.beginPath(); x.moveTo(FRONT + Math.cos(a) * 90, SPHERE_H / 2 + Math.sin(a) * 90); x.lineTo(FRONT + Math.cos(a) * 225, SPHERE_H / 2 + Math.sin(a) * 225); x.stroke() }
  x.fillStyle = '#050505'; x.beginPath(); x.ellipse(FRONT, SPHERE_H / 2, 90, 90, 0, 0, Math.PI * 2); x.fill()
  x.fillStyle = 'rgba(255,255,255,.85)'; x.beginPath(); x.ellipse(FRONT - 60, SPHERE_H / 2 - 70, 34, 26, -0.5, 0, Math.PI * 2); x.fill()
})
const earth = () => sphereCanvas((x) => {
  x.fillStyle = '#0b3d7a'; x.fillRect(0, 0, SPHERE_W, SPHERE_H)
  const r = rng('continents')
  for (let i = 0; i < 26; i++) { // blobby continents from overlapping ellipses
    const cx = r() * SPHERE_W, cy = SPHERE_H * (0.2 + r() * 0.6), s = 60 + r() * 140
    x.fillStyle = r() > 0.4 ? '#2f7a3a' : '#8a7a4a'
    for (let k = 0; k < 9; k++) { x.beginPath(); x.ellipse(cx + (r() - 0.5) * s * 2, cy + (r() - 0.5) * s, s * (0.4 + r() * 0.6), s * (0.3 + r() * 0.5), r() * 3, 0, Math.PI * 2); x.fill() }
  }
  x.fillStyle = '#eef4f8'; x.fillRect(0, 0, SPHERE_W, 70); x.fillRect(0, SPHERE_H - 70, SPHERE_W, 70) // ice caps
  x.fillStyle = 'rgba(255,255,255,.45)'
  for (let i = 0; i < 140; i++) { x.beginPath(); x.ellipse(r() * SPHERE_W, r() * SPHERE_H, 30 + r() * 90, 8 + r() * 18, r() * 0.6 - 0.3, 0, Math.PI * 2); x.fill() }
})
const grandPrix = () => sphereCanvas((x) => {
  const g = x.createLinearGradient(0, 0, 0, SPHERE_H); g.addColorStop(0, '#2a0004'); g.addColorStop(0.5, '#e10600'); g.addColorStop(1, '#2a0004')
  x.fillStyle = g; x.fillRect(0, 0, SPHERE_W, SPHERE_H)
  for (let i = 0; i < SPHERE_W / 32; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? '#fff' : '#111'; x.fillRect(i * 32, 700 + j * 32, 32, 32) }
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'
  x.font = '900 italic 150px "Titillium Web", sans-serif'; x.fillText('LAS VEGAS', FRONT, 430)
  x.font = '700 64px "Titillium Web", sans-serif'; x.fillText('G R A N D   P R I X', FRONT, 560)
  x.fillText('LAS VEGAS', FRONT + SPHERE_W / 2, 470) // the far side, for anyone who orbits round
})

function VegasSphere({ R = 16 }) {
  const tex = useMemo(() => [eye(), earth(), grandPrix()], [])
  useEffect(() => () => tex.forEach((t) => t.dispose()), [tex])
  const mat = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, a: { value: tex[0] }, b: { value: tex[1] }, c: { value: tex[2] } }, toneMapped: false, fog: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform float t; uniform sampler2D a, b, c; varying vec2 vUv;
      void main(){
        // 9 s per picture with a 1.5 s crossfade; the earth slowly turns.
        float phase = mod(t / 9., 3.), w = smoothstep(.83, 1., fract(phase));
        vec2 uvE = vec2(vUv.x + t * .01, vUv.y);
        vec3 pa = texture2D(a, vUv).rgb, pb = texture2D(b, uvE).rgb, pc = texture2D(c, vUv).rgb;
        vec3 now = phase < 1. ? pa : phase < 2. ? pb : pc, next = phase < 1. ? pb : phase < 2. ? pc : pa;
        vec3 col = mix(now, next, w);
        vec2 led = fract(vUv * vec2(640., 320.)) - .5; // the LED pucks
        float dotMask = smoothstep(.5, .25, length(led));
        gl_FragColor = vec4(col * (.25 + 1.25 * dotMask), 1.);
      }`,
  }), [tex])
  useFrame((_, dt) => { mat.uniforms.t.value += dt })
  return <mesh position-y={R * 0.85} material={mat}><sphereGeometry args={[R, 96, 64]} /></mesh>
}

function Vegas() {
  const k = useContext(KitCtx)
  return (
    <>
      <Spot a={15} r={210}><VegasSphere R={22} /></Spot>
      {/* Luxor pyramid with its sky beam */}
      <Spot a={-3} r={250}>
        <Landmark name="luxor" height={40} glow={0.6}>
          <mesh position-y={15} rotation-y={Math.PI / 4}><coneGeometry args={[26, 30, 4]} /><meshStandardMaterial color="#0c0d10" metalness={0.9} roughness={0.15} /></mesh>
        </Landmark>
        <mesh position-y={330}><cylinderGeometry args={[0.8, 1.6, 600, 12, 1, true]} /><meshBasicMaterial color="#cfe3ff" transparent opacity={0.28} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} /></mesh>
      </Spot>
      {/* Paris Las Vegas' Eiffel Tower */}
      <Spot a={2} r={185}>
        <Landmark name="eiffel" height={52} glow={0.8}>
          <mesh position-y={24}><coneGeometry args={[11, 48, 4, 14, true]} /><meshBasicMaterial color={new THREE.Color('#ffcf7a').multiplyScalar(1.6)} wireframe toneMapped={false} /></mesh>
          {[12, 26].map((y) => <mesh key={y} position-y={y} material={k.glow('#ffcf7a', 1.4)}><boxGeometry args={[18 - y * 0.35, 0.8, 18 - y * 0.35]} /></mesh>)}
        </Landmark>
      </Spot>
      {/* Bellagio and its fountains; the sign right behind the car says where we are */}
      <Spot a={-17} r={310}><Landmark name="bellagio" height={52} glow={0.6} /></Spot>
      <Spot a={-9} r={34}><Landmark name="vegas_sign" height={8} glow={0.5} /></Spot>
      <Skyline a0={-92} a1={92} r0={240} r1={380} n={60} h0={22} h1={72} colors={['#1d2230', '#2b2433', '#3a3326', '#232a2a']} seed="vegas"
        crown={['#ff2bd6', '#00e5ff', '#ffd400', '#ff5a1f']} />
    </>
  )
}

function Monaco() {
  const k = useContext(KitCtx)
  // The town climbs a bowl of hillside from the harbour edge.
  const hill = (r: number) => Math.max(0, (r - 150) * 0.55)
  const bowl = useMemo(() => new THREE.LatheGeometry([new THREE.Vector2(150, 0), new THREE.Vector2(330, hill(330)), new THREE.Vector2(331, -1)], 64, Math.PI / 2 - 0.2, Math.PI + 0.4), [])
  const yachts = useMemo(() => { const r = rng('yachts'); return Array.from({ length: 14 }, () => ({ a: -70 + r() * 140, d: 48 + r() * 80, s: 0.7 + r() * 0.8 })) }, [])
  return (
    <>
      <Water />
      <mesh geometry={bowl} rotation-y={-VIEW * deg}><meshStandardMaterial color="#506b45" roughness={1} side={THREE.DoubleSide} /></mesh>
      {yachts.map((y, i) => (
        <Spot key={i} a={y.a} r={y.d}>
          <group scale={y.s} rotation-y={Math.PI / 2}>
            <mesh position-y={0.9}><boxGeometry args={[12, 1.8, 3.4]} /><meshStandardMaterial color="#f4f6f8" roughness={0.2} metalness={0.2} /></mesh>
            <mesh position={[-1, 2.5, 0]}><boxGeometry args={[6, 1.6, 2.6]} /><meshStandardMaterial color="#e3e7ec" /></mesh>
            <mesh position={[-1, 2.5, 0]} scale={[1.01, 0.35, 1.01]}><boxGeometry args={[6, 1.6, 2.6]} /><meshStandardMaterial color="#1b2633" roughness={0.1} /></mesh>
            <mesh position={[0, 7, 0]}><cylinderGeometry args={[0.08, 0.08, 9]} /><meshStandardMaterial color="#c7ccd4" /></mesh>
          </group>
        </Spot>
      ))}
      <Skyline a0={-95} a1={95} r0={156} r1={300} n={120} h0={6} h1={26} y={hill}
        colors={['#e9d8b4', '#e7b98f', '#f1e6d0', '#d99a7a', '#efe1a8', '#c9b79c']} seed="monaco" />
      {/* Casino: beige hall, copper dome, two towers */}
      <Spot a={8} r={165} y={hill(165)}>
        <mesh material={k.facade('#e8dcc0')} geometry={tower(30, 12, 14)} />
        <mesh position-y={12}><sphereGeometry args={[5.5, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} /><meshStandardMaterial color="#6f9a8a" metalness={0.5} roughness={0.4} /></mesh>
        {[-12, 12].map((x) => <mesh key={x} position={[x, 0, 4]} material={k.facade('#e8dcc0')} geometry={tower(4, 18, 4)} />)}
      </Spot>
      <Mountains r={420} color="#5d6c78" h={[120, 190]} seed="alps" />
    </>
  )
}

function Singapore() {
  const k = useContext(KitCtx)
  return (
    <>
      <Water r1={150} color="#071a26" />
      {/* Marina Bay Sands: three towers and the SkyPark */}
      <Spot a={9} r={230}>
        {[-15, 0, 15].map((x, i) => <group key={x} position-x={x} rotation-z={(i - 1) * 0.03}><Tower w={9} h={40} d={6} color="#2a3444" /></group>)}
        <mesh position-y={42}><boxGeometry args={[54, 2.4, 9]} /><meshStandardMaterial color="#d7dde4" metalness={0.5} roughness={0.3} /></mesh>
        <mesh position-y={40.6} material={k.glow('#00e5ff', 2)}><boxGeometry args={[52, 0.3, 9.2]} /></mesh>
      </Spot>
      <Spot a={26} r={170}><Wheel R={20} rim="#9fe8ff" glow={2.2} gondolas={28} /></Spot>
      {/* Supertrees */}
      {[[-12, 150, 20], [-6, 168, 26], [-1, 145, 16], [-18, 175, 23], [-24, 155, 18]].map(([a, r, h], i) => (
        <Spot key={i} a={a} r={r}>
          <mesh position-y={h / 2}><coneGeometry args={[1.8, h, 8, 10, true]} /><meshBasicMaterial color={new THREE.Color('#c13cff').multiplyScalar(1.6)} wireframe toneMapped={false} /></mesh>
          <mesh position-y={h + 1.2} rotation-x={Math.PI} material={k.glow(i % 2 ? '#ff2bd6' : '#7c3aed', 2.2)}><coneGeometry args={[6, 2.6, 16, 1, true]} /></mesh>
        </Spot>
      ))}
      <Skyline a0={-95} a1={95} r0={290} r1={400} n={44} h0={40} h1={95} colors={['#1f2633', '#283142', '#1b2230']} seed="sg" />
    </>
  )
}

// Sakura groves: [angle, distance, height, yaw] for each copy of the cherry-tree pack.
const SAKURA: [number, number, number, number][] = [[-22, 44, 9, 0.4], [-13, 62, 11, 2.1], [-30, 70, 10, 4], [4, 58, 9, 1.2], [-4, 90, 12, 3.3], [22, 75, 10, 5.1]]

function Suzuka() {
  return (
    <>
      {/* Suzuka Circuit's own Ferris wheel, in the amusement park inside the track */}
      <Spot a={16} r={140}>
        <Landmark name="ferris_wheel" height={55} glow={0.5}><Wheel R={18} rim="#ffd9b0" glow={1.4} /></Landmark>
      </Spot>
      {/* Shrine gate and lanterns right behind the car (Tsubaki Grand Shrine is in Suzuka city), a pagoda beyond */}
      <Spot a={-11} r={30}><Landmark name="torii" height={9} /></Spot>
      <Spot a={-5} r={22}><Landmark name="lanterns" height={1.8} glow={0.4} /></Spot>
      <Spot a={4} r={160}><Landmark name="pagoda" height={42} glow={0.5} /></Spot>
      {SAKURA.map(([a, r, h, yaw]) => <Spot key={`${a},${r}`} a={a} r={r}><Landmark name="sakura" height={h} yaw={yaw} /></Spot>)}
      <Spot a={-34} r={110}><Grandstand len={50} /></Spot>
      <Forest n={420} r0={160} r1={300} seed="suzuka" color="#22392a" />
      <Mountains r={360} color="#33395e" h={[80, 140]} seed="suzuka-m" />
    </>
  )
}

function Silverstone() {
  const k = useContext(KitCtx)
  const roof = useMemo(() => new THREE.CylinderGeometry(7, 7, 96, 32, 1, false, -Math.PI / 2, Math.PI).rotateZ(Math.PI / 2), [])
  return (
    <>
      {/* The Wing: glass pit building with its curved roof */}
      <Spot a={8} r={115}>
        <mesh material={k.facade('#1e3a5c')} geometry={tower(94, 9, 14)} />
        <mesh geometry={roof} position-y={9} scale={[1, 0.45, 1]}><meshStandardMaterial color="#e8ecf0" metalness={0.6} roughness={0.3} /></mesh>
      </Spot>
      {[-16, 30].map((a) => <Spot key={a} a={a} r={96}><Grandstand len={44} crowd={['#1d4ed8', '#f2f2f2', '#e10600']} /></Spot>)}
      <Spot a={-40} r={92}><Grandstand len={40} crowd={['#1d4ed8', '#f2f2f2', '#e10600']} /></Spot>
      <Forest n={160} r0={120} r1={260} seed="silverstone" color="#2c4a2c" h={[10, 18]} />
    </>
  )
}

function Monza() {
  const k = useContext(KitCtx)
  const banking = useMemo(() => {
    const c = at(-14, 210), th = Math.atan2(-c.x, -c.z)
    return { c, g: new THREE.CylinderGeometry(64, 58, 9, 48, 1, true, th - 0.55, 1.1) }
  }, [])
  return (
    <>
      {/* The podium that hangs over the main straight */}
      <Spot a={10} r={70}>
        {[-8, 8].map((x) => <mesh key={x} position={[x, 5, 0]}><boxGeometry args={[0.8, 10, 0.8]} /><meshStandardMaterial color="#444" /></mesh>)}
        <mesh position-y={10.5}><boxGeometry args={[22, 1.2, 8]} /><meshStandardMaterial color="#1b1c22" /></mesh>
        {['#16a34a', '#f2f2f2', '#e10600'].map((c, i) => <mesh key={c} position={[-6 + i * 6, 12.2, 4.05]} material={k.glow(c, 1.1)}><planeGeometry args={[6, 2.2]} /></mesh>)}
      </Spot>
      <mesh geometry={banking.g} position={[banking.c.x, 4.5, banking.c.z]}><meshStandardMaterial color="#8d8f8c" roughness={0.95} side={THREE.DoubleSide} /></mesh>
      <Forest n={620} r0={130} r1={300} seed="monza" color="#21402a" h={[12, 22]} />
      <Spot a={28} r={94}><Grandstand len={44} crowd={['#e10600', '#ffd400', '#e10600']} /></Spot>
    </>
  )
}

function Generic({ p }: { p: Palette }) {
  return (
    <>
      {[-14, 22].map((a) => <Spot key={a} a={a} r={95}><Grandstand len={40} /></Spot>)}
      <Skyline a0={-95} a1={95} r0={150} r1={260} n={36} h0={12} h1={55} colors={p.night ? ['#1d2230', '#262b38'] : ['#8a929e', '#a4abb5', '#6f7783']} seed="generic" />
      {!p.night && <Forest n={200} r0={150} r1={280} seed="generic-f" />}
    </>
  )
}

const SCENES: Record<string, () => ReactNode> = { vegas: Vegas, monaco: Monaco, marina_bay: Singapore, suzuka: Suzuka, silverstone: Silverstone, monza: Monza }

/** Sky dome and the circuit's landmarks, which grow out of the ground when the circuit changes. */
export function Backdrop({ id }: { id: string }) {
  const p = paletteFor(id)
  const kit = useKit(p)
  const rise = useRef<THREE.Group>(null)
  const born = useRef(-1)
  useFrame(({ clock }) => {
    if (born.current < 0) born.current = clock.elapsedTime
    const k = Math.min(1, (clock.elapsedTime - born.current) / 1.4), e = 1 - (1 - k) ** 4
    rise.current!.scale.y = Math.max(0.001, e)
  })
  const Scene = SCENES[id]
  return (
    <KitCtx.Provider value={kit}>
      <Sky p={p} />
      {p.night && <Stars radius={700} depth={60} count={2500} factor={18} fade speed={0.3} />}
      <group ref={rise}>{Scene ? <Scene /> : <Generic p={p} />}</group>
    </KitCtx.Provider>
  )
}

function Sky({ p }: { p: Palette }) {
  const mat = useMemo(() => new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(p.top) }, horizon: { value: new THREE.Color(p.horizon) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 horizon; varying vec3 vP; void main(){ float h = clamp(vP.y * 2.2, 0., 1.); gl_FragColor = vec4(mix(horizon, top, pow(h, .7)), 1.); }',
  }), [p])
  useEffect(() => () => mat.dispose(), [mat])
  return <mesh material={mat} scale={1000}><sphereGeometry args={[1, 32, 16]} /></mesh>
}
