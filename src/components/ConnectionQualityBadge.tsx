/** Renders a 4-bar signal-strength indicator for a participant tile. */

import { cn } from '@/lib/utils'

interface Props {
  quality: number | null // 0–100
  className?: string
}

export function ConnectionQualityBadge({ quality, className }: Props) {
  if (quality === null) return null

  // Map 0–100 to 0–4 bars
  const bars = quality >= 80 ? 4 : quality >= 60 ? 3 : quality >= 30 ? 2 : quality > 0 ? 1 : 0

  const barColor =
    bars >= 3 ? 'bg-green-500' : bars === 2 ? 'bg-yellow-500' : 'bg-red-500'

  return (
    <div
      className={cn('flex items-end gap-[2px]', className)}
      title={`Connection quality: ${quality}%`}
      aria-label={`Signal ${bars} out of 4`}
    >
      {[1, 2, 3, 4].map((b) => (
        <div
          key={b}
          className={cn(
            'w-[3px] rounded-sm transition-colors',
            b <= bars ? barColor : 'bg-white/20',
          )}
          style={{ height: `${4 + b * 3}px` }}
        />
      ))}
    </div>
  )
}
