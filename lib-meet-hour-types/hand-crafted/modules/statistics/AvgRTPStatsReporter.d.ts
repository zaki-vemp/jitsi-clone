import MHConference from '../../MHConference';

export default class AvgRTPStatsReporter {
  constructor( conference: MHConference, n: number );
  dispose: () => void;
}
