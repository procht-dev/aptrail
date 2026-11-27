const CROCKFORD_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

let lastTime = 0;
let lastRandom = new Uint8Array(10);

function encodeTime(timeMs: number): string {
  let remaining = Math.floor(timeMs);
  let out = "";
  for (let i = 0; i < 10; i++) {
    const mod = remaining % 32;
    out = CROCKFORD_ALPHABET[mod]! + out;
    remaining = (remaining - mod) / 32;
  }
  return out;
}

function encodeRandom(bytes: Uint8Array): string {
  // 10 bytes = 80 bits = 16 Crockford base32 chars
  let out = "";
  for (let i = 0; i < 10; i += 5) {
    const b0 = bytes[i] ?? 0;
    const b1 = bytes[i + 1] ?? 0;
    const b2 = bytes[i + 2] ?? 0;
    const b3 = bytes[i + 3] ?? 0;
    const b4 = bytes[i + 4] ?? 0;

    out += CROCKFORD_ALPHABET[(b0 & 0xf8) >> 3]!;
    out += CROCKFORD_ALPHABET[((b0 & 0x07) << 2) | ((b1 & 0xc0) >> 6)]!;
    out += CROCKFORD_ALPHABET[(b1 & 0x3e) >> 1]!;
    out += CROCKFORD_ALPHABET[((b1 & 0x01) << 4) | ((b2 & 0xf0) >> 4)]!;
    out += CROCKFORD_ALPHABET[((b2 & 0x0f) << 1) | ((b3 & 0x80) >> 7)]!;
    out += CROCKFORD_ALPHABET[(b3 & 0x7c) >> 2]!;
    out += CROCKFORD_ALPHABET[((b3 & 0x03) << 3) | ((b4 & 0xe0) >> 5)]!;
    out += CROCKFORD_ALPHABET[b4 & 0x1f]!;
  }
  return out;
}

function incrementBytes(bytes: Uint8Array): void {
  for (let i = bytes.length - 1; i >= 0; i--) {
    const val = bytes[i]!;
    if (val < 255) {
      bytes[i] = val + 1;
      return;
    }
    bytes[i] = 0;
  }
}

/**
 * Monotonic, URL-safe, lexicographically sortable 26-char ULID generator.
 * Works identically in Browser, Web Workers, and Node 20+.
 */
export function createUlid(timestampMs: number = Date.now()): string {
  if (timestampMs === lastTime) {
    incrementBytes(lastRandom);
  } else {
    lastTime = timestampMs;
    lastRandom = new Uint8Array(10);
    globalThis.crypto.getRandomValues(lastRandom);
  }
  return encodeTime(timestampMs) + encodeRandom(lastRandom);
}
