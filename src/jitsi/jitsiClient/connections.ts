import type {
  ConnectionLike,
  ConferenceLike,
  ServerConfig,
} from '../types'
import { buildConnectionOptions } from '../../lib/jitsiDefaults'
import { getMeetHourJS } from './globals'

/**
 * Creates a Connection from a ServerConfig + optional JWT token.
 * Auto-detects the constructor name (MHConnection vs JitsiConnection).
 *
 * @param roomName – The room being joined. Jitsi requires the room name
 *   appended to the serviceUrl so the XMPP server can route correctly.
 */
export function createConnection(
  serverConfig: ServerConfig,
  token: string | null = null,
  roomName?: string
): ConnectionLike {
  const JMJ = getMeetHourJS()
  const options = buildConnectionOptions(serverConfig, roomName)
  const Ctor = JMJ.MHConnection ?? JMJ.JitsiConnection
  if (!Ctor) {
    throw new Error('No connection constructor found (expected MHConnection or JitsiConnection)')
  }
  return new Ctor(null, token, options) as ConnectionLike
}

/**
 * Initialises a conference on the given connection for the given room.
 * Auto-detects the method name (initMHConference vs initJitsiConference).
 */
export function initConference(
  connection: ConnectionLike,
  roomName: string,
  confOptions: Record<string, unknown> = {}
): ConferenceLike {
  const defaults: Record<string, unknown> = {
    openBridgeChannel: 'datachannel',
    enableLayerSuspension: true,
  }
  const opts = { ...defaults, ...confOptions }
  const room = roomName.toLowerCase()

  if (connection.initMHConference) {
    return connection.initMHConference(room, opts) as ConferenceLike
  }
  if (connection.initJitsiConference) {
    return connection.initJitsiConference(room, opts) as ConferenceLike
  }
  throw new Error('No initConference method found (expected initMHConference or initJitsiConference)')
}
