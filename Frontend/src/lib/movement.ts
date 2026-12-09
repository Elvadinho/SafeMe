import type { TrackerPoint } from './types'

// Turns raw GPS numbers into words a parent understands. No km/h or degrees on screen.

export type Movement = 'stopped' | 'walking' | 'vehicle'

/** < 1 km/h: not moving; < 8 km/h: walking pace; above: bike, moto, car or bus. */
export function movementOf(point: TrackerPoint | undefined): Movement | null {
  if (point?.speed_kmh == null) return null
  if (point.speed_kmh < 1) return 'stopped'
  if (point.speed_kmh < 8) return 'walking'
  return 'vehicle'
}

const DIRECTIONS = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'] as const
export type Direction = (typeof DIRECTIONS)[number]

/** 0-359 degrees → one of 8 directions (only meaningful when moving). */
export function directionOf(point: TrackerPoint | undefined): Direction | null {
  if (point?.heading == null || movementOf(point) === 'stopped') return null
  return DIRECTIONS[Math.round(point.heading / 45) % 8]
}
