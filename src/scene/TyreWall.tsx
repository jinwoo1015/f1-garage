import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { COMPOUNDS } from '../data/tyre-model'
import { TYRE_COLOR, TYRE_NAME } from '../data/tyres'
import type { Compound } from '../data/types'
import { wheelFor } from './tyres3d'

// The rack stands just left of the home camera, out of shot, facing across the car (+x); opening Tyres turns the
// camera to it. Slots run along its local x.
export const RACK = { pos: new THREE.Vector3(-4.2, 0, 6.2), yaw: Math.PI / 2 }
const SLOT_GAP = 0.95, WHEEL_Y = 1.0, PULL = 0.6 // the picked wheel slides this far out of the rack
const slotLocal = (i: number, picked: boolean) => new THREE.Vector3((i - 2) * SLOT_GAP, WHEEL_Y + (picked ? 0.05 : 0), picked ? PULL : 0.12)
const toWorld = (v: THREE.Vector3) => v.applyAxisAngle(THREE.Object3D.DEFAULT_UP, RACK.yaw).add(RACK.pos)

/** World position of a compound's wheel (pulled out if it is the picked one), for the camera to aim at. */
export const slotWorld = (c: Compound, picked: boolean) => toWorld(slotLocal(COMPOUNDS.indexOf(c), picked))
/** Unit vector out of the rack's face, towards the viewer. */
export const rackFacing = () => new THREE.Vector3(Math.sin(RACK.yaw), 0, Math.cos(RACK.yaw))

// Editorial name plate: a mono index, the name in italic serif, a hairline in the compound colour.
function plate(c: Compound) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 160
  const x = cv.getContext('2d')!
  x.fillStyle = '#0b0b0e'; x.fillRect(0, 0, 512, 160)
  x.fillStyle = 'rgba(243,239,232,.45)'; x.font = '400 26px "JetBrains Mono", monospace'; x.textBaseline = 'alphabetic'
  x.fillText(`0${COMPOUNDS.indexOf(c) + 1}`, 28, 52)
  x.fillStyle = '#f3efe8'; x.font = 'italic 76px "Instrument Serif", serif'; x.fillText(TYRE_NAME[c], 26, 128)
  x.fillStyle = TYRE_COLOR[c]; x.fillRect(28, 146, 456, 3)
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  return t
}

interface Props { template: THREE.Group | null; picked: Compound; fitted: Compound; active: boolean; hidden?: boolean; onPick: (c: Compound) => void }

export function TyreWall({ template, picked, fitted, active, hidden, onPick }: Props) {
  const wheels = useMemo(() => template && COMPOUNDS.map((c) => wheelFor(template, TYRE_COLOR[c])), [template])
  // Canvas text needs the web fonts loaded first, or the plates fall back to a default face.
  const [fonts, setFonts] = useState(false)
  useEffect(() => { Promise.all(['italic 76px "Instrument Serif"', '26px "JetBrains Mono"'].map((f) => document.fonts.load(f))).finally(() => setFonts(true)) }, [])
  const plates = useMemo(() => (fonts ? COMPOUNDS.map(plate) : []), [fonts])
  useEffect(() => () => plates.forEach((t) => t.dispose()), [plates])
  const slots = useRef<(THREE.Group | null)[]>([])
  const spin = useRef<(THREE.Group | null)[]>([])
  const [hover, setHover] = useState<Compound | null>(null)
  useEffect(() => { document.body.style.cursor = hover ? 'pointer' : ''; return () => { document.body.style.cursor = '' } }, [hover])

  useFrame((_, dt) => {
    const k = 1 - Math.exp(-dt * 6)
    COMPOUNDS.forEach((c, i) => {
      const isPicked = active && c === picked
      slots.current[i]?.position.lerp(slotLocal(i, isPicked), k)
      const s = spin.current[i]
      if (!s) return
      // Picked: a slow turntable showing tread and sidewall. Others ease back to face out of the rack.
      if (isPicked) s.rotation.y += dt * 0.6
      else s.rotation.y = THREE.MathUtils.lerp(s.rotation.y, Math.round(s.rotation.y / (Math.PI * 2)) * Math.PI * 2, k)
    })
  })

  return (
    <group position={RACK.pos} rotation-y={RACK.yaw} visible={!hidden}>
      {/* Backboard, plinth, LED crown */}
      <mesh position={[0, 1.15, -0.1]} receiveShadow><boxGeometry args={[5.3, 2.3, 0.12]} /><meshStandardMaterial color="#14151b" metalness={0.75} roughness={0.38} /></mesh>
      <mesh position={[0, 0.06, 0.25]} receiveShadow castShadow><boxGeometry args={[5.5, 0.12, 0.95]} /><meshStandardMaterial color="#1b1c22" metalness={0.6} roughness={0.45} /></mesh>
      <mesh position={[0, 2.33, -0.02]}><boxGeometry args={[5.3, 0.05, 0.05]} /><meshBasicMaterial color={new THREE.Color('#e10600').multiplyScalar(4)} toneMapped={false} /></mesh>
      <pointLight position={[0, 2.2, 1.6]} intensity={active ? 9 : 4} distance={7} decay={1.6} color="#fff2e2" />
      {COMPOUNDS.map((c, i) => (
        <group key={c}>
          {/* axle peg and a coloured underglow per slot */}
          <mesh position={[(i - 2) * SLOT_GAP, WHEEL_Y, -0.02]} rotation-x={Math.PI / 2}><cylinderGeometry args={[0.045, 0.045, 0.2, 16]} /><meshStandardMaterial color="#9aa1ab" metalness={0.9} roughness={0.25} /></mesh>
          <mesh position={[(i - 2) * SLOT_GAP, 0.125, 0.7]}><boxGeometry args={[0.62, 0.01, 0.06]} /><meshBasicMaterial color={new THREE.Color(TYRE_COLOR[c]).multiplyScalar(c === fitted ? 3 : 0.8)} toneMapped={false} /></mesh>
          {plates[i] && <mesh position={[(i - 2) * SLOT_GAP, 0.29, 0.06]}><planeGeometry args={[0.8, 0.25]} /><meshBasicMaterial map={plates[i]} toneMapped={false} /></mesh>}
          <group ref={(g) => { slots.current[i] = g }} position={slotLocal(i, false)}
            onPointerOver={(e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); setHover(c) }}
            onPointerOut={() => setHover((h) => (h === c ? null : h))}
            onClick={(e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); onPick(c) }}>
            {/* axle along z so the marked sidewall faces out of the rack */}
            <group ref={(g) => { spin.current[i] = g }}>
              {wheels && <primitive object={wheels[i]} rotation-y={-Math.PI / 2} scale={hover === c && !(active && c === picked) ? 1.04 : 1} />}
            </group>
          </group>
        </group>
      ))}
    </group>
  )
}
