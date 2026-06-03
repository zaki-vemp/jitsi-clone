/**
 * RoomPage  –  /:roomName
 *
 * Orchestrates the full conference experience:
 *  • Owns the connection/room lifecycle (connectAndJoin → leaveRoom)
 *  • Renders VideoGrid, ControlBar, slide-in panels, overlays, toasts
 *  • Redirects to /prejoin/:roomName if the user arrived here directly
 *    (i.e. without going through PreJoinPage first)
 */

import { useEffect, useCallback, useRef, useState } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import { Loader2, Lock } from 'lucide-react'

import { ControlBar, type ViewMode } from '@/components/ControlBar'
import { VideoGrid } from '@/components/VideoGrid'
import { ChatPanel } from '@/components/ChatPanel'
import { ParticipantList } from '@/components/ParticipantList'
import { LobbyPanel } from '@/components/LobbyPanel'
import { SettingsModal } from '@/components/SettingsModal'
import { NotificationToast } from '@/components/NotificationToast'
import { ReconnectingOverlay } from '@/components/ReconnectingOverlay'
import { RecordingIndicator } from '@/components/RecordingIndicator'
import { FloatingReactions } from '@/components/ReactionBar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

import { useJitsiStore, selectParticipantList } from '@/jitsi/store'
import { getBackendSafeRoomName } from '@/lib/room'

