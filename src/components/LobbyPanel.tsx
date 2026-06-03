/**
 * LobbyPanel  –  sticky banner at the top of the room showing who is
 * waiting in the lobby. Each entry has Admit / Deny buttons.
 * Only visible to moderators when lobbyUsers.length > 0.
 */

import { UserCheck, UserX } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useJitsiStore } from '@/jitsi/store'

export function LobbyPanel() {
  const isModerator = useJitsiStore((s) => s.isModerator)
  const lobbyUsers = useJitsiStore((s) => s.lobbyUsers)
  const approve = useJitsiStore((s) => s.actions.approveFromLobby)
  const deny = useJitsiStore((s) => s.actions.denyFromLobby)

  if (!isModerator || lobbyUsers.length === 0) return null

  return (
    <div className="w-full rounded-xl border border-yellow-500/30 bg-yellow-950/30 px-4 py-3 backdrop-blur">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-yellow-400">
        Waiting in lobby ({lobbyUsers.length})
      </p>
      <div className="flex flex-col gap-2">
        {lobbyUsers.map((user) => (
          <div
            key={user.id}
            className="flex items-center justify-between gap-3 rounded-lg bg-black/20 px-3 py-2"
          >
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-yellow-500/20 text-xs font-semibold text-yellow-300">
                {(user.displayName || user.id)[0].toUpperCase()}
              </div>
              <span className="text-sm font-medium text-foreground">
                {user.displayName || user.id}
              </span>
            </div>

            <div className="flex shrink-0 gap-2">
              <Button
                size="sm"
                variant="outline"
                className="h-7 gap-1.5 border-green-500/40 text-green-400 hover:bg-green-500/10 text-xs"
                onClick={() => approve(user.id)}
              >
                <UserCheck className="h-3.5 w-3.5" />
                Admit
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-7 gap-1.5 border-red-500/40 text-red-400 hover:bg-red-500/10 text-xs"
                onClick={() => deny(user.id)}
              >
                <UserX className="h-3.5 w-3.5" />
                Deny
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
