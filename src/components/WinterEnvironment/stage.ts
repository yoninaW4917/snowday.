import { Plane, Raycaster, Vector2, Vector3, type Camera } from 'three'

/** Shared screen-to-world helpers for the activities. */
const ray = new Raycaster()
const ndc = new Vector2()

export function screenRay(clientX: number, clientY: number, camera: Camera) {
  ndc.set((clientX / innerWidth) * 2 - 1, 1 - (clientY / innerHeight) * 2)
  ray.setFromCamera(ndc, camera)
  return ray.ray
}

export function onPlane(clientX: number, clientY: number, camera: Camera, plane: Plane, out: Vector3) {
  return screenRay(clientX, clientY, camera).intersectPlane(plane, out)
}

/** True when the event started on the canvas rather than on interface. */
export const onStage = (e: Event) => e.target instanceof HTMLCanvasElement && !!e.target.closest('.stage')

/** SnowmanScene installs this so the interface can take a clean photograph. */
export const camera35mm: { snap: null | (() => HTMLCanvasElement) } = { snap: null }
