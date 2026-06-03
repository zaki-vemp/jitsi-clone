/* ─── Server / Connection ──────────────────────────────────────────────── */

export interface ServerConfig {
  domain: string
  mucHost: string
  serviceUrl: string
  boshUrl?: string
  clientNode?: string
}

export interface JoinConfig {
  roomName: string
  displayName: string
  password: string
  token: string
  serverConfig: ServerConfig
  startAudioMuted: boolean
  startVideoMuted: boolean
}

/* ─── Connection status ────────────────────────────────────────────────── */

export type ConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'joining'
  | 'joined'
  | 'disconnected'
  | 'interrupted'
  | 'reconnecting'
  | 'error'

/* ─── Media devices ────────────────────────────────────────────────────── */

export interface MediaDevice {
  deviceId: string
  label: string
  kind: 'audioinput' | 'videoinput' | 'audiooutput'
}

/* ─── Participants ─────────────────────────────────────────────────────── */

export interface Participant {
  id: string
  displayName: string
  role: string
  tracks: {
    audio?: unknown
    video?: unknown
    screenShare?: unknown
  }
  isAudioMuted: boolean
  isVideoMuted: boolean
  audioLevel: number
  connectionQuality: number | null
  dominantSpeaker: boolean
  raisedHand: boolean
  isModerator: boolean
  isHidden: boolean
  isSilent: boolean
}

/* ─── Chat ─────────────────────────────────────────────────────────────── */

export interface ChatMessage {
  id: string
  fromId: string
  displayName: string
  text: string
  timestamp: number
  isPrivate: boolean
  isLocal: boolean
}

/* ─── Lobby ─────────────────────────────────────────────────────────────── */

export interface LobbyUser {
  id: string
  displayName: string
  email?: string
}

/* ─── Notifications ─────────────────────────────────────────────────────── */

export type NotificationLevel = 'info' | 'warning' | 'error' | 'success'

export interface AppNotification {
  id: string
  message: string
  level: NotificationLevel
  autoClose?: number
}

/* ─── Recording ─────────────────────────────────────────────────────────── */

export type RecordingStatus = 'off' | 'pending' | 'on' | 'failed'

/* ─── Reactions ─────────────────────────────────────────────────────────── */

export interface FloatingReaction {
  id: string
  emoji: string
  fromId: string
  displayName: string
  timestamp: number
}

/* ─── Duck-type interfaces for lib-meet-hour / lib-jitsi-meet runtime objects ── */

export interface TrackLike {
  attach: (el: HTMLElement) => void
  detach: (el: HTMLElement) => void
  getType: () => 'audio' | 'video'
  getVideoType: () => 'camera' | 'desktop' | undefined
  isLocal: () => boolean
  isMuted: () => boolean
  mute: () => Promise<void>
  unmute: () => Promise<void>
  dispose: () => Promise<void>
  getParticipantId: () => string
  addEventListener: (event: string, cb: (...a: unknown[]) => void) => void
  removeEventListener: (event: string, cb: (...a: unknown[]) => void) => void
}

export interface ParticipantLike {
  getId: () => string
  getDisplayName: () => string
  getRole: () => string
  isAudioMuted: () => boolean
  isVideoMuted: () => boolean
  isHidden: () => boolean
  isSilent: () => boolean
  isModerator: () => boolean
  getTracks: () => TrackLike[]
}

