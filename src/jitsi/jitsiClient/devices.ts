import { getMeetHourJS } from './globals'

export function enumerateDevices(): Promise<MediaDeviceInfo[]> {
  return new Promise((resolve) => {
    getMeetHourJS().mediaDevices.enumerateDevices(
      (devices: MediaDeviceInfo[]) => resolve(devices)
    )
  })
}

export function isDeviceChangeAvailable(
  kind: 'input' | 'output'
): boolean {
  return getMeetHourJS().mediaDevices.isDeviceChangeAvailable(kind)
}

export function setAudioOutputDevice(deviceId: string): Promise<void> {
  return getMeetHourJS().mediaDevices.setAudioOutputDevice(deviceId)
}

export function isDesktopSharingEnabled(): boolean {
  return getMeetHourJS().isDesktopSharingEnabled()
}
