/**
 * store.ts  –  Central Zustand store for the conference app.
 *
 * Covers every conference feature:
 *   connection, conference lifecycle, audio/video tracks, screen share,
 *   chat, lobby, dominant speaker, raise hand, reactions, audio levels,
 *   connection quality, moderator actions, room lock, E2EE, recording,
 *   device management (mid-call switching), notifications, and more.
 *
 * All event names are read from the runtime constants (events.*)  –
 * never hard-coded strings.
 */

import { create } from 'zustand'
import { devtools } from 'zustand/middleware'
import type {
  Participant,
  AppNotification,
  ConferenceLike,
  TrackLike,
} from './types'
import type { JitsiState } from './store.types'
import { defaultPreJoinConfig } from './store.types'
export type { PreJoinConfig } from './store.types'
import { createJitsiActions } from './store.actions'
export {
  selectLocalAudioTrack,
  selectLocalVideoTrack,
  selectMicDevices,
  selectCameraDevices,
  selectSpeakerDevices,
  selectParticipantList,
} from './store.selectors'

// ─── Unique ID helper ────────────────────────────────────────────────────────

let _notifId = 0
function nextNotifId() {
  return `notif-${++_notifId}`
}

let _reactionId = 0
function nextReactionId() {
  return `reaction-${++_reactionId}`
}

/** The room name is stashed here so retryWithPassword can reuse it. */
let _lastRoomName = ''

/** Interval handle for periodic remote-participant sync. */
let _syncInterval: ReturnType<typeof setInterval> | null = null

// ─── Store ───────────────────────────────────────────────────────────────────

