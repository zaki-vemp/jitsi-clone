import type {
  ConnectionStatus,
  Participant,
  ChatMessage,
  LobbyUser,
  AppNotification,
  RecordingStatus,
  FloatingReaction,
  ServerConfig,
  MediaDevice,
  ConnectionLike,
  ConferenceLike,
  TrackLike,
} from './types'
import { DEFAULT_SERVER_CONFIG } from '../lib/jitsiDefaults'

export type PreJoinConfig = {
  displayName: string
  serverConfig: ServerConfig
  password: string
  token: string | null
  selectedMicDeviceId: string | undefined
  selectedCameraDeviceId: string | undefined
  selectedSpeakerDeviceId: string | undefined
  startAudioMuted: boolean
  startVideoMuted: boolean
}

export type JitsiState = {
  inited: boolean
  connectionStatus: ConnectionStatus
  error: string | undefined

  _connection: ConnectionLike | undefined
  _conference: ConferenceLike | undefined

  preJoinConfig: PreJoinConfig

  localParticipantId: string | undefined
  localRole: string
  isModerator: boolean

  localTracks: TrackLike[]
  screenShareTrack: TrackLike | undefined
  isAudioMuted: boolean
  isVideoMuted: boolean
  isScreenSharing: boolean

  remoteParticipants: Record<string, Participant>
  dominantSpeakerId: string | null
  pinnedParticipantId: string | null

  messages: ChatMessage[]
  unreadCount: number
  isChatOpen: boolean

  isParticipantListOpen: boolean
  isSettingsOpen: boolean

  lobbyUsers: LobbyUser[]
  isMembersOnly: boolean

  conferenceSubject: string
  isLocked: boolean
  isP2PActive: boolean
  isConnectionInterrupted: boolean

  availableDevices: MediaDevice[]
  selfViewEnabled: boolean

  authFailure: boolean
  authFailureMessage: string | undefined

  isE2EEEnabled: boolean

  talkingWhileMuted: boolean
  noisyMic: boolean
  notifications: AppNotification[]

  recordingStatus: RecordingStatus
  recordingSessionId: string | null

  floatingReactions: FloatingReaction[]

  actions: JitsiActions
}

export type JitsiActions = {
  init: () => void
  connectAndJoin: (roomName: string) => Promise<void>
  leaveRoom: () => Promise<void>
  disconnect: () => void

  setPreJoinConfig: (cfg: Partial<PreJoinConfig>) => void

  fetchDevices: () => Promise<void>
  ensureLocalTracks: (opts?: { startAudioMuted?: boolean; startVideoMuted?: boolean }) => Promise<void>
  toggleAudio: () => Promise<void>
  toggleVideo: () => Promise<void>
  toggleScreenShare: () => Promise<void>
  switchMic: (deviceId: string) => Promise<void>
  switchCamera: (deviceId: string) => Promise<void>
  switchSpeaker: (deviceId: string) => void
  setSelfViewEnabled: (enabled: boolean) => void

  setDisplayName: (name: string) => void

  sendMessage: (text: string) => void
  sendPrivateMessage: (toId: string, text: string) => void
  toggleChat: () => void
  markChatRead: () => void

  toggleParticipantList: () => void

  toggleSettings: () => void

  approveFromLobby: (userId: string) => void
  denyFromLobby: (userId: string) => void
  enableLobby: () => void
  disableLobby: () => void
  kickParticipant: (participantId: string) => void
  muteRemoteParticipant: (participantId: string) => void
  grantModerator: (participantId: string) => void

  setRoomLock: (locked: boolean, password?: string) => void

  setPinnedParticipant: (id: string | null) => void

  raiseHand: (raised: boolean) => void

  sendReaction: (emoji: string) => void

  toggleE2EE: () => Promise<void>

  retryWithPassword: (password: string) => Promise<void>
  clearAuthFailure: () => void

  startRecording: () => void
  stopRecording: () => void

  pushNotification: (n: Omit<AppNotification, 'id' | 'timestamp'>) => void
  dismissNotification: (id: string) => void
}

export const defaultPreJoinConfig: PreJoinConfig = {
  displayName: '',
  serverConfig: DEFAULT_SERVER_CONFIG,
  password: '',
  token: null,
  selectedMicDeviceId: undefined,
  selectedCameraDeviceId: undefined,
  selectedSpeakerDeviceId: undefined,
  startAudioMuted: false,
  startVideoMuted: false,
}
