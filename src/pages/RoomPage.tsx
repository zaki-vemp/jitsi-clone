import { useEffect, useCallback, useRef, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { ControlBar, type ViewMode } from '@/components/ControlBar'
import { VideoGrid } from '@/components/VideoGrid'
import { useJitsiStore } from '@/jitsi/store'
import { getBackendSafeRoomName } from '@/lib/room'

export default function RoomPage() {
  const { roomName: urlRoom } = useParams<{ roomName: string }>()
  const navigate = useNavigate()
  const [viewMode, setViewMode] = useState<ViewMode>('tile')

  const status = useJitsiStore((s) => s.connectionStatus)
  const error = useJitsiStore((s) => s.error)
  const localTracks = useJitsiStore((s) => s.localTracks)
  const screenShareTrack = useJitsiStore((s) => s.screenShareTrack)
  const remoteParticipants = useJitsiStore((s) => s.remoteParticipants)
  const isAudioMuted = useJitsiStore((s) => s.isAudioMuted)
  const isVideoMuted = useJitsiStore((s) => s.isVideoMuted)
  const isScreenSharing = useJitsiStore((s) => s.isScreenSharing)
  const { connect, joinRoom, leaveRoom, toggleAudio, toggleVideo, toggleScreenShare, disconnect } = useJitsiStore(
    (s) => s.actions
  )

  const joinedRef = useRef(false)

  // Connect on mount
  useEffect(() => {
    connect()
    return () => {
      leaveRoom()
      disconnect()
    }
  }, [connect, disconnect, leaveRoom])

  // Join room once connected
  useEffect(() => {
    const safeRoom = getBackendSafeRoomName(urlRoom)
    if (status === 'connected' && safeRoom && !joinedRef.current) {
      joinedRef.current = true
      joinRoom(safeRoom)
    }
  }, [status, urlRoom, joinRoom])

  const handleHangup = useCallback(() => {
    leaveRoom()
    joinedRef.current = false
    navigate('/', { replace: true })
  }, [leaveRoom, navigate])

  const safeRoom = getBackendSafeRoomName(urlRoom) ?? urlRoom

  return (
    <div className="flex h-full flex-col bg-slate-900">
      <header className="flex items-center justify-between border-b border-slate-700 bg-slate-800/70 px-4 py-3 backdrop-blur">
        <div className="font-semibold text-white">
          Room: {safeRoom ? decodeURIComponent(safeRoom) : '...'}
        </div>
        <div className="text-sm text-slate-400">
          Status:{' '}
          <span
            className={
              status === 'connected'
                ? 'text-green-400'
                : status === 'connecting'
                  ? 'text-yellow-400'
                  : 'text-red-400'
            }
          >
            {status}
          </span>
        </div>
      </header>

      {error ? (
        <div className="border-b border-red-800 bg-red-900/30 px-4 py-2 text-sm text-red-300">
          {error}
        </div>
      ) : null}

      <main className="min-h-0 flex-1">
        <VideoGrid 
          localTracks={localTracks} 
          screenShareTrack={screenShareTrack}
          remoteParticipants={remoteParticipants}
          viewMode={viewMode}
          isVideoMuted={isVideoMuted}
          isAudioMuted={isAudioMuted}
        />
      </main>

      <ControlBar
        isAudioMuted={isAudioMuted}
        isVideoMuted={isVideoMuted}
        isScreenSharing={isScreenSharing}
        viewMode={viewMode}
        onToggleAudio={toggleAudio}
        onToggleVideo={toggleVideo}
        onToggleScreenShare={toggleScreenShare}
        onToggleViewMode={() => setViewMode((prev) => prev === 'tile' ? 'spotlight' : 'tile')}
        onHangup={handleHangup}
      />
    </div>
  )
}
