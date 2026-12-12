export const MIN_ZOOM = 0.1, MAX_ZOOM = 5;
/** The zoom level after a wheel movement of `delta` pixels; negative deltas zoom in. */
export function zoomLevel(current: number, delta: number) {
  const step = Math.max(-0.5, Math.min(0.5, -delta * 0.002));
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, current * Math.exp(step)));
}
