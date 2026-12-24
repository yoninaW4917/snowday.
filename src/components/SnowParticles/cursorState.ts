export type CursorMode = 'idle' | 'hover' | 'grab' | 'grabbing' | 'aim' | 'brush'

/** Mode set by the 3D scene. DOM controls are detected separately in Cursor. */
export function setCursor(mode: CursorMode) {
  document.documentElement.dataset.cursor = mode
}
export const hoverCursor = (on: boolean) => setCursor(on ? 'hover' : 'idle')
