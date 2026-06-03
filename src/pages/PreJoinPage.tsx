/**
 * PreJoinPage  –  /prejoin/:roomName
 *
 * Lets the user:
 *  • Enter / confirm their display name
 *  • Preview their camera
 *  • Choose mic, camera, and speaker
 *  • Configure start-muted options
 *  • Optionally change server, password, or JWT (advanced section)
 *
 * On "Join", writes all selections to the store's preJoinConfig, then
 * navigates to /:roomName, which triggers the actual connection.
 */

import { useEffect, useRef, useState, useCallback } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  ChevronDown,
  Settings,
  AlertCircle,
  Copy,
  Check,
  Users,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useJitsiStore } from '@/jitsi/store'
import {
  initJitsiOnce,
  createLocalTracks,
  enumerateDevices,
  setAudioOutputDevice,
} from '@/jitsi/jitsiClient'
import type { MediaDevice } from '@/jitsi/types'

// ─── Helpers ─────────────────────────────────────────────────────────────────

function SelectField({
  label,
  value,
  onChange,
  devices,
  disabled,
}: {
  label: string
  value: string | undefined
  onChange: (v: string) => void
  devices: MediaDevice[]
  disabled?: boolean
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <select
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled || devices.length === 0}
        className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
      >
        {devices.length === 0 ? (
          <option value="">No devices found</option>
        ) : (
          devices.map((d) => (
            <option key={d.deviceId} value={d.deviceId}>
              {d.label}
            </option>
          ))
        )}
      </select>
    </div>
  )
}

// ─── Component ───────────────────────────────────────────────────────────────

