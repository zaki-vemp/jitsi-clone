import type { TrackLike } from '../types'
import { getMeetHourJS } from './globals'

export interface CreateTracksOptions {
  devices: Array<'audio' | 'video' | 'desktop'>
  micDeviceId?: string
  cameraDeviceId?: string
  resolution?: number
  desktopSharingFrameRate?: { min: number; max: number }
}

/**
 * Creates local media tracks. Returns only the tracks the library produces.
 */
export function createLocalTracks(
  options: CreateTracksOptions
): Promise<TrackLike[]> {
  const JMJ = getMeetHourJS()
  const params: Record<string, unknown> = {
    devices: options.devices,
  }
  if (options.micDeviceId) params.micDeviceId = options.micDeviceId
  if (options.cameraDeviceId) params.cameraDeviceId = options.cameraDeviceId
  if (options.resolution) params.resolution = options.resolution
  if (options.desktopSharingFrameRate) {
    params.desktopSharingFrameRate = options.desktopSharingFrameRate
  }

  return JMJ.createLocalTracks(params) as Promise<TrackLike[]>
}

/**
 * Convenience: create a single screen-share (desktop + audio) track pair.
 * Returns [] on user cancel (NotAllowedError is silently swallowed).
 */
export async function createDesktopTracks(): Promise<TrackLike[]> {
  try {
    return await createLocalTracks({ devices: ['desktop'] })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    if (msg.toLowerCase().includes('not allowed') || msg.toLowerCase().includes('permission')) {
      return []
    }
    throw err
  }
}
