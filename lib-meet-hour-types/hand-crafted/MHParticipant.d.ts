import MHConference from './MHConference';
import MHTrack from './modules/RTC/MHTrack';
import { MediaType } from './service/RTC/MediaType';

export default class MHParticipant {
  constructor( jid: unknown, conference: unknown, displayName: unknown, hidden: boolean, statsID: string, status: string, identity: unknown, isReplacing?: boolean, isReplaced?: boolean ); // TODO:
  getBotType: () => string | undefined;
  getConference: () => MHConference;
  getConnectionStatus: () => string;
  getDisplayName: () => string;
  getFeatures: () => Promise<Set<string> | Error>;
  getId: () => string;
  getIdentity: () => undefined | JwtIdentity;
  getJid: () => string;
  getProperty: ( name: string ) => string;
  getRole: () => string;
  getStatsID: () => string;
  getStatus: () => string;
  getTracks: () => MHTrack[];
  getTracksByMediaType: ( mediaType: MediaType ) => MHTrack[];
  hasFeature: ( feature: string ) => boolean;
  isAudioMuted: () => boolean;
  isHidden: () => boolean;
  isModerator: () => boolean;
  isReplaced: () => boolean;
  isReplacing: () => boolean;
  isVideoMuted: () => boolean;
  setBotType: ( newBotType: string ) => void;
  setFeatures: ( newFeatures: Set<string> | undefined ) => void;
  setIsReplaced: (newIsReplaced: boolean) => void;
  setIsReplacing: (newIsReplacing: string) => void;
  setProperty: ( name: string, value: string ) => void;
  setRole: ( role: string ) => void;
  supportsDTMF: () => boolean;
}

/**
 * Application-defined values carried in the JWT claims section.
 *
 * @see https://github.com/jitsi/lib-meet-hour/blob/master/doc/tokens.md#token-identifiers-structure-optional
 */
interface JwtIdentity {
  group: string;
  user: {
    id: string;
    email: string;
    name: string;
    avatar: string;
  };
  callee?: {
    id: string;
    name: string;
    avatar: string;
  };
}
