/**
 * SettingsModal  –  ⚙️ sheet with three tabs: Devices, Profile, Room (mod).
 */

import { useState } from 'react'
import { X, Mic, Video, Volume2, User, Shield, Lock, Radio } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useJitsiStore, selectMicDevices, selectCameraDevices, selectSpeakerDevices } from '@/jitsi/store'

type Tab = 'devices' | 'profile' | 'room'

function DeviceSelect({
  label,
  icon: Icon,
  value,
  onChange,
  devices,
}: {
  label: string
  icon: React.ComponentType<{ className?: string }>
  value: string | undefined
  onChange: (v: string) => void
  devices: { deviceId: string; label: string }[]
}) {
  return (
    <div className="space-y-1.5">
      <Label className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </Label>
      <select
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
        disabled={devices.length === 0}
        className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-50"
      >
        {devices.length === 0 ? (
          <option>No devices found</option>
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

export function SettingsModal() {
  const isOpen = useJitsiStore((s) => s.isSettingsOpen)
  const toggle = useJitsiStore((s) => s.actions.toggleSettings)
  const isModerator = useJitsiStore((s) => s.isModerator)
  const preJoinConfig = useJitsiStore((s) => s.preJoinConfig)

  const micDevices = useJitsiStore(selectMicDevices)
  const camDevices = useJitsiStore(selectCameraDevices)
  const speakerDevices = useJitsiStore(selectSpeakerDevices)

  const switchMic = useJitsiStore((s) => s.actions.switchMic)
  const switchCamera = useJitsiStore((s) => s.actions.switchCamera)
  const switchSpeaker = useJitsiStore((s) => s.actions.switchSpeaker)
  const setDisplayName = useJitsiStore((s) => s.actions.setDisplayName)
  const setRoomLock = useJitsiStore((s) => s.actions.setRoomLock)
  const enableLobby = useJitsiStore((s) => s.actions.enableLobby)
  const disableLobby = useJitsiStore((s) => s.actions.disableLobby)
  const toggleE2EE = useJitsiStore((s) => s.actions.toggleE2EE)
  const startRecording = useJitsiStore((s) => s.actions.startRecording)
  const stopRecording = useJitsiStore((s) => s.actions.stopRecording)

  const isLocked = useJitsiStore((s) => s.isLocked)
  const isMembersOnly = useJitsiStore((s) => s.isMembersOnly)
  const isE2EEEnabled = useJitsiStore((s) => s.isE2EEEnabled)
  const recordingStatus = useJitsiStore((s) => s.recordingStatus)

  const [tab, setTab] = useState<Tab>('devices')
  const [name, setName] = useState(preJoinConfig.displayName)
  const [lockPwd, setLockPwd] = useState('')

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={toggle}
      />

      {/* Sheet */}
      <div className="relative z-10 w-full max-w-md rounded-2xl border border-border bg-card shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <h2 className="text-base font-semibold text-foreground">Settings</h2>
          <button
            type="button"
            onClick={toggle}
            className="rounded-md p-1 text-muted-foreground hover:bg-accent"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-border px-5">
          {(['devices', 'profile', ...(isModerator ? ['room'] : [])] as Tab[]).map((t) => (
            <button
              key={t}
              type="button"
              className={cn(
                'px-4 py-2.5 text-sm font-medium capitalize transition-colors',
                tab === t
                  ? 'border-b-2 border-primary text-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
              onClick={() => setTab(t)}
            >
              {t}
            </button>
          ))}
        </div>

        {/* Tab content */}
        <div className="px-5 py-5">
          {/* ── Devices ────────────────────────────────────────── */}
          {tab === 'devices' && (
            <div className="space-y-4">
              <DeviceSelect
                label="Microphone"
                icon={Mic}
                value={preJoinConfig.selectedMicDeviceId}
                onChange={(v) => void switchMic(v)}
                devices={micDevices}
              />
              <DeviceSelect
                label="Camera"
                icon={Video}
                value={preJoinConfig.selectedCameraDeviceId}
                onChange={(v) => void switchCamera(v)}
                devices={camDevices}
              />
              <DeviceSelect
                label="Speaker"
                icon={Volume2}
                value={preJoinConfig.selectedSpeakerDeviceId}
                onChange={switchSpeaker}
                devices={speakerDevices}
              />
            </div>
          )}

          {/* ── Profile ────────────────────────────────────────── */}
          {tab === 'profile' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <User className="h-3.5 w-3.5" />
                  Display name
                </Label>
                <div className="flex gap-2">
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="h-9 flex-1"
                    placeholder="Your name"
                  />
                  <Button
                    size="sm"
                    className="h-9"
                    onClick={() => setDisplayName(name)}
                    disabled={!name.trim()}
                  >
                    Save
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* ── Room (mod only) ─────────────────────────────────── */}
          {tab === 'room' && isModerator && (
            <div className="space-y-5">
              {/* Room lock */}
              <div className="space-y-2">
                <p className="flex items-center gap-1.5 text-sm font-medium">
                  <Lock className="h-4 w-4" /> Room lock
                </p>
                {isLocked ? (
                  <Button
                    size="sm"
                    variant="outline"
                    className="gap-1.5"
                    onClick={() => setRoomLock(false)}
                  >
                    Unlock room
                  </Button>
                ) : (
                  <div className="flex gap-2">
                    <Input
                      placeholder="Lock password…"
                      value={lockPwd}
                      onChange={(e) => setLockPwd(e.target.value)}
                      className="h-9 flex-1 text-sm"
                      type="password"
                    />
                    <Button
                      size="sm"
                      className="h-9 gap-1.5"
                      onClick={() => setRoomLock(true, lockPwd)}
                      disabled={!lockPwd}
                    >
                      Lock
                    </Button>
                  </div>
                )}
              </div>

              {/* Lobby */}
              <div className="space-y-2">
                <p className="flex items-center gap-1.5 text-sm font-medium">
                  <Shield className="h-4 w-4" /> Lobby
                </p>
                <Button
                  size="sm"
                  variant={isMembersOnly ? 'destructive' : 'outline'}
                  className="gap-1.5"
                  onClick={() => (isMembersOnly ? disableLobby() : enableLobby())}
                >
                  {isMembersOnly ? 'Disable lobby' : 'Enable lobby'}
                </Button>
              </div>

              {/* E2EE */}
              <div className="space-y-2">
                <p className="flex items-center gap-1.5 text-sm font-medium">
                  <Lock className="h-4 w-4 text-green-400" /> End-to-end encryption
                </p>
                <Button
                  size="sm"
                  variant={isE2EEEnabled ? 'default' : 'outline'}
                  className="gap-1.5"
                  onClick={() => void toggleE2EE()}
                >
                  {isE2EEEnabled ? 'E2EE enabled' : 'Enable E2EE'}
                </Button>
              </div>

              {/* Recording */}
              <div className="space-y-2">
                <p className="flex items-center gap-1.5 text-sm font-medium">
                  <Radio className="h-4 w-4 text-red-400" /> Recording
                </p>
                <Button
                  size="sm"
                  variant={recordingStatus === 'on' ? 'destructive' : 'outline'}
                  className="gap-1.5"
                  onClick={() =>
                    recordingStatus === 'on' ? stopRecording() : startRecording()
                  }
                  disabled={recordingStatus === 'stopping'}
                >
                  {recordingStatus === 'on'
                    ? 'Stop recording'
                    : recordingStatus === 'stopping'
                    ? 'Stopping…'
                    : 'Start recording'}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
