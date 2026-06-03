import type { JitsiState } from './store.types'

function createFilterSelector<S, T>(
  sourceSelector: (s: S) => T[],
  predicate: (item: T) => boolean
): (s: S) => T[] {
  let prevSource: T[] | undefined
  let cached: T[] = []
  return (s: S) => {
    const source = sourceSelector(s)
    if (source !== prevSource) {
      prevSource = source
      cached = source.filter(predicate)
    }
    return cached
  }
}

function createFindSelector<S, T>(
  sourceSelector: (s: S) => T[],
  predicate: (item: T) => boolean
): (s: S) => T | undefined {
  let prevSource: T[] | undefined
  let cached: T | undefined
  return (s: S) => {
    const source = sourceSelector(s)
    if (source !== prevSource) {
      prevSource = source
      cached = source.find(predicate)
    }
    return cached
  }
}

export const selectLocalAudioTrack = createFindSelector(
  (s: JitsiState) => s.localTracks,
  (t) => t.getType?.() === 'audio'
)

export const selectLocalVideoTrack = createFindSelector(
  (s: JitsiState) => s.localTracks,
  (t) => t.getType?.() === 'video'
)

export const selectMicDevices = createFilterSelector(
  (s: JitsiState) => s.availableDevices,
  (d) => d.kind === 'audioinput'
)

export const selectCameraDevices = createFilterSelector(
  (s: JitsiState) => s.availableDevices,
  (d) => d.kind === 'videoinput'
)

export const selectSpeakerDevices = createFilterSelector(
  (s: JitsiState) => s.availableDevices,
  (d) => d.kind === 'audiooutput'
)

let prevRemote: JitsiState['remoteParticipants'] | undefined
let cachedParticipantList: JitsiState['remoteParticipants'][string][] = []

export const selectParticipantList = (
  s: JitsiState
): JitsiState['remoteParticipants'][string][] => {
  if (s.remoteParticipants !== prevRemote) {
    prevRemote = s.remoteParticipants
    cachedParticipantList = Object.values(s.remoteParticipants).filter((p) => !p.isHidden)
  }
  return cachedParticipantList
}
