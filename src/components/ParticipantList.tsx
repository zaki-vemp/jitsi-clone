/**
 * ParticipantList  –  slide-in panel listing all conference participants.
 * Moderators see a context menu: mute, kick, promote.
 */

import { useState } from 'react'
import { X, MoreVertical, MicOff, UserX, Shield } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useJitsiStore, selectParticipantList } from '@/jitsi/store'

export function ParticipantList() {
  const isOpen = useJitsiStore((s) => s.isParticipantListOpen)
  const toggle = useJitsiStore((s) => s.actions.toggleParticipantList)
  const isModerator = useJitsiStore((s) => s.isModerator)
  const participants = useJitsiStore(selectParticipantList)
  const preJoinConfig = useJitsiStore((s) => s.preJoinConfig)
  const muteRemote = useJitsiStore((s) => s.actions.muteRemoteParticipant)
  const kick = useJitsiStore((s) => s.actions.kickParticipant)
  const grant = useJitsiStore((s) => s.actions.grantModerator)
  const localParticipantId = useJitsiStore((s) => s.localParticipantId)

  const [activeMenu, setActiveMenu] = useState<string | null>(null)

  const totalCount = participants.length + 1 // +1 for self

  return (
    <div
      className={cn(
        'fixed right-0 top-0 z-30 flex h-full w-72 flex-col border-l border-border/50 bg-background/95 shadow-2xl backdrop-blur-md transition-transform duration-300',
        isOpen ? 'translate-x-0' : 'translate-x-full',
      )}
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border/50 px-4 py-3">
        <h2 className="text-sm font-semibold text-foreground">
          Participants ({totalCount})
        </h2>
        <button
          type="button"
          onClick={toggle}
          className="rounded-md p-1 text-muted-foreground hover:bg-accent"
          aria-label="Close panel"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto divide-y divide-border/30">
        {/* Self */}
        <div className="flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/20 text-sm font-semibold text-primary">
              {(preJoinConfig.displayName || 'Me')[0].toUpperCase()}
            </div>
            <div>
              <p className="text-sm font-medium text-foreground">
                {preJoinConfig.displayName || 'Me'}
                <span className="ml-1.5 text-xs text-muted-foreground">(you)</span>
              </p>
            </div>
          </div>
        </div>

        {/* Remote participants */}
        {participants.map((p) => (
          <div
            key={p.id}
            className="relative flex items-center justify-between px-4 py-3"
          >
            <div className="flex items-center gap-2.5">
              <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-semibold text-muted-foreground">
                {(p.displayName || p.id)[0].toUpperCase()}
                {p.dominantSpeaker && (
                  <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-green-500 ring-2 ring-background" />
                )}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">
                  {p.displayName || p.id}
                </p>
                <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  {p.isModerator && (
                    <span className="flex items-center gap-0.5 text-yellow-500">
                      <Shield className="h-3 w-3" />
                      Mod
                    </span>
                  )}
                  {p.isAudioMuted && <MicOff className="h-3 w-3" />}
                  {p.raisedHand && <span>✋</span>}
                </div>
              </div>
            </div>

            {/* Moderator context menu */}
            {isModerator && p.id !== localParticipantId && (
              <div className="relative">
                <button
                  type="button"
                  className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                  onClick={() => setActiveMenu(activeMenu === p.id ? null : p.id)}
                  aria-label="Participant actions"
                >
                  <MoreVertical className="h-4 w-4" />
                </button>

                {activeMenu === p.id && (
                  <div className="absolute right-0 top-8 z-10 min-w-[140px] rounded-lg border border-border bg-popover py-1 shadow-xl">
                    <button
                      type="button"
                      className="flex w-full items-center gap-2 px-3 py-2 text-sm hover:bg-accent"
                      onClick={() => {
                        muteRemote(p.id)
                        setActiveMenu(null)
                      }}
                    >
                      <MicOff className="h-4 w-4" /> Mute
                    </button>
                    <button
                      type="button"
                      className="flex w-full items-center gap-2 px-3 py-2 text-sm hover:bg-accent"
                      onClick={() => {
                        grant(p.id)
                        setActiveMenu(null)
                      }}
                    >
                      <Shield className="h-4 w-4" /> Make moderator
                    </button>
                    <button
                      type="button"
                      className="flex w-full items-center gap-2 px-3 py-2 text-sm text-destructive hover:bg-accent"
                      onClick={() => {
                        kick(p.id)
                        setActiveMenu(null)
                      }}
                    >
                      <UserX className="h-4 w-4" /> Remove
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
