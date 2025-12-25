import { create } from 'zustand'
import { devtools } from 'zustand/middleware'
import type { ConnectionStatus, JitsiConference, JitsiConnection, JitsiTrack, Participant } from './types'
import {
  createConnection,
  createLocalTracks,
  initConference,
  initJitsiOnce,
  type ConnectionOptions,
} from './jitsiClient'

const DEFAULT_ALPHA_OPTIONS: ConnectionOptions = {
  // alpha.jitsi.net is a public testing deployment.
  // Lib-jitsi-meet uses XMPP over WebSocket/BOSH; public deployments typically expose /xmpp-websocket.
  serviceUrl: 'wss://alpha.jitsi.net/xmpp-websocket',
  hosts: {
    domain: 'alpha.jitsi.net',
    muc: 'conference.alpha.jitsi.net',
  },
  clientNode: 'http://jitsi.org/jitsimeet',
}

type JitsiMeetJSGlobal = {
  events: {
    connection: Record<string, string>
    conference: Record<string, string>
  }
}

function getJitsiMeetJSGlobal(): JitsiMeetJSGlobal {
  const j = (window as unknown as { JitsiMeetJS?: unknown }).JitsiMeetJS
  if (!j) throw new Error('JitsiMeetJS global not available')
  return j as JitsiMeetJSGlobal
}

type ConnectionLike = {
  addEventListener: (event: string, cb: (...args: unknown[]) => void) => void
  connect: () => void
  disconnect: () => void
  initJitsiConference: (roomName: string, confOptions: unknown) => unknown
}

type ConferenceLike = {
  on: (event: string, cb: (...args: unknown[]) => void) => void
  join: () => void
  leave?: () => void
  addTrack?: (track: unknown) => void
  getTracks?: () => unknown[]
}

type TrackLike = {
  getType?: () => 'audio' | 'video'
  isLocal?: () => boolean
  getParticipantId?: () => string
  isMuted?: () => boolean
  mute?: () => void
  unmute?: () => void
  dispose?: () => void
  getVideoType?: () => 'camera' | 'desktop'
}

type JitsiState = {
  inited: boolean
  connectionStatus: ConnectionStatus
  error?: string

  connection?: JitsiConnection
  conference?: JitsiConference

  localTracks: JitsiTrack[]
  screenShareTrack?: JitsiTrack
  remoteParticipants: Record<string, Participant>

  isAudioMuted: boolean
  isVideoMuted: boolean
  isScreenSharing: boolean

  actions: {
    init: () => void
    connect: (opts?: Partial<ConnectionOptions>) => void
    disconnect: () => void

    joinRoom: (roomName: string) => void
    leaveRoom: () => void

    ensureLocalTracks: () => Promise<void>
    toggleAudio: () => void
    toggleVideo: () => void
    toggleScreenShare: () => Promise<void>
  }
}

