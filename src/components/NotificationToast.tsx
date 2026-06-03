/** Auto-dismissing notification toasts rendered as a stack at the top-right. */

import { X, Info, AlertCircle, AlertTriangle, CheckCircle2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useJitsiStore } from '@/jitsi/store'
import type { AppNotification } from '@/jitsi/types'

const iconMap = {
  info: Info,
  warning: AlertTriangle,
  error: AlertCircle,
  success: CheckCircle2,
} as const

const colorMap = {
  info: 'border-blue-500/40 bg-blue-950/80 text-blue-200',
  warning: 'border-yellow-500/40 bg-yellow-950/80 text-yellow-200',
  error: 'border-red-500/40 bg-red-950/80 text-red-200',
  success: 'border-green-500/40 bg-green-950/80 text-green-200',
} as const

function Toast({ note }: { note: AppNotification }) {
  const dismiss = useJitsiStore((s) => s.actions.dismissNotification)
  const Icon = iconMap[note.kind]

  return (
    <div
      className={cn(
        'flex w-80 items-start gap-3 rounded-lg border p-3.5 shadow-xl backdrop-blur-sm',
        colorMap[note.kind],
      )}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <p className="flex-1 text-sm leading-snug">{note.message}</p>
      <button
        type="button"
        className="shrink-0 opacity-60 hover:opacity-100"
        onClick={() => dismiss(note.id)}
        aria-label="Dismiss"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  )
}

export function NotificationToast() {
  const notifications = useJitsiStore((s) => s.notifications)

  if (notifications.length === 0) return null

  return (
    <div className="pointer-events-auto fixed right-4 top-4 z-50 flex flex-col gap-2">
      {notifications.map((n) => (
        <Toast key={n.id} note={n} />
      ))}
    </div>
  )
}
