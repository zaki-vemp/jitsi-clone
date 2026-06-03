/** Full-screen overlay shown while the Jitsi connection is being restored. */

import { cn } from '@/lib/utils'
import { Loader2, WifiOff } from 'lucide-react'

interface Props {
  visible: boolean
  className?: string
}

export function ReconnectingOverlay({ visible, className }: Props) {
  if (!visible) return null

  return (
    <div
      className={cn(
        'fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-black/70 backdrop-blur-sm',
        className,
      )}
    >
      <div className="flex items-center gap-3 text-white">
        <WifiOff className="h-8 w-8 text-yellow-400" />
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
      <p className="text-base font-medium text-white">Reconnecting…</p>
      <p className="text-sm text-white/60">Your connection was interrupted. Please wait.</p>
    </div>
  )
}
