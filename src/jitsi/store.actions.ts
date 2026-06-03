import type { AppNotification, ChatMessage, FloatingReaction, MediaDevice, TrackLike } from './types'
import type { JitsiActions, JitsiState } from './store.types'
import {
  initJitsiOnce,
  createConnection,
  createLocalTracks,
  createDesktopTracks,
  initConference,
  connectionEvents,
  trackEvents,
  connectionErrors,
  enumerateDevices,
  getMeetHourJS,
} from './jitsiClient'
import { attachConferenceListeners } from './store.eventListeners'

type SetState = (
  partial:
    | Partial<JitsiState>
    | JitsiState
    | ((state: JitsiState) => Partial<JitsiState> | JitsiState)
) => void

type GetState = () => JitsiState

type UpdateParticipant = (id: string, patch: Partial<JitsiState['remoteParticipants'][string]>) => void

type PushNotification = (
  n: Omit<AppNotification, 'id' | 'timestamp'>,
  duration?: number
) => void

type CreateJitsiActionsDeps = {
  set: SetState
  get: GetState
  pushNotification: PushNotification
  updateParticipant: UpdateParticipant
  syncRemoteParticipants: (conference: JitsiState['_conference']) => void
  startParticipantSync: (conference: JitsiState['_conference']) => void
  stopParticipantSync: () => void
  nextReactionId: () => string
  getLastRoomName: () => string
  setLastRoomName: (roomName: string) => void
}

