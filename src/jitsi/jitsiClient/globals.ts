import type { MeetHourJSLike } from '../types'

// ─── Global augmentation ────────────────────────────────────────────────────

declare global {
  interface Window {
    /** lib-meet-hour global */
    MeetHourJS?: unknown
    /** lib-jitsi-meet global (fallback) */
    JitsiMeetJS?: unknown
  }
}

let didInit = false

/**
 * Returns the typed MeetHourJS / JitsiMeetJS global.
 * Throws if neither CDN script has loaded.
 */
export function getMeetHourJS(): MeetHourJSLike {
  const mh = window.MeetHourJS
  if (mh) return mh as MeetHourJSLike

  const jitsi = window.JitsiMeetJS
  if (jitsi) return jitsi as MeetHourJSLike

  throw new Error(
    'Neither MeetHourJS nor JitsiMeetJS global found. ' +
      'Ensure the lib-meet-hour or lib-jitsi-meet <script> tag has loaded.'
  )
}

/** @deprecated alias — use getMeetHourJS() */
export const getJitsiMeetJS = getMeetHourJS

/**
 * Calls init() once per page load.
 */
export function initJitsiOnce(
  overrides: Record<string, unknown> = {}
): void {
  if (didInit) return
  const JMJ = getMeetHourJS()

  JMJ.init({
    enableAnalyticsLogging: false,
    disableThirdPartyRequests: true,
    ...overrides,
  })

  didInit = true
}
