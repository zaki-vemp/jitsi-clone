import MHConference from './MHConference';
import { MHConnectionEvents } from './MHConnectionEvents';

export type MHConferenceOptions = {
  // TODO:
}

export default class MHConnection {
  constructor( appID?: string, token?: unknown, options?: MHConferenceOptions );
  connect: ( options: unknown ) => void; // TODO:
  attach: ( options: unknown ) => void; // TODO:
  disconnect: ( ...args: unknown[] ) => Promise<unknown>; // TODO:
  getJid: () => string;
  setToken: ( token: unknown ) => void;
  initMHConference: ( name: string, options: MHConferenceOptions ) => MHConference;
  addEventListener: ( event: MHConnectionEvents, listener: unknown ) => void; // TODO:
  removeEventListener: ( event: MHConnectionEvents, listener: unknown ) => void; // TODO:
  getConnectionTimes: () => number; // TODO: check
  addFeature: ( feature: string, submit?: boolean ) => void;
  removeFeature: ( feature: string, submit?: boolean ) => void;
  getLogs: () => unknown | { metadata: { time: Date, url: string, ua: string, xmpp?: unknown } }; // TODO:
}
