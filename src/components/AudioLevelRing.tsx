/**
 * AudioLevelRing – pulsing ring around an avatar driven by audioLevel (0–1).
 * Wraps its children and overlays the ring as a pseudo-element via inline style.
 */

import { cn } from '@/lib/utils'

interface Props {
  level: number // 0–1
  active: boolean // only animate when not muted
  className?: string
  children: React.ReactNode
}

export function AudioLevelRing({ level, active, className, children }: Props) {
  // Scale ring width 0 → 8px based on level
  const ringSize = active ? Math.round(level * 8) : 0
  const opacity = active && level > 0.05 ? 0.85 : 0

  return (
    <div
      className={cn('relative inline-flex', className)}
      style={{
        boxShadow:
          ringSize > 0
            ? `0 0 0 ${ringSize}px rgba(74,222,128,${opacity})`
            : undefined,
        borderRadius: '9999px',
        transition: 'box-shadow 80ms linear',
      }}
    >
      {children}
    </div>
  )
}
