import type { Participant, JitsiTrack } from '@/jitsi/types'
import { VideoPlayer } from './VideoPlayer'
import type { ViewMode } from './ControlBar'
import { MicOff } from 'lucide-react'

type Props = {
  localTracks: unknown[]
  screenShareTrack?: JitsiTrack
  remoteParticipants: Record<string, Participant>
  viewMode: ViewMode
  isVideoMuted: boolean
  isAudioMuted: boolean
}

function pickTrack(tracks: unknown[], kind: 'audio' | 'video') {
  return tracks.find((t) => (t as { getType?: () => string })?.getType?.() === kind)
}

type ParticipantTile = {
  id: string
  displayName: string
  videoTrack?: unknown
  audioTrack?: unknown
  screenShareTrack?: unknown
  isLocal: boolean
  isVideoMuted?: boolean
  isAudioMuted?: boolean
}

export function VideoGrid({ 
  localTracks, 
  screenShareTrack,
  remoteParticipants, 
  viewMode,
  isVideoMuted,
  isAudioMuted 
}: Props) {
  const localVideo = pickTrack(localTracks, 'video')
  const localAudio = pickTrack(localTracks, 'audio')

  const remotes = Object.values(remoteParticipants)

  // Build participant list
  const participants: ParticipantTile[] = [
    {
      id: 'local',
      displayName: 'You',
      videoTrack: localVideo,
      audioTrack: localAudio,
      screenShareTrack: screenShareTrack,
      isLocal: true,
      isVideoMuted,
      isAudioMuted,
    },
    ...remotes.map((p) => ({
      id: p.id,
      displayName: p.displayName ?? `Participant ${p.id.slice(0, 6)}`,
      videoTrack: p.tracks.video,
      audioTrack: p.tracks.audio,
      screenShareTrack: p.tracks.screenShare,
      isLocal: false,
      isVideoMuted: p.isVideoMuted,
      isAudioMuted: p.isAudioMuted,
    })),
  ]

  // Find any active screen share (prioritize remote, then local)
  const activeScreenShare = participants.find((p) => !p.isLocal && p.screenShareTrack) 
    ?? participants.find((p) => p.screenShareTrack)

  if (viewMode === 'spotlight') {
    return (
      <SpotlightView 
        participants={participants} 
        activeScreenShare={activeScreenShare}
      />
    )
  }

  return <TileView participants={participants} />
}

function TileView({ participants }: { participants: ParticipantTile[] }) {
  // Calculate grid columns based on participant count
  const count = participants.length
  const gridCols = count <= 1 ? 'grid-cols-1' : count <= 4 ? 'md:grid-cols-2' : 'md:grid-cols-2 xl:grid-cols-3'

  return (
    <div className={`grid h-full w-full grid-cols-1 ${gridCols} gap-3 p-3`}>
      {participants.map((p) => (
        <ParticipantCard key={p.id} participant={p} size="normal" />
      ))}
    </div>
  )
}

function SpotlightView({ 
  participants, 
  activeScreenShare 
}: { 
  participants: ParticipantTile[]
  activeScreenShare?: ParticipantTile
}) {
  // Spotlight: show one main video large, others as small thumbnails on the side
  // If screen share is active, show that as the main video
  // Otherwise, show the first remote participant (or local if alone)
  
  // Prioritize: screen share > first remote participant > local
  let mainParticipant: ParticipantTile | undefined
  if (activeScreenShare) {
    mainParticipant = activeScreenShare
  } else {
    // Find first remote participant, or fall back to local
    mainParticipant = participants.find((p) => !p.isLocal) ?? participants[0]
  }
  
  // In spotlight mode, show ALL participants in the sidebar (including the main one as a small tile)
  // This ensures consistency - you always see everyone
  const sidebarParticipants = participants

  return (
    <div className="flex h-full w-full flex-col gap-3 p-3 md:flex-row">
      {/* Main video area */}
      <div className="flex-1 min-h-0 min-w-0">
        {mainParticipant && (
          <div className="relative h-full w-full overflow-hidden rounded-lg bg-slate-800">
            {activeScreenShare ? (
              <>
                <VideoPlayer 
                  track={mainParticipant.screenShareTrack} 
                  className="h-full w-full object-contain" 
                />
                <div className="absolute bottom-3 left-3 rounded bg-black/60 px-3 py-1.5 text-sm text-white">
                  {mainParticipant.displayName}'s screen
                </div>
              </>
            ) : (
              <>
                <VideoPlayer 
                  track={mainParticipant.videoTrack} 
                  displayName={mainParticipant.displayName}
                  showAvatar
                  isVideoMuted={mainParticipant.isVideoMuted}
                  muted={mainParticipant.isLocal}
                  className="h-full w-full object-cover" 
                />
                <VideoPlayer 
                  track={mainParticipant.audioTrack} 
                  muted={mainParticipant.isLocal} 
                  className="hidden" 
                />
                <NameBadge 
                  name={mainParticipant.displayName} 
                  isAudioMuted={mainParticipant.isAudioMuted}
                />
              </>
            )}
          </div>
        )}
      </div>

      {/* Sidebar with thumbnails - shows ALL participants for consistency */}
      <div className="flex h-32 w-full flex-shrink-0 gap-2 overflow-x-auto md:h-full md:w-52 md:flex-col md:overflow-y-auto md:overflow-x-hidden">
        {sidebarParticipants.map((p) => (
          <div 
            key={p.id} 
            className={`flex-shrink-0 ${p.id === mainParticipant?.id && !activeScreenShare ? 'ring-2 ring-blue-500' : ''}`}
          >
            <ParticipantCard participant={p} size="small" />
          </div>
        ))}
      </div>
    </div>
  )
}

function ParticipantCard({ 
  participant, 
  size 
}: { 
  participant: ParticipantTile
  size: 'normal' | 'small'
}) {
  // For small tiles in sidebar: fixed width on mobile (horizontal scroll), full width on desktop (vertical scroll)
  const sizeClasses = size === 'small' 
    ? 'h-full w-40 md:h-28 md:w-full aspect-video' 
    : 'h-full w-full'

  return (
    <div className={`relative overflow-hidden rounded-lg bg-slate-800 ${sizeClasses}`}>
      <VideoPlayer 
        track={participant.videoTrack} 
        displayName={participant.displayName}
        showAvatar
        isVideoMuted={participant.isVideoMuted}
        muted={participant.isLocal}
        className="h-full w-full object-cover" 
      />
      <VideoPlayer 
        track={participant.audioTrack} 
        muted={participant.isLocal} 
        className="hidden" 
      />
      
      {/* Screen share indicator */}
      {participant.screenShareTrack !== undefined && (
        <div className="absolute top-2 right-2 rounded bg-blue-500/80 px-2 py-0.5 text-xs text-white">
          Sharing
        </div>
      )}
      
      <NameBadge 
        name={participant.displayName} 
        isAudioMuted={participant.isAudioMuted}
      />
    </div>
  )
}

function NameBadge({ name, isAudioMuted }: { name: string; isAudioMuted?: boolean }) {
  return (
    <div className="absolute bottom-2 left-2 flex items-center gap-1.5 rounded bg-black/60 px-2 py-1 text-xs text-white">
      {isAudioMuted && <MicOff className="h-3 w-3 text-red-400" />}
      <span>{name}</span>
    </div>
  )
}
