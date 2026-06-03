import MHLocalTrack from './MHLocalTrack';

export default class TPCUtils {
  constructor(peerconnection: unknown, videoBitrates: unknown); // TODO:
  ensureCorrectOrderOfSsrcs: ( description: unknown ) => RTCSessionDescription; // TODO:
  insertUnifiedPlanSimulcastReceive: ( desc: { type: string, sdp: string } ) => RTCSessionDescription;
  addTrack: ( localTrack: MHLocalTrack, isInitiator: boolean ) => void;
  addTrackUnmute: ( localTrack: MHLocalTrack ) => Promise<void>;
  getLocalStreamHeightConstraints: ( localTrack: MHLocalTrack ) => number[];
  removeTrackMute: ( localTrack: MHLocalTrack ) => Promise<void>;
  replaceTrack: ( oldTrack: MHLocalTrack, newTrack: MHLocalTrack ) => Promise<void>;
  setEncodings: ( track: MHLocalTrack ) => Promise<void>;
  setMediaTransferActive: ( active: boolean ) => void;
  setVideoTransferActive: ( active: boolean ) => void;
  updateEncodingsResolution: ( parameters: RTCRtpEncodingParameters ) => void;
}
