/** Small raised-hand badge shown on participant tiles. */

import { cn } from '@/lib/utils'

interface Props {
  visible: boolean
  className?: string
}

export function RaiseHandIndicator({ visible, className }: Props) {
  if (!visible) return null
  return (
    <div
      className={cn(
        'flex h-6 w-6 items-center justify-center rounded-full bg-yellow-400/90 text-sm shadow',
        className,
      )}
      title="Hand raised"
    >
      ✋
    </div>
  )
}
