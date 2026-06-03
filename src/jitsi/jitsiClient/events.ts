import { getMeetHourJS } from './globals'

export function connectionEvents() {
  return getMeetHourJS().events.connection
}

export function conferenceEvents() {
  return getMeetHourJS().events.conference
}

export function trackEvents() {
  return getMeetHourJS().events.track
}

export function mediaDevicesEvents() {
  return getMeetHourJS().events.mediaDevices
}

export function connectionErrors() {
  return getMeetHourJS().errors.connection
}

export function conferenceErrors() {
  return getMeetHourJS().errors.conference
}
