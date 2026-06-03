import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { getBackendSafeRoomName } from '@/lib/room'
import { Video } from 'lucide-react'

export default function JoinPage() {
  const navigate = useNavigate()
  const [roomName, setRoomName] = useState('')

  const handleJoin = () => {
    const safeRoom = getBackendSafeRoomName(roomName.trim())
    if (!safeRoom) return
    // Route through PreJoin to let user pick devices before entering
    navigate(`/prejoin/${safeRoom}`)
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-950 via-slate-900 to-slate-800">
      <div className="w-full max-w-md rounded-2xl border border-border/40 bg-card/80 p-10 shadow-2xl backdrop-blur-sm">
        {/* Logo / header */}
        <div className="mb-8 flex flex-col items-center gap-3">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/20">
            <Video className="h-7 w-7" />
          </div>
          <div className="text-center">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              JitsiClone
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              High-quality video meetings for everyone
            </p>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            handleJoin()
          }}
          className="space-y-5"
        >
          <div className="space-y-2">
            <Label htmlFor="room" className="text-sm font-medium">
              Meeting room
            </Label>
            <Input
              id="room"
              placeholder="Enter room name…"
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              autoFocus
              autoComplete="off"
              className="h-11"
            />
          </div>

          <Button
            type="submit"
            className="h-11 w-full text-sm font-semibold"
            disabled={!roomName.trim()}
          >
            Continue&nbsp;→
          </Button>
        </form>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          Uses the public Jitsi infrastructure (meet.jit.si) by default.
          <br />
          You can change the server on the next screen.
        </p>
      </div>
    </div>
  )
}

