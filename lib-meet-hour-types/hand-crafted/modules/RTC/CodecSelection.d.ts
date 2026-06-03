import MHConference from '../../MHConference';
import { CodecMimeType } from '../../service/RTC/CodecMimeType';

export class CodecSelection {
  constructor( conference: MHConference, options: { jvb: Object, p2p: Object } );  // TODO:
  getCodecPreferenceList: () => Array<CodecMimeType>;
}
