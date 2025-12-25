export type ConnectionStatus = 'idle' | 'connecting' | 'connected' | 'disconnected' | 'error'

export type JitsiTrack = unknown
export type JitsiConference = unknown
export type JitsiConnection = unknown

export type Participant = {
  id: string
  displayName?: string
  tracks: {
    audio?: JitsiTrack
    video?: JitsiTrack
    screenShare?: JitsiTrack
  }
  isAudioMuted?: boolean
  isVideoMuted?: boolean
}
