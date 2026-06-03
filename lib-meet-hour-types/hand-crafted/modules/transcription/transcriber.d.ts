import MHTrack from '../RTC/MHTrack';

export default class Transcriber {
  start: () => void;
  stop: () => void;
  maybeMerge: () => void;
  merge: () => void;
  updateTranscription: ( word: string, name?: string ) => void;
  addTrack: ( track: MHTrack ) => void;
  removeTrack: ( track: MHTrack ) => void;
  getTranscription: () => string;
  getState: () => unknown; // TODO:
  reset: () => void;
}