export default function RoomPage() {
  const { roomName: urlRoom } = useParams<{ roomName: string }>()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const [viewMode, setViewMode] = useState<ViewMode>('tile')

  // ── Store selectors ─────────────────────────────────────────
  const status = useJitsiStore((s) => s.connectionStatus)
  const error = useJitsiStore((s) => s.error)
  const authFailure = useJitsiStore((s) => s.authFailure)
  const localTracks = useJitsiStore((s) => s.localTracks)
  const screenShareTrack = useJitsiStore((s) => s.screenShareTrack)
  const remoteParticipants = useJitsiStore((s) => s.remoteParticipants)
  const dominantSpeakerId = useJitsiStore((s) => s.dominantSpeakerId)
  const pinnedParticipantId = useJitsiStore((s) => s.pinnedParticipantId)
  const isAudioMuted = useJitsiStore((s) => s.isAudioMuted)
  const isVideoMuted = useJitsiStore((s) => s.isVideoMuted)
  const selfViewEnabled = useJitsiStore((s) => s.selfViewEnabled)
  const isConnectionInterrupted = useJitsiStore((s) => s.isConnectionInterrupted)
  const recordingStatus = useJitsiStore((s) => s.recordingStatus)
  const preJoinConfig = useJitsiStore((s) => s.preJoinConfig)
  const conferenceSubject = useJitsiStore((s) => s.conferenceSubject)
  const participants = useJitsiStore(selectParticipantList)

  const connectAndJoin = useJitsiStore((s) => s.actions.connectAndJoin)
  const leaveRoom = useJitsiStore((s) => s.actions.leaveRoom)
  const fetchDevices = useJitsiStore((s) => s.actions.fetchDevices)
  const setPinnedParticipant = useJitsiStore((s) => s.actions.setPinnedParticipant)
  const retryWithPassword = useJitsiStore((s) => s.actions.retryWithPassword)

  const joinedRef = useRef(false)
  const [passwordInput, setPasswordInput] = useState('')
  const [retrying, setRetrying] = useState(false)

  const safeRoom = getBackendSafeRoomName(urlRoom) ?? urlRoom ?? ''

  // Whether the user came through PreJoinPage (has a display name set)
  const hasPreJoinConfig = !!preJoinConfig.displayName

  // ── Guard: always redirect to pre-join if user hasn't configured yet ──
  useEffect(() => {
    if (!hasPreJoinConfig && safeRoom && status === 'idle') {
      // Preserve any query params (mt, pcode, etc.) when redirecting
      const qs = searchParams.toString()
      navigate(`/prejoin/${safeRoom}${qs ? `?${qs}` : ''}`, { replace: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const readyToConnect = hasPreJoinConfig

  // ── Retry handler: PASSWORD_REQUIRED prompt ─────────────────
  const handleRetryWithPassword = useCallback(async () => {
    if (!passwordInput.trim()) return
    setRetrying(true)
    try {
      await retryWithPassword(passwordInput.trim())
    } finally {
      setRetrying(false)
    }
  }, [passwordInput, retryWithPassword])

  // ── Connect + join on mount ─────────────────────────────────
  useEffect(() => {
    if (!readyToConnect) return
    // Wait for preJoinConfig to be populated (especially when JWT triggers setPreJoinConfig)
    if (!preJoinConfig.displayName) return
    if (!safeRoom || joinedRef.current) return
    joinedRef.current = true

    void fetchDevices()
    void connectAndJoin(safeRoom)

    return () => {
      void leaveRoom()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [safeRoom, readyToConnect, preJoinConfig.displayName])

  // ── Pin participant ──────────────────────────────────────────
  const handlePinParticipant = useCallback(
    (id: string | null) => {
      setPinnedParticipant(id)
      // Auto-switch to spotlight when pinning, back to tile when unpinning
      if (id) setViewMode('spotlight')
    },
    [setPinnedParticipant]
  )

  // ── Hangup ───────────────────────────────────────────────────
  const handleHangup = useCallback(async () => {
    await leaveRoom()
    joinedRef.current = false
    navigate('/', { replace: true })
  }, [leaveRoom, navigate])

  // ── Derived ──────────────────────────────────────────────────
  const roomLabel =
    conferenceSubject || (safeRoom ? decodeURIComponent(safeRoom) : '…')

  const isJoining =
    status === 'connecting' || status === 'joining'

  const isJoined = status === 'joined'

  // ─────────────────────────────────────────────────────────────

  return (
    <div className="flex h-svh flex-col bg-slate-950 text-foreground">
      {/* ── Header ─────────────────────────────────────────────── */}
      <header className="z-20 flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-slate-900/80 px-4 py-2.5 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <div className="text-sm font-semibold text-white">{roomLabel}</div>
          {isJoined && (
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-white/60">
              {participants.length + 1} in call
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          <RecordingIndicator active={recordingStatus === 'on'} />

          <span
            className={`text-xs font-medium ${
              isJoined
                ? 'text-green-400'
                : isJoining
                ? 'text-yellow-400'
                : 'text-red-400'
            }`}
          >
            {status}
          </span>
        </div>
      </header>

      {/* ── Error banner (non-auth errors) ─────────────────── */}
      {error && !authFailure && (
        <div className="shrink-0 border-b border-red-800/50 bg-red-950/40 px-4 py-2 text-sm text-red-300">
          {error}
        </div>
      )}

      {/* ── Lobby panel (moderator) ────────────────────────────── */}
      <div className="shrink-0 px-3 pt-3 empty:hidden">
        <LobbyPanel />
      </div>

      {/* ── Main video area ────────────────────────────────────── */}
      <main className="relative min-h-0 flex-1">
        {/* Password Required prompt — shown when CONFERENCE_FAILED / PASSWORD_REQUIRED fires */}
        {authFailure && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/95">
            <div className="mx-4 w-full max-w-md rounded-2xl border border-slate-700/60 bg-slate-900 p-8 shadow-2xl">
              <div className="mb-6 flex flex-col items-center gap-3 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-amber-500/10">
                  <Lock className="h-7 w-7 text-amber-400" />
                </div>
                <h2 className="text-lg font-semibold text-white">
                  Password Required
                </h2>
                <p className="text-sm text-slate-400">
                  This meeting is password-protected. Enter the room password to join.
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  void handleRetryWithPassword()
                }}
                className="space-y-4"
              >
                <div className="relative">
                  <Lock className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <Input
                    type="password"
                    placeholder="Enter meeting password"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    autoFocus
                    className="h-11 border-slate-600 bg-slate-800 pl-10 text-white placeholder:text-slate-500 focus:border-blue-500 focus:ring-blue-500/30"
                  />
                </div>

                <Button
                  type="submit"
                  disabled={!passwordInput.trim() || retrying}
                  className="h-11 w-full bg-blue-600 font-medium text-white hover:bg-blue-500 disabled:opacity-50"
                >
                  {retrying ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Joining…
                    </>
                  ) : (
                    'Join'
                  )}
                </Button>

                <button
                  type="button"
                  className="w-full text-center text-sm text-slate-500 hover:text-slate-300"
                  onClick={() => void handleHangup()}
                >
                  Cancel and leave
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Connecting / joining spinner */}
        {isJoining && !authFailure && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-slate-950">
            <Loader2 className="h-10 w-10 animate-spin text-blue-400" />
            <div className="text-center">
              <p className="text-sm font-medium text-white">
                {status === 'connecting' ? 'Connecting…' : 'Joining room…'}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {roomLabel}
              </p>
            </div>
          </div>
        )}

        {(isJoined || isConnectionInterrupted) && (
          <VideoGrid
            localTracks={localTracks}
            screenShareTrack={screenShareTrack}
            remoteParticipants={remoteParticipants}
            dominantSpeakerId={dominantSpeakerId}
            pinnedParticipantId={pinnedParticipantId}
            viewMode={viewMode}
            isVideoMuted={isVideoMuted}
            isAudioMuted={isAudioMuted}
            selfViewEnabled={selfViewEnabled}
            localDisplayName={preJoinConfig.displayName}
            onPinParticipant={handlePinParticipant}
          />
        )}
      </main>

      {/* ── Control bar ───────────────────────────────────────── */}
      <ControlBar
        viewMode={viewMode}
        onToggleViewMode={() =>
          setViewMode((v) => (v === 'tile' ? 'spotlight' : 'tile'))
        }
        onHangup={() => void handleHangup()}
      />

      {/* ── Slide-in panels ───────────────────────────────────── */}
      <ChatPanel />
      <ParticipantList />

      {/* ── Modals ────────────────────────────────────────────── */}
      <SettingsModal />

      {/* ── Overlays & toasts ─────────────────────────────────── */}
      <ReconnectingOverlay visible={isConnectionInterrupted} />
      <FloatingReactions />
      <NotificationToast />
    </div>
  )
}

