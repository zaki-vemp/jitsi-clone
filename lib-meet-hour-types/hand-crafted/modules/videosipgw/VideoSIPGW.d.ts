import { VideoSIPGWConstants } from './VideoSIPGWConstants';
import MHVideoSIPGWSession from './MHVideoSIPGWSession';
import ChatRoom from '../xmpp/ChatRoom';

declare class VideoSIPGW {
  constructor( chatRoom: ChatRoom );
  handleJibriSIPState: ( node: { attributes?: { state?: VideoSIPGWConstants, sipaddress?: string, failure_reason?: string } } ) => void;
  createVideoSIPGWSession: ( sipAddress: string, displayName: string ) => MHVideoSIPGWSession | Error;
  sessionStateChanged: ( event: { address: string, oldState: VideoSIPGWConstants, newState: VideoSIPGWConstants, displayName: string } ) => void;
}
