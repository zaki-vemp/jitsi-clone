/**
 * VideoGrid  –  the main video layout component.
 *
 * Features:
 *  • Tile mode: equal-size tiles for all participants (click to pin → spotlight)
 *  • Spotlight mode: pinned > screen share > dominant speaker > first remote as large video
 *  • Dominant speaker auto-spotlighting (only when no one is pinned)
 *  • Click sidebar thumbnail to pin / unpin
 *  • AudioLevelRing on avatars
 *  • ConnectionQualityBadge on each tile
 *  • RaiseHandIndicator overlay
 *  • Self-view toggle respecting selfViewEnabled
 */

import { MicOff, Monitor, Pin, PinOff } from 'lucide-react'
import type { Participant, TrackLike } from '@/jitsi/types'
import { VideoPlayer } from './VideoPlayer'
import { ConnectionQualityBadge } from './ConnectionQualityBadge'
import { RaiseHandIndicator } from './RaiseHandIndicator'
import type { ViewMode } from './ControlBar'

// ── Internal tile type ────────────────────────────────────────────────────────

type Tile = {
  id: string
  displayName: string
  videoTrack?: TrackLike
  audioTrack?: TrackLike
  screenShareTrack?: TrackLike
  isLocal: boolean
  isVideoMuted?: boolean
  isAudioMuted?: boolean
  audioLevel: number
  connectionQuality: number | null
  raisedHand: boolean
  isDominantSpeaker: boolean
  isPinned: boolean
}

// ── Props ─────────────────────────────────────────────────────────────────────

type Props = {
  localTracks: TrackLike[]
  screenShareTrack?: TrackLike
  remoteParticipants: Record<string, Participant>
  dominantSpeakerId: string | null
  pinnedParticipantId: string | null
  viewMode: ViewMode
  isVideoMuted: boolean
  isAudioMuted: boolean
  selfViewEnabled: boolean
  localDisplayName: string
  onPinParticipant: (id: string | null) => void
}

// ── Helper ────────────────────────────────────────────────────────────────────

function pickTrack(tracks: TrackLike[], kind: 'audio' | 'video') {
  return tracks.find((t) => t.getType?.() === kind)
}

// ── Exported component ────────────────────────────────────────────────────────

export function VideoGrid({
  localTracks,
  screenShareTrack,
  remoteParticipants,
  dominantSpeakerId,
  pinnedParticipantId,
  viewMode,
  isVideoMuted,
  isAudioMuted,
  selfViewEnabled,
  localDisplayName,
  onPinParticipant,
}: Props) {
  const localVideo = pickTrack(localTracks, 'video')
  const localAudio = pickTrack(localTracks, 'audio')

  const remotes = Object.values(remoteParticipants).filter((p) => !p.isHidden)

  const localTile: Tile = {
    id: 'local',
    displayName: localDisplayName || 'You',
    videoTrack: localVideo,
    audioTrack: localAudio,
    screenShareTrack,
    isLocal: true,
    isVideoMuted,
    isAudioMuted,
    audioLevel: 0,
    connectionQuality: null,
    raisedHand: false,
    isDominantSpeaker: false,
    isPinned: pinnedParticipantId === 'local',
  }

  const remoteTiles: Tile[] = remotes.map((p) => ({
    id: p.id,
    displayName: p.displayName || `Participant ${p.id.slice(0, 6)}`,
    videoTrack: p.tracks.video,
    audioTrack: p.tracks.audio,
    screenShareTrack: p.tracks.screenShare,
    isLocal: false,
    isVideoMuted: p.isVideoMuted,
    isAudioMuted: p.isAudioMuted,
    audioLevel: p.audioLevel,
    connectionQuality: p.connectionQuality,
    raisedHand: p.raisedHand,
    isDominantSpeaker: p.id === dominantSpeakerId,
    isPinned: pinnedParticipantId === p.id,
  }))

  // Tiles to render (respect selfView)
  const allTiles: Tile[] = [
    ...(selfViewEnabled ? [localTile] : []),
    ...remoteTiles,
  ]

  // Find any active screen share to spotlight it
  const screenShareTile =
    allTiles.find((t) => !t.isLocal && t.screenShareTrack) ??
    allTiles.find((t) => t.screenShareTrack)

  // ── Spotlight priority: pinned > screen share > dominant speaker > first remote > local
  const pinnedTile = allTiles.find((t) => t.isPinned)
  const spotlightTile =
    pinnedTile ??
    screenShareTile ??
    allTiles.find((t) => t.isDominantSpeaker) ??
    allTiles.find((t) => !t.isLocal) ??
    allTiles[0]

  if (viewMode === 'spotlight') {
    return (
      <SpotlightView
        tiles={allTiles}
        spotlightTile={spotlightTile}
        hasScreenShare={Boolean(screenShareTile) && !pinnedTile}
        onPinParticipant={onPinParticipant}
      />
    )
  }

  return <TileView tiles={allTiles} onPinParticipant={onPinParticipant} />
}

