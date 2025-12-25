import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

type Props = {
  open: boolean
  onJoin: (roomName: string) => void
}

export function JoinDialog({ open, onJoin }: Props) {
  const [roomName, setRoomName] = useState('conference1')

  return (
    <Dialog open={open}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Join a room</DialogTitle>
          <DialogDescription>
            Connects to the public Jitsi test environment (alpha.jitsi.net).
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-2">
          <Label htmlFor="room">Room name</Label>
          <Input id="room" value={roomName} onChange={(e) => setRoomName(e.target.value)} />
        </div>

        <DialogFooter>
          <Button type="button" onClick={() => onJoin(roomName)} disabled={!roomName.trim()}>
            Join
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
