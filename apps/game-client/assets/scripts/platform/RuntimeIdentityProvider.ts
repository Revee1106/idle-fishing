/**
 * FE-003-B Formal Platform IdentityProvider (DESIGN_DISPOSITION §2.4).
 *
 * Guarantees:
 * - Relies strictly on verified crypto randomness (`crypto.randomUUID` / `crypto.getRandomValues`).
 * - NEVER falls back to unverified `Date.now() + counter`.
 * - If reliable crypto capability is absent, `isSupported()` returns false and formal assembly
 *   must fail closed (`IDENTITY_PROVIDER_UNAVAILABLE`).
 * - Does not claim server-authoritative authentication or anti-cheat.
 */
import type { Id, IdentityProvider } from '@idle-fishing/contracts';

interface CryptoLike {
  randomUUID?: () => string;
  getRandomValues?: <T extends ArrayBufferView>(array: T) => T;
}

function getCryptoLike(): CryptoLike | null {
  const g = globalThis as { crypto?: CryptoLike };
  if (g.crypto && typeof g.crypto === 'object') {
    return g.crypto;
  }
  return null;
}

function formatUuidV4FromBytes(bytes: Uint8Array): string {
  const b = new Uint8Array(bytes);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const hex: string[] = [];
  for (let i = 0; i < b.length; i += 1) {
    hex.push(b[i].toString(16).padStart(2, '0'));
  }
  return (
    `${hex.slice(0, 4).join('')}-${hex.slice(4, 6).join('')}-${hex.slice(6, 8).join('')}-` +
    `${hex.slice(8, 10).join('')}-${hex.slice(10, 16).join('')}`
  );
}

export class RuntimeIdentityProvider implements IdentityProvider {
  static isSupported(): boolean {
    const c = getCryptoLike();
    return Boolean(c && typeof c.getRandomValues === 'function');
  }

  newId(): Id {
    const c = getCryptoLike();
    if (!c) {
      throw new Error('IDENTITY_PROVIDER_UNAVAILABLE: global crypto capability is missing');
    }
    if (typeof c.randomUUID === 'function') {
      const id = c.randomUUID();
      if (typeof id === 'string' && id.length > 0) {
        return id;
      }
    }
    if (typeof c.getRandomValues === 'function') {
      const bytes = new Uint8Array(16);
      c.getRandomValues(bytes);
      return formatUuidV4FromBytes(bytes);
    }
    throw new Error('IDENTITY_PROVIDER_UNAVAILABLE: reliable crypto UUID capability is missing');
  }

  seed32(): number {
    const c = getCryptoLike();
    if (!c || typeof c.getRandomValues !== 'function') {
      throw new Error('IDENTITY_PROVIDER_UNAVAILABLE: crypto.getRandomValues is missing for seed32');
    }
    const buf = new Uint32Array(1);
    c.getRandomValues(buf);
    return buf[0] >>> 0;
  }
}
