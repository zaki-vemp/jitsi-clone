import { VideoOff, User } from 'lucide-react'
import { AudioLevelRing } from './AudioLevelRing'

type Props = {
  displayName?: string
  isVideoMuted?: boolean
  /** Audio level 0–1 – drives a pulsing ring around the avatar */
  audioLevel?: number
  className?: string
}

function getInitials(name?: string): string {
  if (!name) return ''
  const parts = name.trim().split(/\s+/)
  if (parts.length === 1) {
    return parts[0].substring(0, 2).toUpperCase()
  }
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

function getAvatarColor(name?: string): string {
  if (!name) return 'bg-slate-600'
  let hash = 0
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash)
  }
  const colors = [
    'bg-blue-600',
    'bg-green-600',
    'bg-purple-600',
    'bg-pink-600',
    'bg-indigo-600',
    'bg-teal-600',
    'bg-orange-600',
    'bg-cyan-600',
  ]
  return colors[Math.abs(hash) % colors.length]
}

export function ParticipantAvatar({
  displayName,
  isVideoMuted,
  audioLevel = 0,
  className = '',
}: Props) {
  const initials = getInitials(displayName)
  const bgColor = getAvatarColor(displayName)

  return (
    <div
      className={`flex h-full w-full flex-col items-center justify-center gap-3 bg-slate-800 ${className}`}
    >
      {/* Avatar circle with audio-level ring */}
      <AudioLevelRing level={audioLevel} active={audioLevel > 0.05}>
        <div
          className={`flex h-24 w-24 items-center justify-center rounded-full ${bgColor} text-3xl font-semibold text-white shadow-lg`}
        >
          {initials || <User className="h-12 w-12" />}
        </div>
      </AudioLevelRing>

      {/* Name and muted indicator */}
      <div className="flex flex-col items-center gap-1">
        {displayName && (
          <span className="text-sm font-medium text-white">{displayName}</span>
        )}
        {isVideoMuted && (
          <div className="flex items-center gap-1 text-xs text-slate-400">
            <VideoOff className="h-3 w-3" />
            <span>Camera off</span>
          </div>
        )}
      </div>
    </div>
  )
}

