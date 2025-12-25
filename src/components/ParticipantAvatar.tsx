import { VideoOff, User } from 'lucide-react'

type Props = {
  displayName?: string
  isVideoMuted?: boolean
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
  // Simple hash to pick a color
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

export function ParticipantAvatar({ displayName, isVideoMuted, className = '' }: Props) {
  const initials = getInitials(displayName)
  const bgColor = getAvatarColor(displayName)

  return (
    <div
      className={`flex h-full w-full flex-col items-center justify-center gap-3 bg-slate-800 ${className}`}
    >
      {/* Avatar circle */}
      <div
        className={`flex h-24 w-24 items-center justify-center rounded-full ${bgColor} text-3xl font-semibold text-white shadow-lg`}
      >
        {initials || <User className="h-12 w-12" />}
      </div>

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
