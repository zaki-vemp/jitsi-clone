import type {
  AppNotification,
  ChatMessage,
  ConferenceLike,
  FloatingReaction,
  Participant,
  RecordingStatus,
  TrackLike,
} from './types'
import type { JitsiState } from './store.types'
import { conferenceErrors, conferenceEvents, trackEvents } from './jitsiClient'

type SetState = (
  partial:
    | Partial<JitsiState>
    | JitsiState
    | ((state: JitsiState) => Partial<JitsiState> | JitsiState)
) => void

type GetState = () => JitsiState

type UpdateParticipant = (id: string, patch: Partial<Participant>) => void

type PushNotification = (
  n: Omit<AppNotification, 'id' | 'timestamp'>,
  duration?: number
) => void

export type AttachConferenceListenersDeps = {
  set: SetState
  get: GetState
  pushNotification: PushNotification
  updateParticipant: UpdateParticipant
  startParticipantSync: (conference: ConferenceLike) => void
  syncRemoteParticipants: (conference: ConferenceLike) => void
  nextReactionId: () => string
}

/** Wire up all conference event listeners. */
export function attachConferenceListeners(
  deps: AttachConferenceListenersDeps,
  conference: ConferenceLike,
  roomName: string
) {
  const {
    set,
    get,
    pushNotification,
    updateParticipant,
    startParticipantSync,
    syncRemoteParticipants,
    nextReactionId,
  } = deps

  const ev = conferenceEvents()
  const trEv = trackEvents()

  console.log('[store] conference events:', ev)
  console.log('[store] CONFERENCE_JOINED event string is:', ev.CONFERENCE_JOINED)
  console.log('[store] attaching conference listeners for room:', roomName)

  const addListener = (
    eventName: string,
    handler: (...args: any[]) => void
  ) => {
    if (typeof conference.on === 'function') {
      conference.on(eventName, handler)
    } else if (typeof conference.addEventListener === 'function') {
      conference.addEventListener(eventName, handler)
    } else {
      console.warn(`[store] No event listener method found for ${eventName}`)
    }
  }

  if (typeof conference.on === 'function' || typeof conference.addEventListener === 'function') {
    const allEvs = Object.values(ev) as string[]
    for (const evName of allEvs) {
      if (typeof evName === 'string') {
        addListener(evName, (...args: unknown[]) => {
          console.log(`[conf event] ${evName}`, ...args)
        })
      }
    }
  }

  addListener(ev.CONFERENCE_JOINED as string, () => {
    console.log('[store] CONFERENCE_JOINED fired')
    const localId = conference.myUserId?.()
    const localRole = conference.getRole?.() ?? 'none'
    set({
      connectionStatus: 'joined',
      localParticipantId: localId,
      localRole,
      isModerator: localRole === 'moderator',
      conferenceSubject: roomName,
      authFailure: false,
      authFailureMessage: undefined,
      error: undefined,
    })

    void (async () => {
      try {
        const { preJoinConfig: pjc } = get()
        await get().actions.ensureLocalTracks({
          startAudioMuted: pjc.startAudioMuted,
          startVideoMuted: pjc.startVideoMuted,
        })
        const { localTracks: lt } = get()
        for (const track of lt) {
          try {
            await conference.addTrack?.(track)
          } catch (err) {
            console.warn('[store] CONFERENCE_JOINED: could not add track', err)
          }
        }
      } catch (err) {
        console.error('[store] CONFERENCE_JOINED: track setup error', err)
      }

      startParticipantSync(conference)
      console.log('[store] CONFERENCE_JOINED: tracks added, sync started')
    })()
  })

  addListener(ev.CONFERENCE_LEFT as string, () => {
    console.log('[store] CONFERENCE_LEFT fired')
    set({ connectionStatus: 'disconnected' })
  })

  addListener(ev.CONFERENCE_FAILED as string, (error: unknown, ...rest: unknown[]) => {
    console.error('[store] CONFERENCE_FAILED:', error, rest)
    const code = String(error)
    const confErr = conferenceErrors()

    if (
      code === confErr.PASSWORD_REQUIRED ||
      code === confErr.AUTHENTICATION_REQUIRED ||
      code === confErr.CONFERENCE_ACCESS_DENIED ||
      code === confErr.NOT_ALLOWED_ERROR
    ) {
      const err = error as { recoverable?: boolean }
      if (typeof err.recoverable === 'undefined') {
        err.recoverable = true
      }
      const msg = 'This meeting requires a password (or authentication) to join.'
      console.log(`[store] ${code} – prompting for password`)
      set({
        connectionStatus: 'error',
        error: msg,
        authFailure: true,
        authFailureMessage: msg,
      })
    } else if (code === confErr.MEMBERS_ONLY_ERROR) {
      set({ connectionStatus: 'error', error: 'Waiting in lobby' })
    } else {
      set({ connectionStatus: 'error', error: `Conference error: ${code}` })
    }
  })

  addListener(ev.CONFERENCE_ERROR as string, (error: unknown) => {
    console.error('Conference error', error)
    set({ connectionStatus: 'error', error: String(error) })
  })

  addListener(ev.SUBJECT_CHANGED as string, (subject: unknown) => {
    set({ conferenceSubject: String(subject ?? '') })
  })

  addListener(ev.P2P_STATUS as string, (_conference: unknown, isP2P: unknown) => {
    set({ isP2PActive: Boolean(isP2P) })
  })

  addListener(ev.CONNECTION_INTERRUPTED as string, () => {
    set({ isConnectionInterrupted: true, connectionStatus: 'reconnecting' })
    pushNotification({ kind: 'warning', message: 'Connection lost. Reconnecting…' })
  })

  addListener(ev.CONNECTION_RESTORED as string, () => {
    set({ isConnectionInterrupted: false, connectionStatus: 'joined' })
    pushNotification({ kind: 'info', message: 'Connection restored.' })
  })

  addListener(ev.USER_JOINED as string, (id: unknown, user: unknown) => {
    const uid = String(id)
    const u = user as {
      getDisplayName?: () => string | undefined
      getRole?: () => string
      isHidden?: () => boolean
    }
    set((s) => ({
      remoteParticipants: {
        ...s.remoteParticipants,
        [uid]: {
          id: uid,
          displayName: u.getDisplayName?.() ?? 'Guest',
          role: u.getRole?.() ?? 'none',
          tracks: {},
          isAudioMuted: false,
          isVideoMuted: false,
          audioLevel: 0,
          connectionQuality: null,
          dominantSpeaker: false,
          raisedHand: false,
          isModerator: u.getRole?.() === 'moderator',
          isHidden: u.isHidden?.() ?? false,
          isSilent: false,
        } satisfies Participant,
      },
    }))
    if (!u.isHidden?.()) {
      pushNotification({
        kind: 'info',
        message: `${u.getDisplayName?.() ?? 'Guest'} joined`,
      })
    }
  })

  addListener(ev.USER_LEFT as string, (id: unknown, user: unknown) => {
    const uid = String(id)
    const name = (user as { getDisplayName?: () => string | undefined })?.getDisplayName?.() ?? uid
    set((s) => {
      const next = { ...s.remoteParticipants }
      delete next[uid]
      const newDominant = s.dominantSpeakerId === uid ? null : s.dominantSpeakerId
      const newPinned = s.pinnedParticipantId === uid ? null : s.pinnedParticipantId
      return { remoteParticipants: next, dominantSpeakerId: newDominant, pinnedParticipantId: newPinned }
    })
    pushNotification({ kind: 'info', message: `${name} left` })
  })

  addListener(ev.DISPLAY_NAME_CHANGED as string, (id: unknown, displayName: unknown) => {
    updateParticipant(String(id), { displayName: String(displayName ?? '') })
  })

  addListener(ev.PARTICIPANT_ROLE_CHANGED as string, (id: unknown, role: unknown) => {
    const uid = String(id)
    const r = String(role ?? 'none')
    const { localParticipantId } = get()
    if (uid === localParticipantId) {
      set({ localRole: r, isModerator: r === 'moderator' })
    } else {
      updateParticipant(uid, { role: r, isModerator: r === 'moderator' })
    }
  })

  addListener(ev.PARTICIPANT_PROPERTY_CHANGED as string, (user: unknown, key: unknown, _old: unknown, val: unknown) => {
    const u = user as { getId?: () => string }
    const uid = u.getId?.() ?? ''
    const k = String(key)
    if (k === 'raisedHand') {
      updateParticipant(uid, { raisedHand: val === 'true' || val === true })
    }
  })

  addListener(ev.DOMINANT_SPEAKER_CHANGED as string, (id: unknown) => {
    const uid = String(id)
    set((s) => {
      const updated: Record<string, Participant> = {}
      for (const [pid, p] of Object.entries(s.remoteParticipants)) {
        updated[pid] = { ...p, dominantSpeaker: false }
      }
      if (updated[uid]) {
        updated[uid] = { ...updated[uid], dominantSpeaker: true }
      }
      return { remoteParticipants: updated, dominantSpeakerId: uid }
    })
  })

  const upsertRemoteTrack = (track: unknown) => {
    const t = track as TrackLike
    if (t.isLocal?.()) return

    const participantId = t.getParticipantId?.()
    if (!participantId) return

    const trackType = t.getType?.() ?? 'video'
    const videoType = t.getVideoType?.()
    const kind: 'audio' | 'video' | 'screenShare' =
      trackType === 'video' && videoType === 'desktop' ? 'screenShare' : trackType

    set((s) => {
      const prev = s.remoteParticipants[participantId] ?? ({
        id: participantId,
        displayName: 'Guest',
        role: 'none',
        tracks: {},
        isAudioMuted: false,
        isVideoMuted: false,
        audioLevel: 0,
        connectionQuality: null,
        dominantSpeaker: false,
        raisedHand: false,
        isModerator: false,
        isHidden: false,
        isSilent: false,
      } as Participant)
      return {
        remoteParticipants: {
          ...s.remoteParticipants,
          [participantId]: {
            ...prev,
            tracks: { ...prev.tracks, [kind]: t },
          },
        },
      }
    })

    const onTrack = (evt: string, cb: (...a: unknown[]) => void) => {
      const tr = t as TrackLike & { on?: (e: string, cb: (...a: unknown[]) => void) => void }
      if (typeof tr.on === 'function') tr.on(evt, cb)
      else if (typeof t.addEventListener === 'function') t.addEventListener(evt, cb)
    }

    onTrack(trEv.TRACK_MUTE_CHANGED, () => {
      const muted = t.isMuted?.() ?? false
      if (trackType === 'audio') {
        updateParticipant(participantId, { isAudioMuted: muted })
      } else if (trackType === 'video') {
        updateParticipant(participantId, { isVideoMuted: muted })
      }
    })

    onTrack(trEv.TRACK_AUDIO_LEVEL_CHANGED, (level: unknown) => {
      updateParticipant(participantId, { audioLevel: Number(level) })
    })
  }

  const removeRemoteTrack = (track: unknown) => {
    const t = track as TrackLike
    if (t.isLocal?.()) return
    const participantId = t.getParticipantId?.()
    if (!participantId) return
    const trackType = t.getType?.() ?? 'video'
    const videoType = t.getVideoType?.()
    const kind: 'audio' | 'video' | 'screenShare' =
      trackType === 'video' && videoType === 'desktop' ? 'screenShare' : trackType

    set((s) => {
      const prev = s.remoteParticipants[participantId]
      if (!prev) return s
      const nextTracks = { ...prev.tracks }
      delete nextTracks[kind]
      return {
        remoteParticipants: {
          ...s.remoteParticipants,
          [participantId]: { ...prev, tracks: nextTracks },
        },
      }
    })
  }

  addListener(ev.TRACK_ADDED as string, upsertRemoteTrack)
  addListener(ev.TRACK_REMOVED as string, removeRemoteTrack)

  addListener(ev.TRACK_MUTE_CHANGED as string, (track: unknown) => {
    const t = track as TrackLike
    if (!t.isLocal?.()) return
    if (t.getType?.() === 'audio') {
      set({ isAudioMuted: t.isMuted?.() ?? false })
    } else if (t.getType?.() === 'video') {
      set({ isVideoMuted: t.isMuted?.() ?? false })
    }
  })

  addListener(ev.TRACK_AUDIO_LEVEL_CHANGED as string, () => {
    // no-op at conference level
  })

  addListener(ev.TALK_WHILE_MUTED as string, () => {
    set({ talkingWhileMuted: true })
    pushNotification({ kind: 'warning', message: 'You are muted. Unmute to speak.' }, 3000)
    setTimeout(() => set({ talkingWhileMuted: false }), 3000)
  })

  addListener(ev.NOISY_MIC as string, () => {
    set({ noisyMic: true })
    pushNotification(
      {
        kind: 'warning',
        message: 'Your microphone seems noisy.',
      },
      5000
    )
    setTimeout(() => set({ noisyMic: false }), 5000)
  })

  addListener(ev.CONNECTION_STATS as string, (stats: unknown) => {
    const s = stats as { connectionQuality?: number }
    if (typeof s?.connectionQuality === 'number') {
      const { localParticipantId } = get()
      if (localParticipantId) {
        // intentionally ignored currently for local participant
      }
    }
  })

  addListener(ev.PARTICIPANT_CONN_STATUS_CHANGED as string, (id: unknown, status: unknown) => {
    const uid = String(id)
    const quality = String(status) === 'active' ? 100 : String(status) === 'inactive' ? 50 : 0
    updateParticipant(uid, { connectionQuality: quality })
  })

  addListener(ev.MESSAGE_RECEIVED as string, (from: unknown, text: unknown, _ts: unknown, msgId?: unknown) => {
    const uid = String(from)
    const sender = get().remoteParticipants[uid]
    const msg: ChatMessage = {
      id: String(msgId ?? Date.now()),
      fromId: uid,
      displayName: sender?.displayName ?? uid,
      text: String(text ?? ''),
      timestamp: Date.now(),
      isPrivate: false,
      isLocal: false,
    }
    set((s) => ({
      messages: [...s.messages, msg],
      unreadCount: s.isChatOpen ? 0 : s.unreadCount + 1,
    }))
  })

  addListener(ev.PRIVATE_MESSAGE_RECEIVED as string, (from: unknown, text: unknown, _ts: unknown, msgId?: unknown) => {
    const uid = String(from)
    const sender = get().remoteParticipants[uid]
    const msg: ChatMessage = {
      id: String(msgId ?? Date.now()),
      fromId: uid,
      displayName: sender?.displayName ?? uid,
      text: String(text ?? ''),
      timestamp: Date.now(),
      isPrivate: true,
      isLocal: false,
    }
    set((s) => ({
      messages: [...s.messages, msg],
      unreadCount: s.isChatOpen ? 0 : s.unreadCount + 1,
    }))
    pushNotification({
      kind: 'info',
      message: `Private message from ${msg.displayName}`,
    })
  })

  addListener(ev.MEMBERS_ONLY_CHANGED as string, (enabled: unknown) => {
    set({ isMembersOnly: Boolean(enabled) })
  })

  addListener(ev.LOBBY_USER_JOINED as string, (id: unknown, name: unknown) => {
    const uid = String(id)
    set((s) => {
      if (s.lobbyUsers.some((u) => u.id === uid)) return s
      return {
        lobbyUsers: [...s.lobbyUsers, { id: uid, displayName: String(name ?? 'Guest') }],
      }
    })
    pushNotification(
      {
        kind: 'info',
        message: `${String(name ?? 'Guest')} is waiting to join`,
      },
      0
    )
  })

  addListener(ev.LOBBY_USER_LEFT as string, (id: unknown) => {
    const uid = String(id)
    set((s) => ({
      lobbyUsers: s.lobbyUsers.filter((u) => u.id !== uid),
      notifications: s.notifications.filter((n) => !n.message.includes(uid)),
    }))
  })

  conference.addCommandListener?.('raiseHand', (data: unknown) => {
    const d = data as { attributes?: { value?: string }; from?: string }
    const from = d.from ?? ''
    const raised = d.attributes?.value === 'true'
    updateParticipant(from, { raisedHand: raised })
  })

  conference.addCommandListener?.('reaction', (data: unknown) => {
    const d = data as { attributes?: { emoji?: string }; from?: string }
    const emoji = d.attributes?.emoji ?? '👏'
    const from = d.from ?? ''
    const reaction: FloatingReaction = {
      id: nextReactionId(),
      emoji,
      fromId: from,
      fromName: get().remoteParticipants[from]?.displayName ?? from,
      timestamp: Date.now(),
    }
    set((s) => ({ floatingReactions: [...s.floatingReactions, reaction] }))
    setTimeout(() => {
      set((s) => ({
        floatingReactions: s.floatingReactions.filter((r) => r.id !== reaction.id),
      }))
    }, 4000)
  })

  addListener(ev.RECORDER_STATE_CHANGED as string, (session: unknown) => {
    const s = session as {
      getStatus?: () => string
      getID?: () => string
      getError?: () => string
    }
    const status = s.getStatus?.() ?? 'off'
    let recordingStatus: RecordingStatus = 'off'
    if (status === 'on' || status === 'pending_start') recordingStatus = 'on'
    else if (status === 'pending_stop') recordingStatus = 'stopping'
    set({
      recordingStatus,
      recordingSessionId: s.getID?.() ?? null,
    })
    if (recordingStatus === 'on') {
      pushNotification({ kind: 'info', message: 'Recording started.' })
    } else if (recordingStatus === 'off') {
      pushNotification({ kind: 'info', message: 'Recording stopped.' })
    }
  })

  addListener(ev.KICKED as string, () => {
    pushNotification({ kind: 'error', message: 'You were removed from the room.' }, 0)
    void get().actions.leaveRoom()
  })

  addListener(ev.LOCK_STATE_CHANGED as string, (locked: unknown) => {
    set({ isLocked: Boolean(locked) })
  })

  const existingTracks = (conference as unknown as { getTracks?: () => unknown[] }).getTracks?.() ?? []
  existingTracks.forEach((t: unknown) => upsertRemoteTrack(t))

  syncRemoteParticipants(conference)
}