export const useJitsiStore = create<JitsiState>()(
  devtools((set, get) => ({
    inited: false,
    connectionStatus: 'idle',
    localTracks: [],
    screenShareTrack: undefined,
    remoteParticipants: {},
    isAudioMuted: false,
    isVideoMuted: false,
    isScreenSharing: false,

    actions: {
      init: () => {
        if (get().inited) return
        initJitsiOnce()
        set({ inited: true })
      },

      connect: (opts) => {
        const { actions } = get()
        actions.init()

        if (get().connectionStatus === 'connecting' || get().connectionStatus === 'connected') {
          return
        }

        set({ connectionStatus: 'connecting', error: undefined })

        const options: ConnectionOptions = {
          ...DEFAULT_ALPHA_OPTIONS,
          ...opts,
          hosts: {
            ...DEFAULT_ALPHA_OPTIONS.hosts,
            ...(opts?.hosts ?? {}),
          },
        }

  const connection = createConnection(null, options) as unknown as ConnectionLike

  const JitsiMeetJS = getJitsiMeetJSGlobal()
  const events = JitsiMeetJS.events.connection

        const onEstablished = () => {
          set({ connectionStatus: 'connected' })
        }

        const onFailed = (e: unknown) => {
          set({ connectionStatus: 'error', error: 'Connection failed' })
          console.error('Jitsi connection failed', e)
        }

        const onDisconnected = () => {
          set({ connectionStatus: 'disconnected', connection: undefined, conference: undefined })
        }

        connection.addEventListener(events.CONNECTION_ESTABLISHED, onEstablished)
        connection.addEventListener(events.CONNECTION_FAILED, onFailed)
        connection.addEventListener(events.CONNECTION_DISCONNECTED, onDisconnected)

        connection.connect()

        set({ connection: connection as unknown as JitsiConnection })
      },

      disconnect: () => {
        const connection = get().connection as unknown as ConnectionLike | undefined
        connection?.disconnect()
        set({
          connectionStatus: 'disconnected',
          connection: undefined,
          conference: undefined,
          remoteParticipants: {},
        })
      },

      joinRoom: (roomName) => {
        const connection = get().connection as unknown as ConnectionLike | undefined
        if (!connection) {
          set({ error: 'Not connected' })
          return
        }

        const existing = get().conference as unknown as ConferenceLike | undefined
        if (existing) {
          return
        }

        const conference = initConference(connection, roomName, {
          openBridgeChannel: true,
        }) as unknown as ConferenceLike

        const JitsiMeetJS = getJitsiMeetJSGlobal()
        const confEv = JitsiMeetJS.events.conference

        const onConferenceJoined = () => {
          console.log('Conference joined')
        }

        const onUserJoined = (...args: unknown[]) => {
          const id = String(args[0])
          const user = args[1]
          set((s) => ({
            remoteParticipants: {
              ...s.remoteParticipants,
              [id]: {
                id,
                displayName: (user as { getDisplayName?: () => string | undefined })?.getDisplayName?.(),
                tracks: {},
              },
            },
          }))
        }

        const onUserLeft = (...args: unknown[]) => {
          const id = String(args[0])
          set((s) => {
            const next = { ...s.remoteParticipants }
            delete next[id]
            return { remoteParticipants: next }
          })
        }

        const upsertRemoteTrack = (track: unknown) => {
          const t = track as TrackLike
          if (t.isLocal?.()) return

          const participantId = t.getParticipantId?.()
          if (!participantId) return

          const trackType = t.getType?.() ?? 'video'
          const videoType = t.getVideoType?.() // 'camera' | 'desktop' | undefined
          
          // Determine the track key
          let kind: 'audio' | 'video' | 'screenShare' = trackType
          if (trackType === 'video' && videoType === 'desktop') {
            kind = 'screenShare'
          }
          
          set((s) => {
            const prev = s.remoteParticipants[participantId] ?? { id: participantId, tracks: {} }
            return {
              remoteParticipants: {
                ...s.remoteParticipants,
                [participantId]: {
                  ...prev,
                  tracks: {
                    ...prev.tracks,
                    [kind]: track as unknown as JitsiTrack,
                  },
                },
              },
            }
          })
        }

        const removeRemoteTrack = (track: unknown) => {
          const t = track as TrackLike
          if (t.isLocal?.()) return
          const participantId = t.getParticipantId?.()
          if (!participantId) return
          
          const trackType = t.getType?.() ?? 'video'
          const videoType = t.getVideoType?.()
          
          let kind: 'audio' | 'video' | 'screenShare' = trackType
          if (trackType === 'video' && videoType === 'desktop') {
            kind = 'screenShare'
          }

          set((s) => {
            const prev = s.remoteParticipants[participantId]
            if (!prev) return s

            const nextTracks = { ...prev.tracks }
            delete nextTracks[kind]

            return {
              remoteParticipants: {
                ...s.remoteParticipants,
                [participantId]: {
                  ...prev,
                  tracks: nextTracks,
                },
              },
            }
          })
        }

        conference.on(confEv.CONFERENCE_JOINED, onConferenceJoined)
        conference.on(confEv.USER_JOINED, onUserJoined)
        conference.on(confEv.USER_LEFT, onUserLeft)
        conference.on(confEv.TRACK_ADDED, upsertRemoteTrack)
        conference.on(confEv.TRACK_REMOVED, removeRemoteTrack)

        // Add already-existing tracks (can happen if listeners register after join).
  const existingTracks = conference.getTracks?.() ?? []
  existingTracks.forEach((t) => upsertRemoteTrack(t))

        conference.join()

  set({ conference: conference as unknown as JitsiConference })

        // Ensure local tracks are created and added once joined.
        void get().actions.ensureLocalTracks().then(() => {
          const { localTracks } = get()
          localTracks.forEach((t) => conference.addTrack?.(t as unknown))
        })
      },

      leaveRoom: () => {
        const conf = get().conference as unknown as ConferenceLike | undefined
        const tracks = get().localTracks as unknown as TrackLike[]

        tracks.forEach((t) => {
          try {
            t.dispose?.()
          } catch {
            // ignore
          }
        })

        if (conf) {
          conf.leave?.()
        }

        set({ conference: undefined, localTracks: [], remoteParticipants: {} })
      },

      ensureLocalTracks: async () => {
        if (get().localTracks.length) return
        const tracks = (await createLocalTracks({ devices: ['audio', 'video'] })) as unknown as JitsiTrack[]
        set({ localTracks: tracks })
      },

      toggleAudio: () => {
        const tracks = get().localTracks as unknown as TrackLike[]
        for (const t of tracks) {
          if (t.getType?.() === 'audio') {
            const wasMuted = t.isMuted?.() ?? false
            if (wasMuted) {
              t.unmute?.()
            } else {
              t.mute?.()
            }
            set({ isAudioMuted: !wasMuted })
          }
        }
      },

      toggleVideo: () => {
        const tracks = get().localTracks as unknown as TrackLike[]
        for (const t of tracks) {
          if (t.getType?.() === 'video') {
            const wasMuted = t.isMuted?.() ?? false
            if (wasMuted) {
              t.unmute?.()
            } else {
              t.mute?.()
            }
            set({ isVideoMuted: !wasMuted })
          }
        }
      },

      toggleScreenShare: async () => {
        const conference = get().conference as unknown as ConferenceLike | undefined
        if (!conference) return

        const existingScreenShare = get().screenShareTrack as TrackLike | undefined

        if (existingScreenShare) {
          // Stop screen sharing
          try {
            // Remove from conference
            const confWithRemove = conference as unknown as { removeTrack?: (t: unknown) => void }
            confWithRemove.removeTrack?.(existingScreenShare)
            existingScreenShare.dispose?.()
          } catch {
            // ignore
          }
          set({ screenShareTrack: undefined, isScreenSharing: false })
        } else {
          // Start screen sharing
          try {
            const tracks = (await createLocalTracks({ devices: ['desktop'] })) as unknown as JitsiTrack[]
            const screenTrack = tracks[0] as TrackLike
            
            if (screenTrack) {
              conference.addTrack?.(screenTrack as unknown)
              
              // Listen for screen share stop from browser
              const trackWithEvents = screenTrack as unknown as { 
                addEventListener?: (ev: string, cb: () => void) => void 
              }
              trackWithEvents.addEventListener?.('local_track_stopped', () => {
                set({ screenShareTrack: undefined, isScreenSharing: false })
              })
              
              set({ screenShareTrack: screenTrack as unknown as JitsiTrack, isScreenSharing: true })
            }
          } catch (e) {
            console.error('Failed to start screen share', e)
            set({ error: 'Failed to start screen sharing' })
          }
        }
      },
    },
  }))
)