export default function PreJoinPage() {
  const navigate = useNavigate()
  const { roomName } = useParams<{ roomName: string }>()
  const [searchParams] = useSearchParams()

  const actions = useJitsiStore((s) => s.actions)
  const preJoinConfig = useJitsiStore((s) => s.preJoinConfig)

  // Read meeting token from URL query: /prejoin/myRoom?mt=eyJ...
  const urlJwt = searchParams.get('mt')
  // Read pcode from URL query: /prejoin/myRoom?pcode=abc123
  const urlPcode = searchParams.get('pcode')

  // ── Extract user name from JWT payload if available ─────────
  const jwtDisplayName = (() => {
    if (!urlJwt) return ''
    try {
      const parts = urlJwt.split('.')
      if (parts.length < 2) return ''
      const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')))
      return payload?.context?.user?.name || ''
    } catch {
      return ''
    }
  })()

  // ── local state ─────────────────────────────────────────────
  const [displayName, setDisplayName] = useState(preJoinConfig.displayName || jwtDisplayName || '')
  const [serverUrl, setServerUrl] = useState(preJoinConfig.serverConfig.domain)
  const [password, setPassword] = useState(urlPcode || preJoinConfig.password || '')
  const [token, setToken] = useState(urlJwt || preJoinConfig.token || '')
  const [jwtFromUrl] = useState(!!urlJwt)
  const [pcodeFromUrl] = useState(!!urlPcode)

  const [micMuted, setMicMuted] = useState(preJoinConfig.startAudioMuted)
  const [camMuted, setCamMuted] = useState(preJoinConfig.startVideoMuted)
  const [showAdvanced, setShowAdvanced] = useState(!!urlJwt || !!urlPcode)

  const [micDevices, setMicDevices] = useState<MediaDevice[]>([])
  const [camDevices, setCamDevices] = useState<MediaDevice[]>([])
  const [speakerDevices, setSpeakerDevices] = useState<MediaDevice[]>([])

  const [selectedMic, setSelectedMic] = useState<string | undefined>(
    preJoinConfig.selectedMicDeviceId
  )
  const [selectedCam, setSelectedCam] = useState<string | undefined>(
    preJoinConfig.selectedCameraDeviceId
  )
  const [selectedSpeaker, setSelectedSpeaker] = useState<string | undefined>(
    preJoinConfig.selectedSpeakerDeviceId
  )

  const [devicesError, setDevicesError] = useState<string | null>(null)
  const [joining, setJoining] = useState(false)
  const [permissionState, setPermissionState] = useState<
    'idle' | 'requesting' | 'granted' | 'denied'
  >('idle')

  const videoRef = useRef<HTMLVideoElement>(null)
  const previewTrackRef = useRef<{ dispose?: () => void; attach?: (el: HTMLVideoElement) => void; detach?: (el: HTMLVideoElement) => void } | null>(null)
  const initialTracksRef = useRef<unknown[]>([])
  const permissionInProgressRef = useRef(false)
  const lastSpeakerRef = useRef<string | undefined>(undefined)
  const previewInProgressRef = useRef(false)

  // ── Permission-first flow (per MDN: enumerateDevices needs getUserMedia first for labels) ──

  const requestPermissionAndLoadDevices = useCallback(async () => {
    if (permissionInProgressRef.current) return
    permissionInProgressRef.current = true

    setPermissionState('requesting')
    setDevicesError(null)

    try {
      initJitsiOnce()

      // 1. Request permission via createLocalTracks — triggers browser prompt
      const tracks = await createLocalTracks({ devices: ['audio', 'video'] })
      initialTracksRef.current = tracks

      // 2. Now enumerateDevices returns devices WITH labels (permission granted)
      const raw = await enumerateDevices()
      const mics: MediaDevice[] = []
      const cams: MediaDevice[] = []
      const speakers: MediaDevice[] = []

      for (const d of raw) {
        if (!d?.deviceId || !d?.kind || typeof d.deviceId !== 'string') continue
        const dev: MediaDevice = {
          deviceId: d.deviceId,
          label: d.label || `${d.kind} (${d.deviceId.slice(0, 6)})`,
          kind: d.kind as MediaDevice['kind'],
        }
        if (d.kind === 'audioinput') mics.push(dev)
        else if (d.kind === 'videoinput') cams.push(dev)
        else if (d.kind === 'audiooutput') speakers.push(dev)
      }

      setMicDevices(mics)
      setCamDevices(cams)
      setSpeakerDevices(speakers)

      setSelectedMic((prev) => prev || mics[0]?.deviceId)
      setSelectedCam((prev) => prev || cams[0]?.deviceId)
      setSelectedSpeaker((prev) => prev || speakers[0]?.deviceId)

      setPermissionState('granted')

      // Dispose initial tracks — we only needed them for permission + enumeration.
      // Preview will be created by the effect below with the selected camera.
      for (const t of tracks) {
        ;(t as { dispose?: () => void }).dispose?.()
      }
      initialTracksRef.current = []
    } catch (err) {
      console.error('Permission or device enumeration failed', err)
      setPermissionState('denied')
      setDevicesError(
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Camera and microphone access was denied. Please allow access and try again.'
          : 'Could not access media devices. Please check your browser permissions.'
      )
      initialTracksRef.current = []
    } finally {
      permissionInProgressRef.current = false
    }
  }, [])

  // ── camera preview (when user changes camera after permission granted) ──

  const startPreview = useCallback(async (cameraDeviceId: string | undefined) => {
    if (previewTrackRef.current) {
      if (videoRef.current) {
        previewTrackRef.current.detach?.(videoRef.current)
      }
      previewTrackRef.current.dispose?.()
      previewTrackRef.current = null
    }

    if (!cameraDeviceId) return

    try {
      const tracks = await createLocalTracks({
        devices: ['video'],
        cameraDeviceId,
      })
      const videoTrack = tracks[0]
      if (!videoTrack) return
      previewTrackRef.current = videoTrack as unknown as typeof previewTrackRef.current
      if (videoRef.current) {
        videoTrack.attach?.(videoRef.current as HTMLVideoElement)
      }
    } catch (err) {
      console.warn('Camera preview failed', err)
    }
  }, [])

  // Request permission on mount (pre-join is a separate flow; conference has its own)
  useEffect(() => {
    void requestPermissionAndLoadDevices()
    return () => {
      if (previewTrackRef.current) {
        if (videoRef.current) {
          previewTrackRef.current.detach?.(videoRef.current)
        }
        previewTrackRef.current.dispose?.()
        previewTrackRef.current = null
      }
      for (const t of initialTracksRef.current) {
        ;(t as { dispose?: () => void }).dispose?.()
      }
      initialTracksRef.current = []
    }
  }, [requestPermissionAndLoadDevices])

  // Start preview when camera device changes (after permission granted)
  useEffect(() => {
    if (permissionState !== 'granted' || !selectedCam || camMuted) {
      if (previewTrackRef.current) {
        if (videoRef.current) {
          previewTrackRef.current.detach?.(videoRef.current)
        }
        previewTrackRef.current.dispose?.()
        previewTrackRef.current = null
      }
      previewInProgressRef.current = false
      return
    }
    if (previewInProgressRef.current) return
    previewInProgressRef.current = true
    void startPreview(selectedCam).finally(() => {
      previewInProgressRef.current = false
    })
  }, [selectedCam, camMuted, permissionState, startPreview])

  // Apply speaker change when user selects different output (skip if unchanged)
  useEffect(() => {
    if (permissionState !== 'granted' || !selectedSpeaker || selectedSpeaker === lastSpeakerRef.current) return
    lastSpeakerRef.current = selectedSpeaker
    setAudioOutputDevice(selectedSpeaker).catch(console.warn)
  }, [permissionState, selectedSpeaker])

  // ── join handler ─────────────────────────────────────────────

  const handleJoin = async () => {
    if (!roomName) return
    setJoining(true)

    // Dispose preview track BEFORE joining (avoid double-track on same device)
    if (previewTrackRef.current) {
      if (videoRef.current) {
        previewTrackRef.current.detach?.(videoRef.current)
      }
      previewTrackRef.current.dispose?.()
      previewTrackRef.current = null
    }

    // Build server config from server URL
    const domain = serverUrl.trim().replace(/^https?:\/\//, '').replace(/\/$/, '') || 'meet.jit.si'

    actions.setPreJoinConfig({
      displayName: displayName.trim() || 'Guest',
      serverConfig: {
        domain,
        mucHost: `conference.${domain}`,
        serviceUrl: `wss://${domain}/xmpp-websocket`,
        boshUrl: `https://${domain}/http-bind`,
        clientNode: 'http://jitsi.org/jitsimeet',
      },
      password,
      token: token || null,
      selectedMicDeviceId: selectedMic,
      selectedCameraDeviceId: selectedCam,
      selectedSpeakerDeviceId: selectedSpeaker,
      startAudioMuted: micMuted,
      startVideoMuted: camMuted,
    })

    navigate(`/${roomName}`)
  }

  // ─────────────────────────────────────────────────────────────

  // Permission gate: show requesting or denied state before full UI
  if (permissionState === 'requesting') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-950 via-slate-900 to-slate-800 p-4">
        <div className="flex flex-col items-center gap-4 rounded-2xl border border-border/40 bg-card/80 px-12 py-10 shadow-2xl backdrop-blur-sm">
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <p className="text-center text-sm text-muted-foreground">
            Requesting camera and microphone access…
          </p>
          <p className="text-center text-xs text-muted-foreground/80">
            Your browser will ask for permission. Please allow access to continue.
          </p>
        </div>
      </div>
    )
  }

  if (permissionState === 'denied') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-950 via-slate-900 to-slate-800 p-4">
        <div className="flex w-full max-w-md flex-col gap-6 rounded-2xl border border-border/40 bg-card/80 p-10 shadow-2xl backdrop-blur-sm">
          <div className="flex flex-col items-center gap-3">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-destructive/10 text-destructive ring-1 ring-destructive/20">
              <AlertCircle className="h-7 w-7" />
            </div>
            <h2 className="text-lg font-semibold text-foreground">Permission required</h2>
            <p className="text-center text-sm text-muted-foreground">
              {devicesError}
            </p>
          </div>
          <div className="flex gap-3">
            <Button
              className="flex-1"
              onClick={() => void requestPermissionAndLoadDevices()}
            >
              Try again
            </Button>
            <Button variant="outline" onClick={() => navigate('/')}>
              Back
            </Button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#f0f4f8]">
      {/* ── Main content ──────────────────────────────────────── */}
      <div className="flex flex-1 items-center justify-center px-4 py-8">
        <div className="flex w-full max-w-[1000px] flex-col gap-6 lg:flex-row lg:items-start lg:gap-8">

          {/* ── Left: Camera preview ──────────────────────────── */}
          <div className="flex-1 min-w-0">
            <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-slate-800 shadow-xl ring-1 ring-black/10">
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                className={`h-full w-full scale-x-[-1] object-cover transition-opacity duration-200 ${camMuted ? 'opacity-0' : 'opacity-100'}`}
              />

              {camMuted && (
                <div className="absolute inset-0 flex items-center justify-center bg-slate-800">
                  <div className="flex flex-col items-center gap-3 text-slate-400">
                    <div className="flex h-20 w-20 items-center justify-center rounded-full bg-slate-700">
                      <VideoOff className="h-8 w-8" />
                    </div>
                    <span className="text-sm font-medium">Camera is off</span>
                  </div>
                </div>
              )}

              {/* Bottom controls overlaid on video */}
              <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-2">
                {/* Mic toggle */}
                <div className="flex items-center">
                  <button
                    type="button"
                    onClick={() => setMicMuted((v) => !v)}
                    className={`flex h-10 w-10 items-center justify-center rounded-l-lg transition-colors ${
                      micMuted
                        ? 'bg-red-500 text-white hover:bg-red-600'
                        : 'bg-white/90 text-slate-700 hover:bg-white'
                    }`}
                  >
                    {micMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                  </button>
                  <MicDropdown
                    devices={micDevices}
                    selected={selectedMic}
                    onChange={setSelectedMic}
                    muted={micMuted}
                  />
                </div>

                {/* Camera toggle */}
                <div className="flex items-center">
                  <button
                    type="button"
                    onClick={() => setCamMuted((v) => !v)}
                    className={`flex h-10 w-10 items-center justify-center rounded-l-lg transition-colors ${
                      camMuted
                        ? 'bg-red-500 text-white hover:bg-red-600'
                        : 'bg-white/90 text-slate-700 hover:bg-white'
                    }`}
                  >
                    {camMuted ? <VideoOff className="h-5 w-5" /> : <Video className="h-5 w-5" />}
                  </button>
                  <CamDropdown
                    devices={camDevices}
                    selected={selectedCam}
                    onChange={setSelectedCam}
                    muted={camMuted}
                  />
                </div>

                {/* Settings gear */}
                <button
                  type="button"
                  onClick={() => setShowAdvanced((v) => !v)}
                  className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/90 text-slate-700 transition-colors hover:bg-white"
                >
                  <Settings className="h-5 w-5" />
                </button>
              </div>
            </div>

            {devicesError && (
              <div className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                {devicesError}
              </div>
            )}
          </div>

          {/* ── Right: Meeting info + Join ─────────────────────── */}
          <div className="flex w-full flex-col gap-4 lg:w-[340px] lg:shrink-0">
            {/* Meeting title card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-lg font-bold text-slate-900">
                {displayName ? `${displayName}'s Meeting` : 'Meeting'}
              </h2>
              <MeetingLinkCopy roomName={roomName ?? ''} />
            </div>

            {/* Ready to join card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-900">Ready to Join?</h3>
                {token && (
                  <span className="rounded-full bg-green-100 px-2.5 py-0.5 text-[10px] font-semibold text-green-700">
                    JWT Auth
                  </span>
                )}
              </div>

              {/* Display name */}
              <div className="mb-1 text-center">
                <p className="text-lg font-semibold text-slate-900">
                  {displayName || 'Guest'}
                </p>
              </div>

              {/* Name input */}
              <div className="mb-5">
                <Input
                  id="displayName"
                  placeholder="Enter your name…"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  autoFocus
                  className="h-10 border-slate-200 bg-slate-50 text-center text-sm"
                />
              </div>

              <div className="mb-5 flex items-center justify-center gap-2 rounded-full border border-slate-200 px-4 py-2 text-sm text-slate-500">
                <Users className="h-4 w-4" />
                0 People in the call
              </div>

              {/* Join button */}
              <Button
                onClick={() => void handleJoin()}
                disabled={joining}
                className="h-11 w-full rounded-lg bg-[#1a73e8] text-sm font-semibold text-white hover:bg-[#1557b0]"
              >
                {joining ? 'Joining…' : 'Join meeting'}
                {!joining && <ChevronDown className="ml-1 h-4 w-4" />}
              </Button>
            </div>

            {/* Advanced settings (speaker, server, password, JWT) */}
            {showAdvanced && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h4 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-700">
                  <Settings className="h-4 w-4" />
                  Advanced Settings
                </h4>

                <div className="space-y-3">
                  <SelectField
                    label="Speaker"
                    value={selectedSpeaker}
                    onChange={setSelectedSpeaker}
                    devices={speakerDevices}
                  />

                  <div className="space-y-1.5">
                    <Label htmlFor="serverUrl" className="text-xs text-slate-500">
                      Server domain
                    </Label>
                    <Input
                      id="serverUrl"
                      placeholder="meet.jit.si"
                      value={serverUrl}
                      onChange={(e) => setServerUrl(e.target.value)}
                      className="h-9 border-slate-200 bg-slate-50 font-mono text-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="password" className="text-xs text-slate-500">
                      Meeting passcode (pcode) {pcodeFromUrl && <span className="text-green-600">(from URL)</span>}
                    </Label>
                    <Input
                      id="password"
                      type="password"
                      placeholder="Leave blank if none"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className={`h-9 border-slate-200 bg-slate-50 text-xs ${
                        password ? 'ring-1 ring-green-400/50' : ''
                      }`}
                    />
                    {password && (
                      <p className="text-[10px] text-green-600">
                        ✓ Passcode will be used for authentication
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="jwt" className="text-xs text-slate-500">
                      JWT token {jwtFromUrl && <span className="text-green-600">(from URL)</span>}
                    </Label>
                    <Input
                      id="jwt"
                      placeholder="eyJ…"
                      value={token}
                      onChange={(e) => setToken(e.target.value)}
                      className={`h-9 border-slate-200 bg-slate-50 font-mono text-xs ${
                        token ? 'ring-1 ring-green-400/50' : ''
                      }`}
                    />
                    {token && (
                      <p className="text-[10px] text-green-600">
                        ✓ JWT will be used for authentication
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            <button
              type="button"
              className="text-sm text-slate-400 hover:text-slate-600"
              onClick={() => navigate('/')}
            >
              ← Back
            </button>
          </div>
        </div>
      </div>

      {/* ── Bottom status banner ──────────────────────────────── */}
      {permissionState === 'granted' && (
        <div className="shrink-0 bg-[#1e8e3e] px-4 py-2.5 text-center text-sm font-medium text-white">
          <span className="mr-1.5">✓</span>
          It sounds like your microphone and camera are working properly
        </div>
      )}
    </div>
  )
}

// ─── Sub-components ──────────────────────────────────────────────────────────

/** Copy-to-clipboard meeting link */
function MeetingLinkCopy({ roomName }: { roomName: string }) {
  const [copied, setCopied] = useState(false)
  const link = `${window.location.origin}/${roomName}`

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // fallback
    }
  }

  return (
    <div className="mt-3 flex items-center gap-2 rounded-lg bg-slate-800 px-3 py-2">
      <span className="flex-1 truncate text-xs text-slate-300">{link}</span>
      <button
        type="button"
        onClick={() => void handleCopy()}
        className="flex shrink-0 items-center gap-1.5 rounded-md bg-slate-700 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-600"
      >
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
        {copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  )
}

/** Microphone device dropdown arrow */
function MicDropdown({
  devices,
  selected,
  onChange,
  muted,
}: {
  devices: MediaDevice[]
  selected: string | undefined
  onChange: (id: string) => void
  muted: boolean
}) {
  return (
    <div className="relative">
      <select
        value={selected ?? ''}
        onChange={(e) => onChange(e.target.value)}
        className={`h-10 w-8 cursor-pointer appearance-none rounded-r-lg border-l pr-1 pl-1 text-[0px] transition-colors focus:outline-none ${
          muted
            ? 'border-red-600 bg-red-500 text-white hover:bg-red-600'
            : 'border-slate-200 bg-white/90 text-slate-700 hover:bg-white'
        }`}
        title="Select microphone"
      >
        {devices.map((d) => (
          <option key={d.deviceId} value={d.deviceId} className="text-sm text-black">
            {d.label}
          </option>
        ))}
      </select>
      <ChevronDown
        className={`pointer-events-none absolute top-1/2 right-1 h-3 w-3 -translate-y-1/2 ${
          muted ? 'text-white' : 'text-slate-500'
        }`}
      />
    </div>
  )
}

/** Camera device dropdown arrow */
function CamDropdown({
  devices,
  selected,
  onChange,
  muted,
}: {
  devices: MediaDevice[]
  selected: string | undefined
  onChange: (id: string) => void
  muted: boolean
}) {
  return (
    <div className="relative">
      <select
        value={selected ?? ''}
        onChange={(e) => onChange(e.target.value)}
        className={`h-10 w-8 cursor-pointer appearance-none rounded-r-lg border-l pr-1 pl-1 text-[0px] transition-colors focus:outline-none ${
          muted
            ? 'border-red-600 bg-red-500 text-white hover:bg-red-600'
            : 'border-slate-200 bg-white/90 text-slate-700 hover:bg-white'
        }`}
        title="Select camera"
      >
        {devices.map((d) => (
          <option key={d.deviceId} value={d.deviceId} className="text-sm text-black">
            {d.label}
          </option>
        ))}
      </select>
      <ChevronDown
        className={`pointer-events-none absolute top-1/2 right-1 h-3 w-3 -translate-y-1/2 ${
          muted ? 'text-white' : 'text-slate-500'
        }`}
      />
    </div>
  )
}
