/**
 * mockJwtApi.ts  –  Mock JWT generation for development/testing.
 *
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 *  ⚠️  NOT used in the production connection flow.
 *     In production you should pass a real JWT via the URL
 *     query string: /prejoin/myRoom?jwt=<token>
 *     or /:roomName?jwt=<token>
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 *
 * This file provides a mock API that generates a **structurally valid
 * but unsigned** JWT matching the schema Jitsi/MeetHour expects:
 *
 *   Header : { alg: "HS256", typ: "JWT" }
 *   Payload: { iss, sub, aud, room, exp, iat, context: { user } }
 *
 * It is useful for:
 *   – Testing the JWT code-path locally without a real backend
 *   – Generating sample tokens to paste into the PreJoinPage
 *   – Understanding the token structure
 *
 * Usage:
 *   import { generateMockJwt, MOCK_API_KEY } from '@/lib/mockJwtApi'
 *   const token = generateMockJwt({ roomName: 'test', userName: 'Alice' })
 */

// ── Types ────────────────────────────────────────────────────────────────────

export interface MockJwtOptions {
  /** The room name the token grants access to (use '*' for any room). */
  roomName?: string
  /** Display name embedded in the token's user context. */
  userName?: string
  /** User email (optional, for gravatar / display). */
  userEmail?: string
  /** User avatar URL (optional). */
  userAvatar?: string
  /** Whether the user is a moderator. */
  isModerator?: boolean
  /** Token lifetime in seconds (default: 3600 = 1 hour). */
  expiresInSeconds?: number
  /** Issuer — typically your app ID or API key. */
  issuer?: string
  /** Audience — typically 'jitsi' or 'meethour'. */
  audience?: string
  /** Subject — the domain of the Jitsi server. */
  subject?: string
}

export interface MockJwtPayload {
  iss: string
  sub: string
  aud: string
  room: string
  exp: number
  iat: number
  nbf: number
  context: {
    user: {
      id: string
      name: string
      email: string
      avatar: string
      moderator: boolean
    }
  }
}

// ── Constants ────────────────────────────────────────────────────────────────

/** Fake API key — purely for mock purposes, no security value. */
export const MOCK_API_KEY = 'mock-api-key-do-not-use-in-production'

/** Fake secret — used to "sign" mock tokens (not cryptographically secure). */
const MOCK_SECRET = 'mock-secret-not-secure'

// ── Helpers ──────────────────────────────────────────────────────────────────

/** Base64url-encode a string (no padding). */
function base64url(input: string): string {
  return btoa(input)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}

/** Generate a simple pseudo-random user ID. */
function randomUserId(): string {
  return `user-${Math.random().toString(36).slice(2, 10)}`
}

// ── Main generator ───────────────────────────────────────────────────────────

/**
 * Generate a mock JWT that matches the Jitsi / MeetHour token schema.
 *
 * The token is base64url-encoded and dot-separated (header.payload.signature)
 * but the signature is **not cryptographically valid** — it's just an HMAC-like
 * hash of the payload for structural correctness.
 */
export function generateMockJwt(options: MockJwtOptions = {}): string {
  const {
    roomName = '*',
    userName = 'Mock User',
    userEmail = 'mock@example.com',
    userAvatar = '',
    isModerator = false,
    expiresInSeconds = 3600,
    issuer = MOCK_API_KEY,
    audience = 'meethour',
    subject = 'meet.jit.si',
  } = options

  const now = Math.floor(Date.now() / 1000)

  const header = {
    alg: 'HS256' as const,
    typ: 'JWT' as const,
  }

  const payload: MockJwtPayload = {
    iss: issuer,
    sub: subject,
    aud: audience,
    room: roomName,
    iat: now,
    nbf: now,
    exp: now + expiresInSeconds,
    context: {
      user: {
        id: randomUserId(),
        name: userName,
        email: userEmail,
        avatar: userAvatar,
        moderator: isModerator,
      },
    },
  }

  const encodedHeader = base64url(JSON.stringify(header))
  const encodedPayload = base64url(JSON.stringify(payload))

  // Fake signature — structurally correct but not cryptographically secure.
  // Real JWTs use HMAC-SHA256 with a proper secret.
  const fakeSignature = base64url(
    `${MOCK_SECRET}:${encodedHeader}.${encodedPayload}`
  )

  return `${encodedHeader}.${encodedPayload}.${fakeSignature}`
}

// ── Mock "API endpoint" ──────────────────────────────────────────────────────

/**
 * Simulates calling a backend `/api/token` endpoint.
 * Returns a Promise that resolves with a mock JWT after a fake delay.
 *
 * Example:
 *   const { token } = await fetchMockJwt({ roomName: 'daily-standup', userName: 'Alice' })
 */
export async function fetchMockJwt(
  options: MockJwtOptions = {}
): Promise<{ token: string; expiresAt: number }> {
  // Simulate network latency
  await new Promise((r) => setTimeout(r, 200 + Math.random() * 300))

  const token = generateMockJwt(options)

  // Decode exp from payload
  const payloadB64 = token.split('.')[1]
  const payload = JSON.parse(atob(payloadB64.replace(/-/g, '+').replace(/_/g, '/'))) as MockJwtPayload

  return {
    token,
    expiresAt: payload.exp * 1000, // ms
  }
}

/**
 * Parse a JWT without verification and return the payload.
 * Useful for displaying token info in UI.
 */
export function decodeJwtPayload(token: string): MockJwtPayload | null {
  try {
    const parts = token.split('.')
    if (parts.length !== 3) return null
    const payloadB64 = parts[1]
    return JSON.parse(
      atob(payloadB64.replace(/-/g, '+').replace(/_/g, '/'))
    ) as MockJwtPayload
  } catch {
    return null
  }
}
