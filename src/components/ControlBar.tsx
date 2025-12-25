import { Button } from '@/components/ui/button'
import { Mic, MicOff, Video, VideoOff, PhoneOff, ScreenShare, ScreenShareOff, LayoutGrid, Focus } from 'lucide-react'

export type ViewMode = 'tile' | 'spotlight'

type Props = {
  isAudioMuted: boolean
  isVideoMuted: boolean
  isScreenSharing: boolean
  viewMode: ViewMode
  onToggleAudio: () => void
  onToggleVideo: () => void
  onToggleScreenShare: () => void
  onToggleViewMode: () => void
  onHangup: () => void
}

export function ControlBar({
  isAudioMuted,
  isVideoMuted,
  isScreenSharing,
  viewMode,
  onToggleAudio,
  onToggleVideo,
  onToggleScreenShare,
  onToggleViewMode,
  onHangup,
}: Props) {
  return (
    <div className="flex items-center justify-center gap-3 border-t border-slate-700 bg-slate-800/70 p-4 backdrop-blur">
      <Button
        type="button"
        variant={isAudioMuted ? 'destructive' : 'secondary'}
        size="lg"
        onClick={onToggleAudio}
        className="flex items-center gap-2"
      >
        {isAudioMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
        {isAudioMuted ? 'Unmute' : 'Mute'}
      </Button>

      <Button
        type="button"
        variant={isVideoMuted ? 'destructive' : 'secondary'}
        size="lg"
        onClick={onToggleVideo}
        className="flex items-center gap-2"
      >
        {isVideoMuted ? <VideoOff className="h-5 w-5" /> : <Video className="h-5 w-5" />}
        {isVideoMuted ? 'Start Video' : 'Stop Video'}
      </Button>

      <Button
        type="button"
        variant={isScreenSharing ? 'default' : 'secondary'}
        size="lg"
        onClick={onToggleScreenShare}
        className="flex items-center gap-2"
      >
        {isScreenSharing ? <ScreenShareOff className="h-5 w-5" /> : <ScreenShare className="h-5 w-5" />}
        {isScreenSharing ? 'Stop Share' : 'Share Screen'}
      </Button>

      <Button
        type="button"
        variant="outline"
        size="lg"
        onClick={onToggleViewMode}
        className="flex items-center gap-2 border-slate-600 text-slate-300 hover:bg-slate-700 hover:text-white"
      >
        {viewMode === 'tile' ? <Focus className="h-5 w-5" /> : <LayoutGrid className="h-5 w-5" />}
        {viewMode === 'tile' ? 'Spotlight' : 'Tile View'}
      </Button>

      <Button
        type="button"
        variant="destructive"
        size="lg"
        onClick={onHangup}
        className="flex items-center gap-2"
      >
        <PhoneOff className="h-5 w-5" />
        Leave
      </Button>
    </div>
  )
}
