import * as THREE from 'three'

// Materials that count as "the tyre" on the SF-26: sidewall (+ tread), hub and brake disc.
export const TYRE_PART = /^(tyre_|sf25_wheel_hub|discs)/

/**
 * The SF-26 sidewall markings are painted Soft red; this recolours red pixels to the compound in a shader.
 * The uniform lives on material.userData because useGLTF caches materials across remounts and three keeps
 * the compiled shader, so a second patch would bind a uniform the shader never reads.
 */
export function compoundUniform(mat: THREE.Material): { value: THREE.Color } {
  const ud = mat.userData as { uCompound?: { value: THREE.Color } }
  if (ud.uCompound) return ud.uCompound
  const u = (ud.uCompound = { value: new THREE.Color('#ff3b3b') })
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uCompound = u
    sh.fragmentShader = 'uniform vec3 uCompound;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      float marking = smoothstep(.12, .3, diffuseColor.r - max(diffuseColor.g, diffuseColor.b));
      diffuseColor.rgb = mix(diffuseColor.rgb, uCompound * (.25 + diffuseColor.r), marking);`)
  }
  mat.needsUpdate = true
  return u
}

export interface WheelInfo { centre: THREE.Vector3; radius: number }

/** Near-side front wheel of the car, in model coordinates (nose +z; the fronts are the narrower pair). */
export function frontWheel(scene: THREE.Object3D): WheelInfo | null {
  let side: THREE.Mesh | undefined
  scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && (m.material as THREE.Material).name === 'tyre_sides') side = m })
  if (!side) return null
  scene.updateMatrixWorld(true)
  const b = new THREE.Box3().setFromObject(side), r = (b.max.y - b.min.y) / 2
  return { centre: new THREE.Vector3(b.max.x - 0.16, b.min.y + r, b.max.z - r), radius: r }
}

/**
 * Cuts the front wheel (every tyre-part triangle inside its box) out of the car as its own group, centred on
 * the hub with the axle along x. Shares the car's vertex buffers; only the index lists are new.
 */
export function extractWheel(scene: THREE.Object3D, w: WheelInfo): THREE.Group {
  const out = new THREE.Group()
  const box = new THREE.Box3(
    new THREE.Vector3(w.centre.x - 0.3, w.centre.y - w.radius - 0.05, w.centre.z - w.radius - 0.08),
    new THREE.Vector3(w.centre.x + 0.3, w.centre.y + w.radius + 0.05, w.centre.z + w.radius + 0.08),
  )
  const toLocal = new THREE.Matrix4().makeTranslation(-w.centre.x, -w.centre.y, -w.centre.z)
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
  scene.updateMatrixWorld(true)
  scene.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh || !TYRE_PART.test((m.material as THREE.Material).name)) return
    const g = m.geometry, pos = g.getAttribute('position'), idx = g.index
    const n = idx ? idx.count : pos.count, at = (i: number) => (idx ? idx.getX(i) : i)
    const keep: number[] = []
    for (let i = 0; i < n; i += 3) {
      a.fromBufferAttribute(pos, at(i)).applyMatrix4(m.matrixWorld)
      b.fromBufferAttribute(pos, at(i + 1)).applyMatrix4(m.matrixWorld)
      c.fromBufferAttribute(pos, at(i + 2)).applyMatrix4(m.matrixWorld)
      if (box.containsPoint(a.add(b).add(c).divideScalar(3))) keep.push(at(i), at(i + 1), at(i + 2))
    }
    if (!keep.length) return
    const geo = new THREE.BufferGeometry()
    for (const [name, attr] of Object.entries(g.attributes)) geo.setAttribute(name, attr)
    geo.setIndex(keep)
    const piece = new THREE.Mesh(geo, m.material)
    piece.matrixAutoUpdate = false
    piece.matrix.multiplyMatrices(toLocal, m.matrixWorld)
    piece.castShadow = true
    out.add(piece)
  })
  return out
}

/** A copy of the wheel whose sidewall has its own compound colour. */
export function wheelFor(template: THREE.Group, colour: THREE.ColorRepresentation): THREE.Group {
  const g = template.clone(true)
  g.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh || (m.material as THREE.Material).name !== 'tyre_sides') return
    const mat = (m.material as THREE.Material).clone()
    mat.userData = {} // clone() deep-copies userData; this wheel needs its own uniform
    compoundUniform(mat).value.set(colour)
    m.material = mat
  })
  return g
}

export interface Livery { on: { value: number }; body: { value: THREE.Color }; accent: { value: THREE.Color } }
/**
 * The SF-26 paint texture is flat Ferrari red with white bands; this repaints red to a team's body colour and
 * white to its accent, keeping the texture's shading. `on` = 0 shows the original Ferrari paint.
 * Same userData pattern as compoundUniform, for the same caching reason.
 */
export function liveryUniforms(mat: THREE.Material): Livery {
  const ud = mat.userData as { livery?: Livery }
  if (ud.livery) return ud.livery
  const u = (ud.livery = { on: { value: 0 }, body: { value: new THREE.Color() }, accent: { value: new THREE.Color() } })
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uLivOn: u.on, uBody: u.body, uAccent: u.accent })
    sh.fragmentShader = 'uniform float uLivOn; uniform vec3 uBody, uAccent;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      vec3 src = diffuseColor.rgb;
      float red = smoothstep(.12, .3, src.r - max(src.g, src.b)), white = smoothstep(.55, .8, min(src.r, min(src.g, src.b)));
      vec3 painted = mix(mix(src, uBody * clamp(src.r / .4, .6, 1.2), red), uAccent * clamp(min(src.r, min(src.g, src.b)) / .9, .6, 1.1), white);
      diffuseColor.rgb = mix(src, painted, uLivOn);`)
  }
  mat.needsUpdate = true
  return u
}
