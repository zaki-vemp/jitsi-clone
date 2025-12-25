import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { getBackendSafeRoomName } from '@/lib/room'

export default function JoinPage() {
  const navigate = useNavigate()
  const [roomName, setRoomName] = useState('')

  const handleJoin = () => {
    const safeRoom = getBackendSafeRoomName(roomName.trim())
    if (!safeRoom) return
    navigate(`/${safeRoom}`)
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-900 to-slate-800">
      <div className="w-full max-w-md rounded-xl border bg-card p-8 shadow-2xl">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold text-foreground">Jitsi Clone</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Enter a room name to start or join a video call
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            handleJoin()
          }}
          className="space-y-4"
        >
          <div className="space-y-2">
            <Label htmlFor="room">Room Name</Label>
            <Input
              id="room"
              placeholder="e.g. my-meeting"
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              autoFocus
            />
          </div>

          <Button type="submit" className="w-full" disabled={!roomName.trim()}>
            Join Room
          </Button>
        </form>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          Connects to the public Jitsi test infrastructure (alpha.jitsi.net)
        </p>
      </div>
    </div>
  )
}
