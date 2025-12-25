import { useEffect, useMemo, useState, useCallback, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { ControlBar } from '@/components/ControlBar'
import { JoinDialog } from '@/components/JoinDialog'
import { VideoGrid } from '@/components/VideoGrid'
import { useJitsiStore } from '@/jitsi/store'
import { getBackendSafeRoomName } from '@/lib/room'

export default function App() {
  const { roomName: urlRoom } = useParams<{ roomName?: string }>()
  const navigate = useNavigate()

  const status = useJitsiStore((s) => s.connectionStatus)
  const error = useJitsiStore((s) => s.error)
  const localTracks = useJitsiStore((s) => s.localTracks)
  const remoteParticipants = useJitsiStore((s) => s.remoteParticipants)
  const { connect, joinRoom, leaveRoom, toggleAudio, toggleVideo, disconnect } = useJitsiStore(
    (s) => s.actions
  )

  const [joined, setJoined] = useState(false)
  const [currentRoom, setCurrentRoom] = useState<string | undefined>()
  const autoJoinedRef = useRef(false)

  useEffect(() => {
    connect()
    return () => disconnect()
  }, [connect, disconnect])

  // Auto-join from URL path when connected
  const safeUrlRoom = useMemo(() => getBackendSafeRoomName(urlRoom), [urlRoom])

  useEffect(() => {
    if (status === 'connected' && safeUrlRoom && !autoJoinedRef.current) {
      autoJoinedRef.current = true
      // Wrap in microtask so it doesn't trigger cascading renders during effect
      queueMicrotask(() => {
        joinRoom(safeUrlRoom)
        setCurrentRoom(safeUrlRoom)
        setJoined(true)
      })
    }
  }, [status, safeUrlRoom, joinRoom])

  // Show dialog only when connected and no room in URL and not yet joined
  const showJoin = useMemo(
    () => status === 'connected' && !joined && !urlRoom,
    [status, joined, urlRoom]
  )

  const handleJoin = useCallback(
    (room: string) => {
      const safeRoom = getBackendSafeRoomName(room)
      if (!safeRoom) return
      navigate(`/${safeRoom}`, { replace: true })
      joinRoom(safeRoom)
      setCurrentRoom(safeRoom)
      setJoined(true)
    },
    [navigate, joinRoom]
  )

  const handleHangup = useCallback(() => {
    leaveRoom()
    setJoined(false)
    setCurrentRoom(undefined)
    navigate('/', { replace: true })
  }, [leaveRoom, navigate])

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between border-b bg-background/70 px-4 py-3 backdrop-blur">
        <div className="font-semibold">
          Jitsi Clone{currentRoom ? ` — ${decodeURIComponent(currentRoom)}` : ''}
        </div>
        <div className="text-sm text-muted-foreground">
          Status: <span className="font-medium text-foreground">{status}</span>
        </div>
      </header>

      {error ? (
        <div className="border-b bg-destructive/10 px-4 py-2 text-sm text-destructive">{error}</div>
      ) : null}

      <main className="min-h-0 flex-1">
        <VideoGrid localTracks={localTracks} remoteParticipants={remoteParticipants} />
      </main>

      <ControlBar
        disabled={!joined}
        onToggleAudio={toggleAudio}
        onToggleVideo={toggleVideo}
        onHangup={handleHangup}
      />

      <JoinDialog open={showJoin} onJoin={handleJoin} />
    </div>
  )
}
