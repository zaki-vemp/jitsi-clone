import MHConference from '../../MHConference';
import RTC from '../RTC/RTC';
import MHRemoteTrack from '../RTC/MHRemoteTrack';
import MHParticipant from '../../MHParticipant';
import { VideoType } from '../../service/RTC/VideoType';

export enum ParticipantConnectionStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  INTERRUPTED = 'interrupted',
  RESTORING = 'restoring'
}

export default class ParticipantConnectionStatusHandler {
  constructor( rtc: RTC, conference: MHConference, options: { rtcMuteTimeout: number, outOfLastNTimeout: number } );
  init: () => void;
  dispose: () => void;
  onEndpointConnStatusChanged: ( endpointId: string, isActive: boolean ) => void;
  clearTimeout: ( participantId: string ) => void;
  clearRtcMutedTimestamp: ( participantId: string ) => void;
  onRemoteTrackAdded: ( remoteTrack: MHRemoteTrack ) => void;
  onRemoteTrackRemoved: ( remoteTrack: MHRemoteTrack ) => void;
  isVideoTrackFrozen: ( participant: MHParticipant ) => boolean;
  refreshConnectionStatusForAll: () => void;
  figureOutConnectionStatus: ( id: string ) => void;
  maybeSendParticipantConnectionStatusEvent: ( id: string, nowMs: number ) => void;
  onUserLeft: ( id: string ) => void;
  onTrackRtcMuted: ( track: MHRemoteTrack ) => void;
  onTrackRtcUnmuted: ( track: MHRemoteTrack ) => void;
  onSignallingMuteChanged: ( track: MHRemoteTrack ) => void;
  onTrackVideoTypeChanged: ( track: MHRemoteTrack, type: VideoType ) => void;
}