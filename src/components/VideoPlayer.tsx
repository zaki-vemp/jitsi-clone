import { useEffect, useRef } from 'react'
import { ParticipantAvatar } from './ParticipantAvatar'

type TrackLike = {
  attach?: (el: HTMLElement) => void
  detach?: (el: HTMLElement) => void
  getType?: () => 'audio' | 'video'
  isMuted?: () => boolean
}

type Props = {
  track?: unknown
  className?: string
  muted?: boolean
  displayName?: string
  showAvatar?: boolean
  isVideoMuted?: boolean
}

export function VideoPlayer({ 
  track, 
  className, 
  muted, 
  displayName,
  showAvatar,
  isVideoMuted 
}: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)

  useEffect(() => {
    const t = track as TrackLike | undefined
    if (!t?.attach) return

    const kind = t.getType?.() ?? 'video'
    const el = kind === 'audio' ? audioRef.current : videoRef.current
    if (!el) return

    t.attach(el)

    return () => {
      try {
        t.detach?.(el)
      } catch {
        // ignore
      }
    }
  }, [track])

  const t = track as TrackLike | undefined
  const kind = t?.getType?.() ?? 'video'
  const trackIsMuted = t?.isMuted?.() ?? false

  // For audio tracks, just render hidden audio element
  if (kind === 'audio') {
    return <audio ref={audioRef} className={className} autoPlay muted={Boolean(muted)} />
  }

  // For video tracks, check if we should show avatar
  const shouldShowAvatar = showAvatar && (isVideoMuted || trackIsMuted || !track)

  if (shouldShowAvatar) {
    return (
      <ParticipantAvatar 
        displayName={displayName} 
        isVideoMuted={isVideoMuted || trackIsMuted}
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
