import MHConnection from '../../MHConnection';
import MHLocalTrack from '../RTC/MHLocalTrack';

export default class ProxyConnectionService {
  constructor( options: {
    convertVideoToDesktop: boolean,
    iceConfig: unknown, // TODO:
    mhConnection: MHConnection,
    onRemoteStream: ( params: unknown ) => unknown, // TODO:
    onSendMessage: ( params: unknown ) => unknown // TODO:
  } );
  processMessage: ( message: { data: { iq: string }, from: string } ) => void;
  start: ( peerJid: string, localTracks?: MHLocalTrack[] ) => void;
  stop: () => void;
}
