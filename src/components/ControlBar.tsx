/**
 * ControlBar  –  bottom control strip for the room.
 *
 * Left cluster:   Mute · Video · Screen share
 * Centre cluster: Chat (badge) · Participants · Raise hand · Reactions · Settings
 * Right cluster:  View toggle · Leave
 */

import { useState } from 'react'
import { cn } from '@/lib/utils'
import {
  Mic, MicOff,
  Video, VideoOff,
  ScreenShare, ScreenShareOff,
  MessageSquare,
  Users,
  Hand,
  Smile,
  Settings,
  LayoutGrid, Focus,
  PhoneOff,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ReactionBar } from './ReactionBar'
import { useJitsiStore } from '@/jitsi/store'

export type ViewMode = 'tile' | 'spotlight'

type Props = {
  viewMode: ViewMode
  onToggleViewMode: () => void
  onHangup: () => void
}

/** Round icon button used throughout the control bar */
function CtrlBtn({
  onClick,
  active = false,
  danger = false,
  badge,
  title,
  children,
  className,
}: {
  onClick: () => void
  active?: boolean
  danger?: boolean
  badge?: number
  title: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className={cn(
        'relative flex h-11 w-11 items-center justify-center rounded-full transition-all duration-150',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        danger
          ? 'bg-red-600 text-white hover:bg-red-700'
          : active
          ? 'bg-primary text-primary-foreground'
          : 'bg-white/10 text-white hover:bg-white/20',
        className,
      )}
    >
      {children}
      {badge != null && badge > 0 && (
        <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[9px] font-bold text-white">
          {badge > 9 ? '9+' : badge}
        </span>
      )}
    </button>
  )
}

export function ControlBar({ viewMode, onToggleViewMode, onHangup }: Props) {
  const isAudioMuted = useJitsiStore((s) => s.isAudioMuted)
  const isVideoMuted = useJitsiStore((s) => s.isVideoMuted)
  const isScreenSharing = useJitsiStore((s) => s.isScreenSharing)
  const isChatOpen = useJitsiStore((s) => s.isChatOpen)
  const isParticipantListOpen = useJitsiStore((s) => s.isParticipantListOpen)
  const unreadCount = useJitsiStore((s) => s.unreadCount)
  const isSettingsOpen = useJitsiStore((s) => s.isSettingsOpen)

  const toggleAudio = useJitsiStore((s) => s.actions.toggleAudio)
  const toggleVideo = useJitsiStore((s) => s.actions.toggleVideo)
  const toggleScreenShare = useJitsiStore((s) => s.actions.toggleScreenShare)
  const toggleChat = useJitsiStore((s) => s.actions.toggleChat)
  const toggleParticipantList = useJitsiStore((s) => s.actions.toggleParticipantList)
  const toggleSettings = useJitsiStore((s) => s.actions.toggleSettings)
  const raiseHand = useJitsiStore((s) => s.actions.raiseHand)

  const [handRaised, setHandRaised] = useState(false)
  const [showReactions, setShowReactions] = useState(false)

  const handleRaiseHand = () => {
    const next = !handRaised
    setHandRaised(next)
    raiseHand(next)
  }

  return (
    <div className="relative flex items-center justify-between gap-2 border-t border-white/10 bg-slate-900/80 px-4 py-3 backdrop-blur-md">
      {/* ── Left: A/V + screen share ───────────────────────────────────────── */}
      <div className="flex items-center gap-2">
        <CtrlBtn
          title={isAudioMuted ? 'Unmute' : 'Mute'}
          onClick={() => void toggleAudio()}
          danger={isAudioMuted}
        >
          {isAudioMuted ? (
            <MicOff className="h-5 w-5" />
          ) : (
            <Mic className="h-5 w-5" />
          )}
        </CtrlBtn>

        <CtrlBtn
          title={isVideoMuted ? 'Start video' : 'Stop video'}
          onClick={() => void toggleVideo()}
          danger={isVideoMuted}
        >
          {isVideoMuted ? (
            <VideoOff className="h-5 w-5" />
          ) : (
            <Video className="h-5 w-5" />
          )}
        </CtrlBtn>

        <CtrlBtn
          title={isScreenSharing ? 'Stop sharing' : 'Share screen'}
          onClick={() => void toggleScreenShare()}
          active={isScreenSharing}
        >
          {isScreenSharing ? (
            <ScreenShareOff className="h-5 w-5" />
          ) : (
            <ScreenShare className="h-5 w-5" />
          )}
        </CtrlBtn>
      </div>

      {/* ── Centre: collaboration ──────────────────────────────────────────── */}
      <div className="flex items-center gap-2">
        <CtrlBtn
          title="Chat"
          onClick={toggleChat}
          active={isChatOpen}
          badge={unreadCount}
        >
          <MessageSquare className="h-5 w-5" />
        </CtrlBtn>

        <CtrlBtn
          title="Participants"
          onClick={toggleParticipantList}
          active={isParticipantListOpen}
        >
          <Users className="h-5 w-5" />
        </CtrlBtn>

        <CtrlBtn
          title={handRaised ? 'Lower hand' : 'Raise hand'}
          onClick={handleRaiseHand}
          active={handRaised}
        >
          <Hand className="h-5 w-5" />
        </CtrlBtn>

        {/* Reactions */}
        <div className="relative">
          <CtrlBtn
            title="Reactions"
            onClick={() => setShowReactions((v) => !v)}
            active={showReactions}
          >
            <Smile className="h-5 w-5" />
          </CtrlBtn>
          {showReactions && (
            <div className="absolute bottom-14 left-1/2 -translate-x-1/2">
              <ReactionBar onClose={() => setShowReactions(false)} />
            </div>
          )}
        </div>

        <CtrlBtn
          title="Settings"
          onClick={toggleSettings}
          active={isSettingsOpen}
        >
          <Settings className="h-5 w-5" />
        </CtrlBtn>
      </div>

      {/* ── Right: layout + leave ──────────────────────────────────────────── */}
      <div className="flex items-center gap-2">
        <CtrlBtn
          title={viewMode === 'tile' ? 'Spotlight view' : 'Tile view'}
          onClick={onToggleViewMode}
        >
          {viewMode === 'tile' ? (
            <Focus className="h-5 w-5" />
          ) : (
            <LayoutGrid className="h-5 w-5" />
          )}
        </CtrlBtn>

        <button
          type="button"
          title="Leave"
          onClick={onHangup}
          className="flex h-11 items-center gap-2 rounded-full bg-red-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <PhoneOff className="h-4 w-4" />
          Leave
        </button>
      </div>
    </div>
  )
}