export const useJitsiStore = create<JitsiState>()(
  devtools(
    (set, get) => {
      // ── Internal helpers ───────────────────────────────────────────────────

      /** Push a notification and auto-dismiss after `duration` ms (default 5 s). */
      function pushNotification(
        n: Omit<AppNotification, 'id' | 'timestamp'>,
        duration = 5000
      ) {
        const note: AppNotification = {
          ...n,
          id: nextNotifId(),
          timestamp: Date.now(),
        }
        set((s) => ({ notifications: [...s.notifications, note] }))
        if (duration > 0) {
          setTimeout(() => {
            set((s) => ({
              notifications: s.notifications.filter((x) => x.id !== note.id),
            }))
          }, duration)
        }
      }

      /** Update a single remote participant field without clobbering others. */
      function updateParticipant(
        id: string,
        patch: Partial<Participant>
      ) {
        set((s) => {
          const prev = s.remoteParticipants[id]
          if (!prev) return s
          return {
            remoteParticipants: {
              ...s.remoteParticipants,
              [id]: { ...prev, ...patch },
            },
          }
        })
      }

      /**
       * Actively read conference.getParticipants() and upsert each one
       * (plus their tracks) into the store.  This is a fallback for
       * MeetHour's library which may not emit USER_JOINED / TRACK_ADDED.
       */
      function syncRemoteParticipants(conference: ConferenceLike) {
        try {
          const joined = conference.isJoined?.()
          const participants = conference.getParticipants?.()
          console.log('[store] syncRemoteParticipants: isJoined =', joined, ', participants =', participants?.length ?? 0)
          if (!participants?.length) return

          for (const p of participants) {
            const id = p.getId?.()
            if (!id) continue

            // Build a tracks map from the participant's current tracks
            const pTracks = p.getTracks?.() ?? []
            const tracksMap: Record<string, TrackLike> = {}
            for (const t of pTracks) {
              const trackType = t.getType?.() ?? 'video'
              const videoType = t.getVideoType?.()
              const kind: 'audio' | 'video' | 'screenShare' =
                trackType === 'video' && videoType === 'desktop'
                  ? 'screenShare'
                  : trackType
              tracksMap[kind] = t
            }

            set((s) => {
              const prev = s.remoteParticipants[id]
              if (prev) {
                // Participant exists – merge in any new tracks we don't have yet
                const mergedTracks = { ...prev.tracks }
                let changed = false
                for (const [k, track] of Object.entries(tracksMap)) {
                  const key = k as 'audio' | 'video' | 'screenShare'
                  if (!mergedTracks[key]) {
                    mergedTracks[key] = track
                    changed = true
                  }
                }
                // Also update display name if it was "Guest" and we now have a real one
                const newName = p.getDisplayName?.()
                const nameChanged = newName && prev.displayName === 'Guest' && newName !== 'Guest'
                if (!changed && !nameChanged) return s
                return {
                  remoteParticipants: {
                    ...s.remoteParticipants,
                    [id]: {
                      ...prev,
                      tracks: mergedTracks,
                      ...(nameChanged ? { displayName: newName } : {}),
                    },
                  },
                }
              }

              // New participant
              console.log('[store] syncRemoteParticipants: discovered participant', id, p.getDisplayName?.())
              return {
                remoteParticipants: {
                  ...s.remoteParticipants,
                  [id]: {
                    id,
                    displayName: p.getDisplayName?.() ?? 'Guest',
                    role: p.getRole?.() ?? 'none',
                    tracks: tracksMap,
                    isAudioMuted: p.isAudioMuted?.() ?? false,
                    isVideoMuted: p.isVideoMuted?.() ?? false,
                    audioLevel: 0,
                    connectionQuality: null,
                    dominantSpeaker: false,
                    raisedHand: false,
                    isModerator: p.getRole?.() === 'moderator',
                    isHidden: p.isHidden?.() ?? false,
                    isSilent: p.isSilent?.() ?? false,
                  } satisfies Participant,
                },
              }
            })
          }
        } catch (err) {
          console.warn('[store] syncRemoteParticipants error:', err)
        }
      }

      /**
       * Start a periodic interval that syncs remote participants from the
       * conference object.  Needed because MeetHour's lib may not reliably
       * emit USER_JOINED / TRACK_ADDED events.
       */
      function startParticipantSync(conference: ConferenceLike) {
        stopParticipantSync()
        // First sync immediately
        syncRemoteParticipants(conference)
        // Then every 3 seconds
        _syncInterval = setInterval(() => syncRemoteParticipants(conference), 3000)
      }

      function stopParticipantSync() {
        if (_syncInterval) {
          clearInterval(_syncInterval)
          _syncInterval = null
        }
      }

      // ── Store definition ─────────────────────────────────────────────────

      return {
        // lifecycle
        inited: false,
        connectionStatus: 'idle',
        error: undefined,

        _connection: undefined,
        _conference: undefined,

        preJoinConfig: defaultPreJoinConfig,

        localParticipantId: undefined,
        localRole: 'none',
        isModerator: false,

        localTracks: [],
        screenShareTrack: undefined,
        isAudioMuted: false,
        isVideoMuted: false,
        isScreenSharing: false,

        remoteParticipants: {},
        dominantSpeakerId: null,
        pinnedParticipantId: null,

        messages: [],
        unreadCount: 0,
        isChatOpen: false,

        isParticipantListOpen: false,
        isSettingsOpen: false,

        lobbyUsers: [],
        isMembersOnly: false,

        conferenceSubject: '',
        isLocked: false,
        isP2PActive: false,
        isConnectionInterrupted: false,

        availableDevices: [],
        selfViewEnabled: true,

        authFailure: false,
        authFailureMessage: undefined,

        isE2EEEnabled: false,

        talkingWhileMuted: false,
        noisyMic: false,
        notifications: [],

        recordingStatus: 'off',
        recordingSessionId: null,

        floatingReactions: [],
        actions: createJitsiActions({
          set,
          get,
          pushNotification,
          updateParticipant,
          syncRemoteParticipants: (conference) => {
            if (conference) {
              syncRemoteParticipants(conference)
            }
          },
          startParticipantSync: (conference) => {
            if (conference) {
              startParticipantSync(conference)
            }
          },
          stopParticipantSync,
          nextReactionId,
          getLastRoomName: () => _lastRoomName,
          setLastRoomName: (roomName) => {
            _lastRoomName = roomName
          },
        }),
      }
    },
    { name: 'JitsiStore' }
  )
)

// ─── Expose store globally for console debugging ────────────────────────────
// Access in browser console: __store.getState(), __store.getState().actions.leaveRoom(), etc.
if (typeof window !== 'undefined') {
  ;(window as unknown as Record<string, unknown>).__store = useJitsiStore
}
