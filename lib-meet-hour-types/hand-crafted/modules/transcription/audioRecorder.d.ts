import MHConference from '../../MHConference';
import MHTrack from '../RTC/MHTrack';

export class AudioRecorder {
  constructor( mhConference: MHConference );
  determineCorrectFileType: unknown; // TODO:
  addTrack: ( track: MHTrack ) => void;
  instantiateTrackRecorder: ( track: MHTrack ) => void;
  removeTrack: ( track: MHTrack ) => void;
  updateNames: () => void;
  start: () => void;
  stop: () => void;
  download: () => void;
  getRecordingResults: () => Array<unknown>; // TODO:
  getFileType: () => string;
}
