import { AmbientLight, Box3, Color, DirectionalLight, Mesh, MeshLambertMaterial, PerspectiveCamera, Scene, SRGBColorSpace, Vector3, WebGLRenderer } from 'three'
import { accessory } from './accessories'
import { ITEMS } from './model'

let cache: Record<string, string> | null = null

/** Photograph each real accessory once so the tray shows exactly what you get. */
export function thumbnails() {
  if (cache) return cache
  const size = 144
  const gl = new WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
  gl.outputColorSpace = SRGBColorSpace
  gl.setSize(size, size, false)
  const scene = new Scene()
  scene.add(new AmbientLight(new Color('#b9ccff'), 2.1))
  const sun = new DirectionalLight(new Color('#fff3e4'), 2.6)
  sun.position.set(-2, 3, 4)
  scene.add(sun)
  const cam = new PerspectiveCamera(24, 1, 0.1, 40)
  const mat = new MeshLambertMaterial({ vertexColors: true })
  const mesh = new Mesh(undefined, mat)
  scene.add(mesh)
  const out: Record<string, string> = {}
  for (const { id, kind } of ITEMS) {
    mesh.geometry = accessory(id)
    mesh.rotation.set(kind === 'hat' ? 0.12 : 0.1, kind === 'nose' ? -1.05 : kind === 'arms' ? -1.3 : kind === 'scarf' ? -0.25 : -0.3, 0)
    mesh.position.set(0, 0, 0)
    mesh.updateMatrixWorld()
    const b = new Box3().setFromObject(mesh, true)
    const c = b.getCenter(new Vector3())
    const s = b.getSize(new Vector3())
    const span = Math.max(s.x, s.y) * (kind === 'button' || kind === 'mouth' ? 1.5 : 1.12)
    cam.position.set(c.x, c.y, c.z + span / 2 / Math.tan((12 * Math.PI) / 180) + s.z / 2)
    cam.lookAt(c)
    gl.render(scene, cam)
    out[id] = gl.domElement.toDataURL()
  }
  mat.dispose()
  gl.dispose()
  gl.forceContextLoss()
  return (cache = out)
}
