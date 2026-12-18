/**
 * IF-WX-PLAYABLE-V1 session-scoped identity provider.
 *
 * - Independent session domain per launch (never an old/formal domain, never tied to a real account).
 * - Unique player/epoch IDs and normal random seeds on every call; never a fixed seed.
 * - Entropy source priority: crypto.getRandomValues -> wx.getRandomValues (when synchronously usable)
 *   -> Math.random fallback mixed with runtime entropy (never a constant).
 * - Does not read wx.login / account / storage APIs.
 */
import type { Id, IdentityProvider } from '@idle-fishing/contracts';

export type SessionEntropySource = 'crypto.getRandomValues' | 'wx.getRandomValues' | 'math.random.fallback' | 'injected';

export interface SessionIdentityOptions {
  readonly byteSource?: (length: number) => Uint8Array;
}

export const WX_V1_SESSION_DOMAIN_PREFIX = 'wxv1dev.';

function uuidFromBytes(input: Uint8Array): string {
  const bytes = new Uint8Array(input.slice(0, 16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex: string[] = [];
  for (let i = 0; i < bytes.length; i += 1) {
    hex.push(bytes[i].toString(16).padStart(2, '0'));
  }
  const joined = hex.join('');
  return `${joined.slice(0, 8)}-${joined.slice(8, 12)}-${joined.slice(12, 16)}-${joined.slice(16, 20)}-${joined.slice(20, 32)}`;
}

function validateEntropy(bytes: Uint8Array, length: number): Uint8Array {
  if (!(bytes instanceof Uint8Array) || bytes.length < length) {
    throw new Error('SESSION_IDENTITY_ENTROPY_UNAVAILABLE:entropy source returned insufficient bytes');
  }
  return bytes.length === length ? bytes : new Uint8Array(bytes.slice(0, length));
}

function cryptoBytes(length: number): Uint8Array | null {
  const g = globalThis as unknown as { crypto?: { getRandomValues?: (array: Uint8Array) => Uint8Array } };
  if (!g.crypto || typeof g.crypto.getRandomValues !== 'function') return null;
  try {
    const out = new Uint8Array(length);
    const res = g.crypto.getRandomValues(out);
    const bytes = res instanceof Uint8Array ? res : out;
    return validateEntropy(bytes, length);
  } catch {
    return null;
  }
}

function wxBytes(length: number): Uint8Array | null {
  const g = globalThis as unknown as { wx?: { getRandomValues?: (options: { length: number }) => unknown } };
  if (!g.wx || typeof g.wx.getRandomValues !== 'function') return null;
  try {
    const res = g.wx.getRandomValues({ length }) as
      | ArrayBuffer
      | { randomValues?: ArrayBuffer | Uint8Array }
      | Uint8Array
      | undefined;
    let buffer: ArrayBuffer | Uint8Array | null = null;
    if (res instanceof ArrayBuffer) buffer = res;
    else if (res instanceof Uint8Array) buffer = res;
    else if (res && typeof res === 'object' && res.randomValues) buffer = res.randomValues;
    if (!buffer) return null;
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    return validateEntropy(bytes, length);
  } catch {
    return null;
  }
}

export class SessionIdentity implements IdentityProvider {
  private readonly source: SessionEntropySource;
  private readonly entropy: (length: number) => Uint8Array;
  private readonly sessionIdValue: Id;
  private fallbackCounter = 0;

  constructor(options: SessionIdentityOptions = {}) {
    if (options && typeof options.byteSource === 'function') {
      const injected = options.byteSource;
      this.source = 'injected';
      this.entropy = (length) => validateEntropy(injected(length), length);
    } else if (cryptoBytes(1) !== null) {
      this.source = 'crypto.getRandomValues';
      this.entropy = (length) => validateEntropy(cryptoBytes(length) ?? new Uint8Array(0), length);
    } else if (wxBytes(1) !== null) {
      this.source = 'wx.getRandomValues';
      this.entropy = (length) => validateEntropy(wxBytes(length) ?? new Uint8Array(0), length);
    } else {
      this.source = 'math.random.fallback';
      this.entropy = (length) => this.fallbackEntropy(length);
    }
    this.sessionIdValue = this.newId();
  }

  private fallbackEntropy(length: number): Uint8Array {
    const out = new Uint8Array(length);
    const g = globalThis as unknown as { performance?: { now?: () => number } };
    const perfNow = g.performance && typeof g.performance.now === 'function' ? g.performance.now() : 0;
    let mix = (Date.now() ^ Math.floor(perfNow * 1000) ^ (this.fallbackCounter += 1)) >>> 0;
    for (let i = 0; i < length; i += 1) {
      mix = (Math.imul(mix ^ (mix >>> 15), 0x2c1b3c6d) + 0x297a2d39) >>> 0;
      const r = Math.floor(Math.random() * 0x100000000) >>> 0;
      out[i] = ((mix ^ r) >>> ((i % 4) * 8)) & 0xff;
    }
    return out;
  }

  get sessionId(): Id {
    return this.sessionIdValue;
  }

  get sessionDomain(): Id {
    return `${WX_V1_SESSION_DOMAIN_PREFIX}${this.sessionIdValue}`;
  }

  get entropySource(): SessionEntropySource {
    return this.source;
  }

  newId(): Id {
    return uuidFromBytes(this.entropy(16));
  }

  seed32(): number {
    const bytes = this.entropy(4);
    const view = new DataView(bytes.buffer, bytes.byteOffset, 4);
    return view.getUint32(0, false) >>> 0;
  }
}
