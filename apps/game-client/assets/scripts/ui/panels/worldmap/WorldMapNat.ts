/**
 * FE-UI-002 B5-B Exact Decimal `Nat` Comparison & Arithmetic Helpers (Cocos-free).
 *
 * Strictly forbids JavaScript string ordering (`"9" > "50"`) and floating-point
 * coercion (`Number(gold)` loses precision beyond `Number.MAX_SAFE_INTEGER`).
 */

const DECIMAL_NAT_RE = /^\d+$/;

export function parseDecimalNat(value: string | undefined | null): bigint | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!DECIMAL_NAT_RE.test(trimmed)) return null;
  try {
    return BigInt(trimmed);
  } catch {
    return null;
  }
}

export function compareNat(a: string | undefined | null, b: string | undefined | null): -1 | 0 | 1 | null {
  const ba = parseDecimalNat(a);
  const bb = parseDecimalNat(b);
  if (ba === null || bb === null) return null;
  if (ba < bb) return -1;
  if (ba > bb) return 1;
  return 0;
}

export function isNatGte(a: string | undefined | null, b: string | undefined | null): boolean {
  const cmp = compareNat(a, b);
  return cmp !== null && cmp >= 0;
}

export function subtractNat(a: string | undefined | null, b: string | undefined | null): string | null {
  const ba = parseDecimalNat(a);
  const bb = parseDecimalNat(b);
  if (ba === null || bb === null || ba < bb) return null;
  return (ba - bb).toString(10);
}
