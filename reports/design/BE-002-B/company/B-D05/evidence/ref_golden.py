#!/usr/bin/env python3
"""B-D05 freeze evidence: golden vectors for the alpha === 1 exact path.

INDEPENDENT reference.  No TypeScript/BigInt code is involved: the exact index is
computed with Python integers (n * j is an exact integer, floor division by 2^53
is exact).  `golden-exact-out.json` is therefore a genuine oracle for the
prototype under test, not a copy of its output.

Covers the freeze requirement:
  * S01 two adjacent lattice points (the 2^52 bucket skip);
  * n = 11, j = 8188362958855447 (historical B-D05 boundary offset);
  * U = 0 and U = uMax;
  * n = 1;
  * n = MAX_SAFE_INTEGER = 2^53 - 1;
  * a, b next to the safe-integer ceiling (final weight must stay a safe integer).

The input file is golden-vectors-in.json; the output is golden-exact-out.json.
alpha is always exactly 1 here (bit pattern 0x3ff0000000000000); the exact path
is applied for every legal n without any artificial enable threshold.

Usage:  python ref_golden.py
"""

from __future__ import annotations

import json
import struct
import sys
from fractions import Fraction
from pathlib import Path

HERE = Path(__file__).resolve().parent
IN = HERE / "golden-vectors-in.json"
OUT = HERE / "golden-exact-out.json"

POW2_53 = 1 << 53
MAX_SAFE_INTEGER = POW2_53 - 1


def hex_to_f64(hex_str: str) -> float:
    clean = hex_str[2:] if hex_str.startswith("0x") else hex_str
    return struct.unpack(">d", bytes.fromhex(clean))[0]


def f64_to_hex(x: float) -> str:
    return "0x" + struct.pack(">d", x).hex()


def main() -> None:
    pack = json.loads(IN.read_text(encoding="utf-8"))
    results = []
    failures = []
    for v in pack["vectors"]:
        vid = v["id"]
        a, b = int(v["a"]), int(v["b"])
        n = b - a + 1
        alpha = hex_to_f64(v["alphaBits"])
        u = hex_to_f64(v["uBits"])
        j_declared = int(v["j"])

        # The U53 lattice value must be exactly j / 2^53 (a dyadic with exponent -53).
        frac = Fraction(u)
        if frac != Fraction(j_declared, POW2_53):
            failures.append(f"{vid}: uBits is not the U53 value j/2^53 (j={j_declared})")
            continue
        if not (0 <= j_declared <= MAX_SAFE_INTEGER):
            failures.append(f"{vid}: j out of U53 range")
            continue
        if alpha != 1.0:
            failures.append(f"{vid}: golden vectors must use alpha === 1")
            continue
        if not (1 <= n <= MAX_SAFE_INTEGER):
            failures.append(f"{vid}: n={n} outside [1, 2^53-1]")
            continue

        # Exact integer arithmetic: floor(n * j / 2^53).
        exact_index = (n * j_declared) // POW2_53
        exact_weight = a + exact_index

        if exact_index < 0 or exact_index > n - 1:
            failures.append(f"{vid}: exact index {exact_index} outside [0, n-1]")
        if not (a <= exact_weight <= b):
            failures.append(f"{vid}: exact weight {exact_weight} outside [a, b]")
        if exact_weight > MAX_SAFE_INTEGER or exact_weight < 0:
            failures.append(f"{vid}: exact weight is not a safe integer")

        # Diagnostic context only: the pre-freeze binary64 expression, recorded so
        # the report can contrast it with the exact value.  It never feeds the
        # golden expectation.
        float_scaled = n * u

        results.append(
            {
                "id": vid,
                "a": a,
                "b": b,
                "n": n,
                "alphaBits": f64_to_hex(alpha),
                "uBits": f64_to_hex(u),
                "j": j_declared,
                "diagnosticFloatScaledHex": f64_to_hex(float_scaled),
                "diagnosticFloatIndex": int(float_scaled),
                "exactIndex": exact_index,
                "exactWeight": exact_weight,
                "exactNumerator": n * j_declared,
                "exactDenominator": POW2_53,
                "safeInteger": exact_weight <= MAX_SAFE_INTEGER,
                "note": v.get("note", ""),
            }
        )

    out = {
        "schema": "b-d05-golden-exact-v1",
        "generator": "ref_golden.py (Python int / Fraction only; independent of TypeScript BigInt)",
        "python": sys.version.split()[0],
        "maxSafeInteger": MAX_SAFE_INTEGER,
        "rule": "alpha === 1: exactIndex = floor(n * j / 2^53); exactWeight = a + exactIndex",
        "count": len(results),
        "failures": failures,
        "results": results,
    }
    OUT.write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"wrote {OUT}: {len(results)} golden results, failures={len(failures)}")
    for f in failures:
        print(f"  FAIL {f}")
    for r in results:
        print(f"  {r['id']}: n={r['n']} j={r['j']} exactIndex={r['exactIndex']} exactWeight={r['exactWeight']}")
    if failures:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
