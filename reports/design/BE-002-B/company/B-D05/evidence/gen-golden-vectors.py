#!/usr/bin/env python3
"""B-D05 freeze evidence: deterministic golden-vector generator (alpha === 1).

Only the standard library is used.  The file emits golden-vectors-in.json with
the exact U53 bit pattern for j / 2^53, so the hex values cannot drift from the
declared integer j.

Requirement coverage (freeze instruction section 2.2):
  * S01 two adjacent lattice points;
  * n = 11, j = 8188362958855447 (historical boundary offset);
  * U = 0 and U = uMax;
  * n = 1;
  * n = MAX_SAFE_INTEGER;
  * a, b at the safe-integer ceiling.

Usage:  python gen-golden-vectors.py
"""

from __future__ import annotations

import json
import struct
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE / "golden-vectors-in.json"

POW2_53 = 1 << 53
U_MAX_J = POW2_53 - 1
MAX_SAFE = POW2_53 - 1
ALPHA_ONE_BITS = "0x3ff0000000000000"

# S01 configuration reused from the R1 cross-runtime vector pack (CR_SMP_047/048).
S01_A = 1
S01_B = 9007199187631986
S01_J1 = 4503599660924999
S01_J2 = 4503599660925000

# Historical B-D05 boundary offset vector (n = 11).
N11_A = 161
N11_B = 171
N11_J = 8188362958855447

# a, b next to the safe-integer ceiling: n = 11.
NEAR_MAX_A = MAX_SAFE - 10
NEAR_MAX_B = MAX_SAFE


def u_hex(j: int) -> str:
    u = j / POW2_53
    return "0x" + struct.pack(">d", u).hex()


def case(vid: str, a: int, b: int, j: int, note: str) -> dict:
    n = b - a + 1
    assert 1 <= n <= MAX_SAFE, (vid, n)
    assert 0 <= j <= U_MAX_J, (vid, j)
    assert u_hex(j) != "", vid
    # Round-trip: the hex pattern must decode back to exactly j / 2^53.
    back = struct.unpack(">d", bytes.fromhex(u_hex(j)[2:]))[0]
    assert back * POW2_53 == j, (vid, j, back * POW2_53)
    return {
        "id": vid,
        "a": a,
        "b": b,
        "n": n,
        "alphaBits": ALPHA_ONE_BITS,
        "uBits": u_hex(j),
        "j": j,
        "note": note,
    }


def main() -> None:
    vectors = [
        case("G01", S01_A, S01_B, S01_J1, "S01 adjacent lattice point j1 (2^52 bucket skip)"),
        case("G02", S01_A, S01_B, S01_J2, "S01 adjacent lattice point j2; exact index 2^52"),
        case("G03", N11_A, N11_B, N11_J, "n=11 historical boundary offset j=8188362958855447"),
        case("G04", N11_A, N11_B, 0, "U=0 -> index 0, weight a"),
        case("G05", N11_A, N11_B, U_MAX_J, "U=uMax -> index n-1, weight b"),
        case("G06", N11_A, N11_A, 0, "n=1, U=0 -> index 0"),
        case("G07", N11_A, N11_A, U_MAX_J, "n=1, U=uMax -> index 0"),
        case("G08", 1, MAX_SAFE, 0, "n=MAX_SAFE_INTEGER, U=0"),
        case("G09", 1, MAX_SAFE, 1, "n=MAX_SAFE_INTEGER, U=2^-53"),
        case("G10", 1, MAX_SAFE, U_MAX_J, "n=MAX_SAFE_INTEGER, U=uMax"),
        case("G11", NEAR_MAX_A, NEAR_MAX_B, U_MAX_J, "a,b at safe ceiling, U=uMax -> weight b"),
        case("G12", NEAR_MAX_A, NEAR_MAX_B, N11_J, "a,b at safe ceiling, mid lattice point"),
    ]
    payload = {
        "schema": "b-d05-golden-vectors-v1",
        "generator": "gen-golden-vectors.py",
        "note": "alpha === 1 only; expectations are produced independently by ref_golden.py",
        "count": len(vectors),
        "vectors": vectors,
    }
    OUT.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"wrote {OUT} with {len(vectors)} golden vectors")
    for v in vectors:
        print(f"  {v['id']}: a={v['a']} b={v['b']} n={v['n']} j={v['j']} uBits={v['uBits']}")


if __name__ == "__main__":
    main()
