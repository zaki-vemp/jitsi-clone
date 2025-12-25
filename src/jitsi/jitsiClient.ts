// Wraps the lib-jitsi-meet global for safer, typed-ish access.
// lib-jitsi-meet (npm) ships a UMD bundle that exposes a global `JitsiMeetJS`.
// We keep it behind small functions to ensure init() runs once.

import type { JitsiConference, JitsiConnection, JitsiTrack } from './types'

declare global {
  interface Window {
    JitsiMeetJS?: unknown
  }
}

let didInit = false

export function getJitsiMeetJS(): {
  init: (options?: unknown) => void
  createLocalTracks: (params: unknown) => Promise<unknown[]>
  JitsiConnection: new (a: unknown, token: unknown, options: unknown) => unknown
} {
  const j = window.JitsiMeetJS
  if (!j) {
    throw new Error(
      'JitsiMeetJS global not found. Ensure lib-jitsi-meet is loaded and Vite can bundle it.'
    )
  }
  return j as unknown as {
    init: (options?: unknown) => void
    createLocalTracks: (params: unknown) => Promise<unknown[]>
    JitsiConnection: new (a: unknown, token: unknown, options: unknown) => unknown
  }
}

export function initJitsiOnce(): void {
  if (didInit) return
  const JitsiMeetJS = getJitsiMeetJS()

  JitsiMeetJS.init({
    disableAudioLevels: true,
  })

  didInit = true
}

export type ConnectionOptions = {
  serviceUrl: string
  hosts: {
    domain: string
    muc: string
  }
  clientNode?: string
}

export function createConnection(
  token: string | null,
  options: ConnectionOptions
): JitsiConnection {
  const JitsiMeetJS = getJitsiMeetJS()
  return new JitsiMeetJS.JitsiConnection(null, token, options)
}

export function createLocalTracks(params: {
  devices: Array<'audio' | 'video' | 'desktop'>
}): Promise<JitsiTrack[]> {
  const JitsiMeetJS = getJitsiMeetJS()
  return JitsiMeetJS.createLocalTracks(params)
}

export function initConference(
  connection: unknown,
  roomName: string,
  confOptions: Record<string, unknown> = {}
): JitsiConference {
  return (connection as { initJitsiConference: (r: string, o: unknown) => unknown }).initJitsiConference(
    roomName,
    confOptions
  )
}
