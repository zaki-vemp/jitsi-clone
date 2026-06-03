import { VADProcessor } from "./TrackVADEmitter";
import MHConference from '../../MHConference';
import EventEmitter from '../../EventEmitter';

export default class VADAudioAnalyser extends EventEmitter<unknown> { // TODO:
  constructor( conference: MHConference, createVADProcessor: () => VADProcessor );
  addVADDetectionService: ( vadService: unknown ) => void;
}
