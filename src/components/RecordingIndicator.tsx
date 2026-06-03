/** Pulsing red dot shown in the room header when recording is active. */

import { cn } from '@/lib/utils'

interface Props {
  active: boolean
  className?: string
}

export function RecordingIndicator({ active, className }: Props) {
  if (!active) return null
  return (
    <div
      className={cn(
        'flex items-center gap-1.5 rounded-full bg-red-600/90 px-2.5 py-1 text-xs font-semibold text-white shadow',
        className,
      )}
    >
      <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
      REC
    </div>
  )
}