// ── Tile view ─────────────────────────────────────────────────────────────────

function TileView({
  tiles,
  onPinParticipant,
}: {
  tiles: Tile[]
  onPinParticipant: (id: string | null) => void
}) {
  const count = tiles.length
  const gridCols =
    count <= 1
      ? 'grid-cols-1'
      : count <= 2
      ? 'grid-cols-1 sm:grid-cols-2'
      : count <= 4
      ? 'grid-cols-2'
      : count <= 6
      ? 'grid-cols-2 lg:grid-cols-3'
      : 'grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'

  return (
    <div className={`grid h-full w-full ${gridCols} gap-2 p-2`}>
      {tiles.map((t) => (
        <TileCard key={t.id} tile={t} onPin={onPinParticipant} />
      ))}
    </div>
  )
}

// ── Spotlight view ────────────────────────────────────────────────────────────

function SpotlightView({
  tiles,
  spotlightTile,
  hasScreenShare,
  onPinParticipant,
}: {
  tiles: Tile[]
  spotlightTile?: Tile
  hasScreenShare: boolean
  onPinParticipant: (id: string | null) => void
}) {
  return (
    <div className="flex h-full w-full flex-col gap-2 p-2 md:flex-row">
      {/* Main area */}
      <div className="relative min-h-0 flex-1 overflow-hidden rounded-xl bg-slate-900">
        {spotlightTile && (
          <>
            {hasScreenShare && spotlightTile.screenShareTrack ? (
              <>
                <VideoPlayer
                  track={spotlightTile.screenShareTrack}
                  className="h-full w-full object-contain"
                />
                <div className="absolute bottom-3 left-3 flex items-center gap-1.5 rounded-lg bg-black/70 px-3 py-1.5 text-sm text-white">
                  <Monitor className="h-4 w-4" />
                  {spotlightTile.displayName}&apos;s screen
                </div>
              </>
            ) : (
              <>
                <VideoPlayer
                  track={spotlightTile.videoTrack}
                  displayName={spotlightTile.displayName}
                  showAvatar
                  isVideoMuted={spotlightTile.isVideoMuted}
                  muted={spotlightTile.isLocal}
                  audioLevel={spotlightTile.audioLevel}
                  className="h-full w-full object-cover"
                />
                <VideoPlayer
                  track={spotlightTile.audioTrack}
                  muted={spotlightTile.isLocal}
                  className="sr-only"
                />
                <TileOverlay tile={spotlightTile} size="large" />
              </>
            )}

            {/* Unpin button on the spotlight */}
            {spotlightTile.isPinned && (
              <button
                type="button"
                onClick={() => onPinParticipant(null)}
                className="absolute top-3 right-3 flex items-center gap-1.5 rounded-lg bg-black/60 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-sm transition-colors hover:bg-black/80"
                title="Unpin participant"
              >
                <PinOff className="h-3.5 w-3.5" />
                Unpin
              </button>
            )}
          </>
        )}
      </div>

      {/* Sidebar thumbnails */}
      <div className="flex shrink-0 gap-2 overflow-x-auto md:w-48 md:flex-col md:overflow-y-auto md:overflow-x-hidden">
        {tiles.map((t) => (
          <div
            key={t.id}
            className={`h-28 w-40 shrink-0 cursor-pointer md:h-auto md:w-full md:aspect-video ${
              t.id === spotlightTile?.id
                ? 'ring-2 ring-primary'
                : t.isPinned
                ? 'ring-2 ring-yellow-400'
                : ''
            }`}
            onClick={() =>
              onPinParticipant(t.isPinned ? null : t.id)
            }
            title={t.isPinned ? `Unpin ${t.displayName}` : `Pin ${t.displayName}`}
          >
            <TileCard tile={t} small />
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Tile card ─────────────────────────────────────────────────────────────────

function TileCard({
  tile,
  small = false,
  onPin,
}: {
  tile: Tile
  small?: boolean
  onPin?: (id: string | null) => void
}) {
  return (
    <div
      className={`group relative h-full w-full overflow-hidden rounded-xl bg-slate-900 ${
        tile.isPinned
          ? 'ring-2 ring-yellow-400'
          : tile.isDominantSpeaker
          ? 'ring-2 ring-green-500/70'
          : ''
      }`}
    >
      <VideoPlayer
        track={tile.videoTrack}
        displayName={tile.displayName}
        showAvatar
        isVideoMuted={tile.isVideoMuted}
        muted={tile.isLocal}
        audioLevel={tile.audioLevel}
        className="h-full w-full object-cover"
      />
      {/* Remote audio */}
      {!tile.isLocal && (
        <VideoPlayer
          track={tile.audioTrack}
          className="sr-only"
        />
      )}
      <TileOverlay tile={tile} size={small ? 'small' : 'normal'} />

      {/* Pin button (hover) — only shown when onPin is available and not in small sidebar mode */}
      {onPin && !small && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onPin(tile.isPinned ? null : tile.id)
          }}
          className="absolute top-2 left-1/2 -translate-x-1/2 flex items-center gap-1 rounded-lg bg-black/60 px-2.5 py-1 text-xs font-medium text-white opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100 hover:bg-black/80"
          title={tile.isPinned ? 'Unpin' : 'Pin to spotlight'}
        >
          {tile.isPinned ? (
            <>
              <PinOff className="h-3 w-3" /> Unpin
            </>
          ) : (
            <>
              <Pin className="h-3 w-3" /> Pin
            </>
          )}
        </button>
      )}
    </div>
  )
}

// ── Tile overlay (name badge + badges) ────────────────────────────────────────

function TileOverlay({
  tile,
  size,
}: {
  tile: Tile
  size: 'small' | 'normal' | 'large'
}) {
  const textSize = size === 'small' ? 'text-[10px]' : 'text-xs'

  return (
    <>
      {/* Bottom-left: name + mute indicator */}
      <div className="absolute bottom-2 left-2 flex items-center gap-1.5">
        <div
          className={`flex items-center gap-1 rounded-md bg-black/60 px-1.5 py-0.5 text-white backdrop-blur-sm ${textSize}`}
        >
          {tile.isAudioMuted && (
            <MicOff className="h-3 w-3 shrink-0 text-red-400" />
          )}
          <span className="max-w-[100px] truncate">{tile.displayName}</span>
          {tile.isLocal && (
            <span className="text-white/50">(you)</span>
          )}
        </div>

        {/* Pin badge */}
        {tile.isPinned && size !== 'small' && (
          <div className="flex items-center gap-0.5 rounded-md bg-yellow-500/80 px-1.5 py-0.5 text-[10px] font-semibold text-black backdrop-blur-sm">
            <Pin className="h-2.5 w-2.5" />
          </div>
        )}
      </div>

      {/* Top-right: connection quality */}
      {tile.connectionQuality !== null && (
        <div className="absolute right-2 top-2">
          <ConnectionQualityBadge quality={tile.connectionQuality} />
        </div>
      )}

      {/* Top-left: raised hand */}
      {tile.raisedHand && (
        <div className="absolute left-2 top-2">
          <RaiseHandIndicator visible />
        </div>
      )}
    </>
  )
}

