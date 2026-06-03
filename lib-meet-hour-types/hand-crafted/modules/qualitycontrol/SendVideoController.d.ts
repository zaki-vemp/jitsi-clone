import MHConference from '../../MHConference';
import RTC from '../RTC/RTC';

export class SendVideoController {
  constructor( conference: MHConference, rtc: RTC );
  selectSendMaxFrameHeight: () => number | undefined;
  setPreferredSendMaxFrameHeight: ( maxFrameHeight: number ) => Promise<void[]>;
}