export interface ConferenceLike {
  on: (event: string, cb: (...a: unknown[]) => void) => void
  off: (event: string, cb: (...a: unknown[]) => void) => void
  join: (password?: string) => void
  leave: (reason?: string) => Promise<void>
  dispose: () => Promise<void>
  addTrack: (track: unknown) => Promise<void>
  removeTrack: (track: unknown) => Promise<void>
  replaceTrack: (oldTrack: unknown, newTrack: unknown) => Promise<void>
  getLocalTracks: () => TrackLike[]
  getParticipants: () => ParticipantLike[]
  getParticipantById: (id: string) => ParticipantLike | undefined
  myUserId: () => string
  getName: () => string
  getRole: () => string
  isModerator: () => boolean
  isJoined: () => boolean
  setDisplayName: (name: string) => void
  setSubject: (subject: string) => void
  sendTextMessage: (text: string) => void
  sendPrivateTextMessage: (id: string, text: string) => void
  sendReaction: (emoji: string, msgId: string, receiverId: string) => void
  sendCommand: (name: string, values: Record<string, unknown>) => void
  addCommandListener: (name: string, cb: (...a: unknown[]) => void) => void
  removeCommandListener: (name: string, cb: (...a: unknown[]) => void) => void
  lock: (password: string) => Promise<void>
  unlock: () => Promise<void>
  kickParticipant: (id: string, reason: string) => void
  muteParticipant: (id: string, mediaType?: string) => void
  grantOwner: (id: string) => void
  revokeOwner: (id: string) => void
  enableLobby: () => Promise<void>
  disableLobby: () => void
  lobbyApproveAccess: (id: string | string[]) => void
  lobbyDenyAccess: (id: string) => void
  setLocalParticipantProperty: (name: string, value: string) => void
  getLocalParticipantProperty: (name: string) => string
  toggleE2EE: (enabled: boolean) => void
  isE2EEEnabled: () => boolean
  isE2EESupported: () => boolean
  setLastN: (n: number) => void
  setReceiverVideoConstraint: (maxHeight: number) => void
  setSenderVideoConstraint: (maxHeight: number) => Promise<void>
  startRecording: (options: Record<string, unknown>) => Promise<{ sessionID: string }>
  stopRecording: (sessionId: string) => Promise<void>
  getMeetingUniqueId: () => string
  isLobbySupported: () => boolean
  isMembersOnly: () => boolean
  isP2PActive: () => boolean
}

export interface ConnectionLike {
  addEventListener: (event: string, cb: (...a: unknown[]) => void) => void
  removeEventListener: (event: string, cb: (...a: unknown[]) => void) => void
  connect: (options?: Record<string, unknown>) => void
  disconnect: (...args: unknown[]) => boolean | Promise<void>
  /** lib-jitsi-meet constructor name */
  initJitsiConference?: (roomName: string, options: Record<string, unknown>) => ConferenceLike
  /** lib-meet-hour constructor name */
  initMHConference?: (roomName: string, options: Record<string, unknown>) => ConferenceLike
  getJid: () => string
}

/**
 * Shape of the global `MeetHourExternalAPI` / `JitsiMeetJS` singleton.
 * Both libraries expose the same functional API with different property names.
 */
export interface MeetHourJSLike {
  init: (options?: Record<string, unknown>) => void
  /** lib-jitsi-meet constructor */
  JitsiConnection?: new (appId: string | null, token: string | null, options: Record<string, unknown>) => ConnectionLike
  /** lib-meet-hour constructor */
  MHConnection?: new (appId: string | null, token: string | null, options: Record<string, unknown>) => ConnectionLike
  createLocalTracks: (options?: Record<string, unknown>) => Promise<TrackLike[]>
  isDesktopSharingEnabled: () => boolean
  isWebRtcSupported: () => boolean
  mediaDevices: {
    enumerateDevices: (cb: (devices: MediaDeviceInfo[]) => void) => void
    setAudioOutputDevice: (deviceId: string) => Promise<void>
    getAudioOutputDevice: () => string
    isDeviceChangeAvailable: (type?: string) => boolean
    isDevicePermissionGranted: (type?: string) => Promise<boolean>
    addEventListener: (event: string, cb: (...a: unknown[]) => void) => void
    removeEventListener: (event: string, cb: (...a: unknown[]) => void) => void
  }
  events: {
    conference: Record<string, string>
    connection: Record<string, string>
    mediaDevices: Record<string, string>
    track: Record<string, string>
  }
  errors: {
    conference: Record<string, string>
    connection: Record<string, string>
    track: Record<string, string>
  }
  constants?: {
    recording?: { mode?: Record<string, string> }
    [key: string]: unknown
  }
  logLevels: Record<string, string>
  setLogLevel: (level: unknown) => void
}