export function createJitsiActions(deps: CreateJitsiActionsDeps): JitsiActions {
  const {
    set,
    get,
    pushNotification,
    updateParticipant,
    syncRemoteParticipants,
    startParticipantSync,
    stopParticipantSync,
    nextReactionId,
    getLastRoomName,
    setLastRoomName,
  } = deps

  return {
    init: () => {
      if (get().inited) return
      initJitsiOnce()
      set({ inited: true })
    },

    setPreJoinConfig: (cfg) => {
      set((s) => ({
        preJoinConfig: { ...s.preJoinConfig, ...cfg },
      }))
    },

    connectAndJoin: async (roomName: string) => {
      get().actions.init()
      const { preJoinConfig } = get()
      const { serverConfig, token } = preJoinConfig
      setLastRoomName(roomName)

      if (
        get().connectionStatus === 'connecting' ||
        get().connectionStatus === 'connected' ||
        get().connectionStatus === 'joining' ||
        get().connectionStatus === 'joined'
      ) {
        return
      }

      set({ connectionStatus: 'connecting', error: undefined, authFailure: false, authFailureMessage: undefined })

      console.log('[store] creating connection…', { domain: serverConfig.domain, hasToken: !!token, roomName })
      const connection = createConnection(serverConfig, token, roomName)

      try {
        await new Promise<void>((resolve, reject) => {
          const connEv = connectionEvents()
          const connErr = connectionErrors()

          console.log('[store] connection events:', connEv)

          const onEstablished = () => {
            console.log('[store] CONNECTION_ESTABLISHED fired')
            set({ connectionStatus: 'connected', _connection: connection })
            resolve()
          }

          const onFailed = (errCode: unknown, ...rest: unknown[]) => {
            const code = String(errCode)
            console.error('[store] CONNECTION_FAILED:', code, rest)
            let message = 'Connection failed'
            if (code === connErr.PASSWORD_REQUIRED) {
              message = 'Authentication required – please provide the meeting passcode (pcode).'
              set({ connectionStatus: 'error', error: message, authFailure: true, authFailureMessage: message })
              reject(new Error(message))
              return
            } else if (code === connErr.CONNECTION_DROPPED_ERROR) message = 'Connection dropped'
            else if (code === connErr.SERVER_ERROR) message = 'Server error'
            set({ connectionStatus: 'error', error: message })
            reject(new Error(message))
          }

          const onDisconnected = (...args: unknown[]) => {
            console.warn('[store] CONNECTION_DISCONNECTED:', args)
            set({
              connectionStatus: 'disconnected',
              _connection: undefined,
              _conference: undefined,
            })
          }

          connection.addEventListener(connEv.CONNECTION_ESTABLISHED, onEstablished)
          connection.addEventListener(connEv.CONNECTION_FAILED, onFailed)
          connection.addEventListener(connEv.CONNECTION_DISCONNECTED, onDisconnected)

          // Jitsi's _connectInternal passes { id, password, name } where
          // name = backend-safe room name.  The XMPP server needs this to
          // route the connection to the correct conference-request handler.
          const safeRoomName = roomName.toLowerCase()
          console.log('[store] calling connection.connect({ name:', safeRoomName, '})…')
          connection.connect({ name: safeRoomName })
        })
      } catch (err) {
        console.error('[store] connection phase error:', err)
        return
      }

      console.log('[store] connection established – joining room:', roomName)
      set({ connectionStatus: 'joining' })

      const conference = initConference(connection, roomName)
      attachConferenceListeners(
        {
          set,
          get,
          pushNotification,
          updateParticipant,
          startParticipantSync: (conf) => conf && startParticipantSync(conf),
          syncRemoteParticipants: (conf) => conf && syncRemoteParticipants(conf),
          nextReactionId,
        },
        conference,
        roomName
      )

      console.log('[store] conference object:', conference)
      console.log('[store] conference methods:', Object.getOwnPropertyNames(Object.getPrototypeOf(conference)).filter(k => typeof (conference as unknown as Record<string, unknown>)[k] === 'function').sort())

      const displayName = preJoinConfig.displayName || 'Guest'
      conference.setDisplayName?.(displayName)

      console.log('[store] conference.join() with password:', preJoinConfig.password ? '***' : '(none)')
      if (preJoinConfig.password) {
        conference.join(preJoinConfig.password)
      } else {
        conference.join()
      }

      set({ _conference: conference })

      const joinedViaPolling = await new Promise<boolean>((resolve) => {
        let attempts = 0
        const maxAttempts = 30
        const check = () => {
          attempts++
          const status = get().connectionStatus
          if (status === 'joined') {
            console.log('[store] conference joined via event (during poll)')
            resolve(true)
            return
          }
          if (get().authFailure) {
            console.log('[store] PASSWORD_REQUIRED detected during poll – stopping')
            resolve(false)
            return
          }
          if (conference.isJoined?.()) {
            console.log('[store] conference.isJoined() returned true after', attempts, 'polls')
            resolve(true)
            return
          }
          if (status === 'error' || status === 'disconnected') {
            console.log('[store] connection status became', status, 'during poll – stopping')
            resolve(false)
            return
          }
          if (attempts >= maxAttempts) {
            console.warn('[store] conference.isJoined() still false after', maxAttempts, 'polls – falling back')
            resolve(false)
            return
          }
          setTimeout(check, 500)
        }
        check()
      })

      console.log('[store] joinedViaPolling =', joinedViaPolling, 'connectionStatus =', get().connectionStatus)

      if (get().authFailure) {
        console.log('[store] waiting for password – skipping track setup & fallback')
        return
      }

      if (get().connectionStatus === 'error' || get().connectionStatus === 'disconnected') {
        console.log('[store] connection failed or disconnected (' + get().error + ') – skipping track setup & fallback')
        return
      }

      if (get().connectionStatus === 'joined') {
        console.log('[store] CONFERENCE_JOINED already handled setup')
        return
      }

      if (!joinedViaPolling && !conference.isJoined?.()) {
         console.warn('[store] Timed out waiting for conference to join, and isJoined() is still false. Not promoting to joined.')
         set({ connectionStatus: 'error', error: 'Timed out waiting to join the conference' })
         return
      }

      console.log('[store] CONFERENCE_JOINED event did not fire but conference says joined – handling setup (fallback)')

      await get().actions.ensureLocalTracks({
        startAudioMuted: preJoinConfig.startAudioMuted,
        startVideoMuted: preJoinConfig.startVideoMuted,
      })

      const { localTracks } = get()
      for (const track of localTracks) {
        try {
          await conference.addTrack?.(track)
        } catch (err) {
          console.warn('Could not add track', err)
        }
      }

      const localId = conference.myUserId?.()
      const localRole = conference.getRole?.() ?? 'none'
      set({
        connectionStatus: 'joined',
        localParticipantId: localId,
        localRole,
        isModerator: localRole === 'moderator',
        conferenceSubject: roomName,
      })

      console.log('[store] conference state after join:', {
        isJoined: conference.isJoined?.(),
        myUserId: conference.myUserId?.(),
        participants: conference.getParticipants?.()?.length,
        localTracks: conference.getLocalTracks?.()?.length,
      })

      startParticipantSync(conference)
    },

    leaveRoom: async () => {
      stopParticipantSync()
      const conf = get()._conference
      const localTracks = get().localTracks
      const screenShare = get().screenShareTrack

      for (const t of [...localTracks, ...(screenShare ? [screenShare] : [])]) {
        try {
          t.dispose?.()
        } catch {
          /* ignore */
        }
      }

      if (conf) {
        try {
          await conf.leave?.()
        } catch {
          /* ignore */
        }
      }

      set({
        _conference: undefined,
        localTracks: [],
        screenShareTrack: undefined,
        remoteParticipants: {},
        dominantSpeakerId: null,
        pinnedParticipantId: null,
        messages: [],
        unreadCount: 0,
        lobbyUsers: [],
        isMembersOnly: false,
        isLocked: false,
        isScreenSharing: false,
        isAudioMuted: false,
        isVideoMuted: false,
        floatingReactions: [],
        recordingStatus: 'off',
        recordingSessionId: null,
        connectionStatus: 'disconnected',
      })
    },

    disconnect: () => {
      const conn = get()._connection
      conn?.disconnect?.()
      set({
        _connection: undefined,
        connectionStatus: 'disconnected',
      })
    },

    retryWithPassword: async (password: string) => {
      const conference = get()._conference
      if (!conference) {
        console.log('[store] retryWithPassword – no conference, doing full reconnect')
        set((s) => ({
          preJoinConfig: { ...s.preJoinConfig, password },
          authFailure: false,
          authFailureMessage: undefined,
          error: undefined,
          connectionStatus: 'idle',
        }))
        try { get()._connection?.disconnect?.() } catch { /* ignore */ }
        set({ _connection: undefined, _conference: undefined })
        const lastRoomName = getLastRoomName()
        if (lastRoomName) {
          await get().actions.connectAndJoin(lastRoomName)
        }
        return
      }

      console.log('[store] retryWithPassword – calling conference.join(***)')
      set((s) => ({
        preJoinConfig: { ...s.preJoinConfig, password },
        authFailure: false,
        authFailureMessage: undefined,
        error: undefined,
        connectionStatus: 'joining',
      }))
      conference.join(password)
    },

    clearAuthFailure: () => {
      set({ authFailure: false, authFailureMessage: undefined })
    },

    fetchDevices: async () => {
      const raw = await enumerateDevices()
      const devices: MediaDevice[] = raw
        .filter((d) => d?.deviceId && d?.kind && typeof d.deviceId === 'string')
        .map((d) => ({
          deviceId: d.deviceId,
          label: d.label || `${d.kind} (${d.deviceId.slice(0, 6)})`,
          kind: d.kind as MediaDevice['kind'],
        }))
      set({ availableDevices: devices })
    },

    ensureLocalTracks: async (opts = {}) => {
      if (get().localTracks.length > 0) return
      const { preJoinConfig } = get()

      try {
        const tracks = await createLocalTracks({
          devices: ['audio', 'video'],
          micDeviceId: preJoinConfig.selectedMicDeviceId,
          cameraDeviceId: preJoinConfig.selectedCameraDeviceId,
        })
        set({ localTracks: tracks })

        if (opts.startAudioMuted ?? preJoinConfig.startAudioMuted) {
          for (const t of tracks) {
            if (t.getType?.() === 'audio') await t.mute?.()
          }
          set({ isAudioMuted: true })
        }
        if (opts.startVideoMuted ?? preJoinConfig.startVideoMuted) {
          for (const t of tracks) {
            if (t.getType?.() === 'video') await t.mute?.()
          }
          set({ isVideoMuted: true })
        }
      } catch (err) {
        console.error('Could not create local tracks', err)
        pushNotification({
          level: 'warning',
          message: 'Could not access camera/microphone. Others will not see or hear you.',
        })
      }
    },

    toggleAudio: async () => {
      const tracks = get().localTracks
      for (const t of tracks) {
        if (t.getType?.() === 'audio') {
          const wasMuted = t.isMuted?.() ?? false
          if (wasMuted) await t.unmute?.()
          else await t.mute?.()
          set({ isAudioMuted: !wasMuted })
        }
      }
    },

    toggleVideo: async () => {
      const tracks = get().localTracks
      for (const t of tracks) {
        if (t.getType?.() === 'video') {
          const wasMuted = t.isMuted?.() ?? false
          if (wasMuted) await t.unmute?.()
          else await t.mute?.()
          set({ isVideoMuted: !wasMuted })
        }
      }
    },

    toggleScreenShare: async () => {
      const conf = get()._conference
      const existing = get().screenShareTrack

      if (existing) {
        try {
          await conf?.removeTrack?.(existing)
          existing.dispose?.()
        } catch {
          /* ignore */
        }
        set({ screenShareTrack: undefined, isScreenSharing: false })
        return
      }

      const tracks = await createDesktopTracks()
      if (tracks.length === 0) return

      const desktopTrack = tracks[0]
      try {
        await conf?.addTrack?.(desktopTrack)
      } catch (err) {
        console.warn('Screen share addTrack failed', err)
      }

      const trEv = trackEvents()
      ;(desktopTrack as TrackLike & { on?: (e: string, cb: () => void) => void }).on?.(trEv.LOCAL_TRACK_STOPPED, () => {
        set({ screenShareTrack: undefined, isScreenSharing: false })
      })

      set({ screenShareTrack: desktopTrack, isScreenSharing: true })
    },

    switchMic: async (deviceId: string) => {
      const oldTrack = get().localTracks.find((t) => t.getType?.() === 'audio')
      const [newTrack] = await createLocalTracks({
        devices: ['audio'],
        micDeviceId: deviceId,
      })
      if (!newTrack) return

      const conf = get()._conference
      if (conf && oldTrack) {
        await conf.replaceTrack?.(oldTrack, newTrack)
      }

      set((s) => {
        const next = s.localTracks.filter((t) => t !== oldTrack)
        return { localTracks: [...next, newTrack] }
      })
      oldTrack?.dispose?.()
      set((s) => ({
        preJoinConfig: { ...s.preJoinConfig, selectedMicDeviceId: deviceId },
      }))
    },

    switchCamera: async (deviceId: string) => {
      const oldTrack = get().localTracks.find((t) => t.getType?.() === 'video')
      const [newTrack] = await createLocalTracks({
        devices: ['video'],
        cameraDeviceId: deviceId,
      })
      if (!newTrack) return

      const conf = get()._conference
      if (conf && oldTrack) {
        await conf.replaceTrack?.(oldTrack, newTrack)
      }

      set((s) => {
        const next = s.localTracks.filter((t) => t !== oldTrack)
        return { localTracks: [...next, newTrack] }
      })
      oldTrack?.dispose?.()
      set((s) => ({
        preJoinConfig: { ...s.preJoinConfig, selectedCameraDeviceId: deviceId },
      }))
    },

    switchSpeaker: (deviceId: string) => {
      set((s) => ({
        preJoinConfig: { ...s.preJoinConfig, selectedSpeakerDeviceId: deviceId },
      }))
      if (typeof document !== 'undefined') {
        document.querySelectorAll<HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> }>('audio').forEach((el) => {
          el.setSinkId?.(deviceId)?.catch(console.warn)
        })
      }
    },

    setSelfViewEnabled: (enabled: boolean) => {
      set({ selfViewEnabled: enabled })
    },

    setPinnedParticipant: (id: string | null) => {
      set({ pinnedParticipantId: id })
    },

    setDisplayName: (name: string) => {
      const conf = get()._conference
      conf?.setDisplayName?.(name)
      set((s) => ({
        preJoinConfig: { ...s.preJoinConfig, displayName: name },
      }))
    },

    sendMessage: (text: string) => {
      const conf = get()._conference
      if (!conf || !text.trim()) return
      conf.sendTextMessage?.(text.trim())
      const { preJoinConfig, localParticipantId } = get()
      const msg: ChatMessage = {
        id: `local-${Date.now()}`,
        fromId: localParticipantId ?? 'local',
        displayName: preJoinConfig.displayName || 'Me',
        text: text.trim(),
        timestamp: Date.now(),
        isPrivate: false,
        isLocal: true,
      }
      set((s) => ({ messages: [...s.messages, msg] }))
    },

    sendPrivateMessage: (toId: string, text: string) => {
      const conf = get()._conference
      if (!conf || !text.trim()) return
      conf.sendPrivateTextMessage?.(toId, text.trim())
      const { preJoinConfig, localParticipantId } = get()
      const msg: ChatMessage = {
        id: `local-pm-${Date.now()}`,
        fromId: localParticipantId ?? 'local',
        displayName: preJoinConfig.displayName || 'Me',
        text: text.trim(),
        timestamp: Date.now(),
        isPrivate: true,
        isLocal: true,
      }
      set((s) => ({ messages: [...s.messages, msg] }))
    },

    toggleChat: () => {
      set((s) => ({
        isChatOpen: !s.isChatOpen,
        unreadCount: 0,
      }))
    },

    markChatRead: () => {
      set({ unreadCount: 0 })
    },

    toggleParticipantList: () => {
      set((s) => ({ isParticipantListOpen: !s.isParticipantListOpen }))
    },

    toggleSettings: () => {
      set((s) => ({ isSettingsOpen: !s.isSettingsOpen }))
    },

    approveFromLobby: (userId: string) => {
      const conf = get()._conference
      conf?.lobbyApproveAccess?.(userId)
      set((s) => ({
        lobbyUsers: s.lobbyUsers.filter((u) => u.id !== userId),
        notifications: s.notifications.filter((n) => !n.message.includes(userId)),
      }))
    },

    denyFromLobby: (userId: string) => {
      const conf = get()._conference
      conf?.lobbyDenyAccess?.(userId)
      set((s) => ({
        lobbyUsers: s.lobbyUsers.filter((u) => u.id !== userId),
      }))
    },

    enableLobby: () => {
      const conf = get()._conference
      conf?.enableLobby?.()
      set({ isMembersOnly: true })
    },

    disableLobby: () => {
      const conf = get()._conference
      conf?.disableLobby?.()
      set({ isMembersOnly: false })
    },

    kickParticipant: (participantId: string) => {
      const conf = get()._conference
      conf?.kickParticipant?.(participantId, 'kicked')
    },

    muteRemoteParticipant: (participantId: string) => {
      const conf = get()._conference
      conf?.muteParticipant?.(participantId)
    },

    grantModerator: (participantId: string) => {
      const conf = get()._conference
      conf?.grantOwner?.(participantId)
      updateParticipant(participantId, { isModerator: true, role: 'moderator' })
    },

    setRoomLock: (locked: boolean, password?: string) => {
      const conf = get()._conference
      if (locked) {
        conf?.lock?.(password ?? '')
      } else {
        conf?.unlock?.()
      }
      set({ isLocked: locked })
    },

    raiseHand: (raised: boolean) => {
      const conf = get()._conference
      conf?.sendCommand?.('raiseHand', {
        attributes: { value: String(raised) },
      })
    },

    sendReaction: (emoji: string) => {
      const conf = get()._conference
      conf?.sendCommand?.('reaction', { attributes: { emoji } })
      const { localParticipantId, preJoinConfig } = get()
      const reaction: FloatingReaction = {
        id: nextReactionId(),
        emoji,
        fromId: localParticipantId ?? 'local',
        displayName: preJoinConfig.displayName || 'Me',
        timestamp: Date.now(),
      }
      set((s) => ({ floatingReactions: [...s.floatingReactions, reaction] }))
      setTimeout(() => {
        set((s) => ({
          floatingReactions: s.floatingReactions.filter((r) => r.id !== reaction.id),
        }))
      }, 4000)
    },

    toggleE2EE: async () => {
      const conf = get()._conference
      const next = !get().isE2EEEnabled
      try {
        await conf?.toggleE2EE?.(next)
        set({ isE2EEEnabled: next })
        pushNotification({
          level: 'info',
          message: next ? 'End-to-end encryption enabled.' : 'End-to-end encryption disabled.',
        })
      } catch (err) {
        pushNotification({
          level: 'error',
          message: 'E2EE toggle failed: ' + String(err),
        })
      }
    },

    startRecording: () => {
      const conf = get()._conference
      const JMJ = getMeetHourJS()
      try {
        conf?.startRecording?.({
          mode: JMJ.constants?.recording?.mode?.FILE ?? 'file',
        })
        set({ recordingStatus: 'on' })
      } catch (err) {
        pushNotification({
          level: 'error',
          message: 'Could not start recording: ' + String(err),
        })
      }
    },

    stopRecording: () => {
      const conf = get()._conference
      const sessionId = get().recordingSessionId
      if (sessionId) {
        conf?.stopRecording?.(sessionId)
      }
      set({ recordingStatus: 'off' })
    },

    pushNotification: (n) => {
      pushNotification(n)
    },

    dismissNotification: (id: string) => {
      set((s) => ({
        notifications: s.notifications.filter((n) => n.id !== id),
      }))
    },
  }
}
