import type { ServerConfig } from '@/jitsi/types'

export const DEFAULT_SERVER_CONFIG: ServerConfig = {
  domain: 'meet.jit.si',
  mucHost: 'conference.meet.jit.si',
  serviceUrl: 'wss://meet.jit.si/xmpp-websocket',
  boshUrl: 'https://meet.jit.si/http-bind',
  clientNode: 'http://jitsi.org/jitsimeet',
}

export function buildConnectionOptions(cfg: ServerConfig, roomName?: string) {
  // Jitsi requires the room name appended to the serviceUrl/bosh as a query
  // parameter so the XMPP server knows which MUC room the client targets.
  // See: jitsi-meet/react/features/base/connection/actions.any.ts → constructOptions()
  const appendRoom = (url: string | undefined) => {
    if (!url || !roomName) return url
    const safeRoom = roomName.toLowerCase()
    const separator = url.includes('?') ? '&' : '?'
    const newUrl = `${url}${separator}room=${encodeURIComponent(safeRoom)}`
    console.log('[buildConnectionOptions] URL:', newUrl)
    return newUrl
  }

  return {
    hosts: {
      domain: cfg.domain,
      muc: cfg.mucHost,
    },
    serviceUrl: appendRoom(cfg.serviceUrl) ?? cfg.serviceUrl,
    bosh: appendRoom(cfg.boshUrl) ?? cfg.boshUrl,
    clientNode: cfg.clientNode ?? 'http://jitsi.org/jitsimeet',
  }
}

export function serverConfigFromUrl(url: string): ServerConfig {
  try {
    const parsed = new URL(url.startsWith('http') ? url : `https://${url}`)
    const domain = parsed.hostname
    return {
      domain,
      mucHost: `conference.${domain}`,
      serviceUrl: `wss://${domain}/xmpp-websocket`,
      boshUrl: `https://${domain}/http-bind`,
      clientNode: 'http://jitsi.org/jitsimeet',
    }
  } catch {
    return DEFAULT_SERVER_CONFIG
  }
}
