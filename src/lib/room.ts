/**
 * Converts a room name to a backend-safe format as expected by Jitsi infrastructure.
 * This includes decoding (if necessary), Unicode NFKC normalization, lowercasing, and re-encoding.
 */
export function getBackendSafeRoomName(room?: string): string | undefined {
  if (!room) {
    return room
  }

  let safeRoom = room

  try {
    // We may receive an already-encoded string; decode it first.
    // Decoding a non-encoded string is a noop, so this is always safe.
    safeRoom = decodeURIComponent(safeRoom)
  } catch {
    // Decoding may fail if the string contains characters that look like encoded
    // entities but aren't. We proceed with the original value in this case.
  }

  // Normalize to NFKC Unicode form for consistent representation.
  safeRoom = safeRoom.normalize('NFKC')

  // Lowercase the decoded, normalized string for consistent comparison.
  safeRoom = safeRoom.toLowerCase()

  // Re-encode for safe transport. Empty string if safeRoom became undefined somehow.
  safeRoom = encodeURIComponent(safeRoom ?? '')

  // Some backends expect fully-lowercased encoded strings (percent-encoded chars are uppercase).
  return safeRoom.toLowerCase()
}
