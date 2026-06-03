import MHConference from '../../MHConference';
import EventEmitter from '../../EventEmitter';
import { ConnectionQualityEvents } from '../../service/connectivity/ConnectionQualityEvents';

export default class ConnectionQuality {
  constructor( conference: MHConference, eventEmitter: EventEmitter<ConnectionQualityEvents>, options: { config: { startBitrate: number; } } );
  getTarget: ( simulcast: boolean, resolution: Resolution, millisSinceStart: number, videoQualitySettings: unknown ) => number; // TODO:
  getStats: () => unknown; // TODO:
}
