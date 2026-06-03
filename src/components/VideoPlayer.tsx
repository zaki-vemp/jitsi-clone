/**
 * VideoPlayer  –  attaches a lib-jitsi-meet track to a <video> or <audio> element.
 *
 * The attach/detach pattern is critical: lib-jitsi-meet manages the MediaStream
 * internally; you must call track.attach(el) and track.detach(el) rather than
 * setting srcObject directly.
 */

import { useEffect, useRef } from 'react'
import { ParticipantAvatar } from './ParticipantAvatar'
import type { TrackLike } from '@/jitsi/types'

type Props = {
  track?: TrackLike
  /** Pass true for the local audio track to avoid echo */
  muted?: boolean
  className?: string
  displayName?: string
  /** Fall back to avatar when no video is available */
  showAvatar?: boolean
  isVideoMuted?: boolean
  /** Audio level 0–1; used only for visual ring on avatar */
  audioLevel?: number
}

export function VideoPlayer({
  track,
  muted,
  className,
  displayName,
  showAvatar,
  isVideoMuted,
  audioLevel = 0,
}: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)

  // Attach / detach the track whenever it changes
  useEffect(() => {
    if (!track?.attach) return

    const kind = track.getType?.() ?? 'video'
    const el = kind === 'audio' ? audioRef.current : videoRef.current
    if (!el) return

    track.attach(el as HTMLElement)

    return () => {
      try {
        track.detach?.(el as HTMLElement)
      } catch {
        /* ignore – track may already be disposed */
      }
    }
  }, [track])

  const kind = track?.getType?.() ?? 'video'
  const trackMuted = track?.isMuted?.() ?? false

  // ── Audio track ───────────────────────────────────────────────────────────

  if (kind === 'audio') {
    return (
      <audio
        ref={audioRef}
        className={className}
        autoPlay
        muted={Boolean(muted)}
      />
    )
  }

  // ── Video track ──────────────────────────────────────────────────────────

  const shouldShowAvatar =
    showAvatar && (isVideoMuted || trackMuted || !track)

  if (shouldShowAvatar) {
    return (
      <ParticipantAvatar
        displayName={displayName}
        isVideoMuted={isVideoMuted || trackMuted}
        audioLevel={audioLevel}
        className={className}
      />
    )
  }

  return (
    <video
      ref={videoRef}
      className={className}
      autoPlay
      playsInline
      muted={Boolean(muted)}
    />
  )
}

