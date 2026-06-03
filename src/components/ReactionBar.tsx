/**
 * ReactionBar  —  emoji picker strip + floating reaction animations.
 *
 * Usage: render <FloatingReactions /> once in the room layout and
 *        conditionally render <ReactionBar /> above the control bar.
 */

import { useJitsiStore } from '@/jitsi/store'

const EMOJIS = ['👍', '❤️', '😂', '😮', '👏', '🎉', '✋', '🔥', '😢', '🤔']

// ── Picker ───────────────────────────────────────────────────────────────────

interface ReactionBarProps {
  onClose?: () => void
}

export function ReactionBar({ onClose }: ReactionBarProps) {
  const sendReaction = useJitsiStore((s) => s.actions.sendReaction)

  return (
    <div className="flex flex-wrap gap-2 rounded-xl border border-border bg-card/90 p-3 shadow-xl backdrop-blur">
      {EMOJIS.map((emoji) => (
        <button
          key={emoji}
          type="button"
          className="flex h-9 w-9 items-center justify-center rounded-lg text-lg transition-transform hover:scale-125 active:scale-95"
          onClick={() => {
            sendReaction(emoji)
            onClose?.()
          }}
          title={emoji}
        >
          {emoji}
        </button>
      ))}
    </div>
  )
}

// ── Floating reactions overlay ───────────────────────────────────────────────

export function FloatingReactions() {
  const reactions = useJitsiStore((s) => s.floatingReactions)

  if (reactions.length === 0) return null

  return (
    <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
      {reactions.map((r) => (
        <div
          key={r.id}
          className="absolute bottom-24 animate-float-up"
          style={{
            left: `${10 + Math.random() * 80}%`,
          }}
        >
          <span className="text-3xl drop-shadow-lg">{r.emoji}</span>
        </div>
      ))}
    </div>
  )
}
