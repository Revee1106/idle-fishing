#!/usr/bin/env python3
"""B-D03 evidence: deterministic ratio test-vector generator.

Independent of the TypeScript prototype and of the production implementation.
Only the Python standard library is used.  The file produced here is the single
input set for both the exact Python reference and the TypeScript prototype
runner, so the two sides cannot disagree about what was tested.

K and D are written twice: as a JSON number (shortest round-trip decimal, which
both CPython and V8 parse back to the identical binary64) and as a C99 hex
float for human inspection and for `float.fromhex` re-parsing on the Python
side.  A is a Nat decimal string exactly as the production signature requires.

Usage:  python gen-vectors.py            (writes vectors-in.json next to it)
"""

from __future__ import annotations

import json
import random
import sys
from pathlib import Path

OUT = Path(__file__).with_name("vectors-in.json")

FLOAT_MAX = sys.float_info.max
FLOAT_MIN = sys.float_info.min
SUBNORMAL_MIN = 5e-324
MAX_NAT = str(int(FLOAT_MAX))  # exact integer value of DBL_MAX; float() stays finite


def hx(x: float) -> str:
    return float.hex(x)


def vec(vid: str, group: str, a: str, k: float, d: float, note: str = "") -> dict:
    for name, value in (("k", k), ("d", d)):
        assert isinstance(value, float) and value > 0 and value != float("inf"), (vid, name, value)
    return {
        "id": vid,
        "group": group,
        "a": a,
        "k": k,
        "d": d,
        "kHex": hx(k),
        "dHex": hx(d),
        "note": note,
    }


def main() -> None:
    vectors: list[dict] = []

    # ---- the four reported real-world counterexamples -----------------------
    vectors.append(vec("C1", "counterexample", str(10**308), 1e308, 2.0,
                       "10^308/(10^308+1e308*2) = 1/3; K*D overflows"))
    vectors.append(vec("C2", "counterexample", "1", 1e-100, 1e308,
                       "1/(1+1e-100*1e308) ~ 1e-208; current returns 1"))
    vectors.append(vec("C3", "counterexample", "1", 1e-308, 1e308,
                       "K*D ~ 1 so ratio ~ 0.5; current returns 1"))
    vectors.append(vec("C4", "counterexample", "1", 1e-300, 1e300,
                       "K*D ~ 1 so ratio ~ 0.5; current returns 1"))

    # ---- legitimate roundings to 1 -----------------------------------------
    vectors.append(vec("L1", "legit-one", "1", SUBNORMAL_MIN, 1.0,
                       "smallest subnormal: q = 4.94e-324 -> rounds to 1"))
    vectors.append(vec("L2", "legit-one", "1", 1e-320, 1.0,
                       "subnormal K: q << 2^-54 -> 1"))
    vectors.append(vec("L3", "legit-one", "1", 1e-200, 1e-200,
                       "K*D underflows to 0, q <= 2^-1075 -> 1"))
    vectors.append(vec("L4", "legit-one", "5", 1e-300, 1e-8,
                       "q = 2e-309, below half-ulp of 1 -> 1"))
    vectors.append(vec("L5", "legit-one", "1", 1e-17, 1.0,
                       "q = 1e-17 < 2^-54 -> 1"))
    vectors.append(vec("L6", "legit-one", MAX_NAT, 1.0, 1.0,
                       "A = DBL_MAX: q < 2^-53 -> 1"))
    vectors.append(vec("L7", "legit-one", MAX_NAT, 1e-100, 1e-100,
                       "q underflows, ratio indistinguishable from 1"))

    # ---- 1-ulp / boundary cases -------------------------------------------
    vectors.append(vec("B1", "boundary", "1", 1.0, 1e-16,
                       "q just above 2^-54: nearest double is 1-2^-53 or 1"))
    vectors.append(vec("B2", "boundary", "1", 1.0, 1e-15,
                       "q = 1e-15: prev(1)-scale result"))
    vectors.append(vec("B3", "boundary", str(2**53), 1.0, 1.0,
                       "q = 2^-53, denominator rounds: 1-ulp boundary"))
    vectors.append(vec("B4", "boundary", str(2**53 + 2), 1.0, 1.0,
                       "A > 2^53 still exactly representable"))
    vectors.append(vec("B5", "boundary", "1", FLOAT_MAX, 1.0,
                       "q = DBL_MAX -> 1/DBL_MAX, smallest normal-adjacent ratio"))
    vectors.append(vec("B6", "boundary", MAX_NAT, FLOAT_MAX, 1.0,
                       "q = 1 -> ~0.5, denominator would overflow"))
    vectors.append(vec("B7", "boundary", MAX_NAT, FLOAT_MAX, FLOAT_MAX,
                       "K*D overflows; exact ratio ~ 5.6e-309 (subnormal)"))
    vectors.append(vec("B8", "boundary", "1", 1e108, 1e200,
                       "K*D = 1e308 finite; ratio 1e-308 subnormal"))
    vectors.append(vec("B9", "boundary", "1", 1e308, 1e15,
                       "K*D = 1e323 overflows; ratio ~ 1e-323 subnormal"))
    vectors.append(vec("B10", "boundary", "1", 2.0**537, 2.0**538,
                       "K*D = 2^1075 exactly; 1/(1+2^1075) < 2^-1075 -> underflow"))
    vectors.append(vec("B11", "boundary", "1", 2.0**537, (2.0**52 - 1) * 2.0**486,
                       "K*D = 2^1075-2^1023; ratio just above 2^-1075 -> 2^-1074"))
    vectors.append(vec("B12", "boundary", "1", 2.0**537, 2.0**537,
                       "K*D = 2^1074; ratio just below 2^-1074 -> 2^-1074"))
    vectors.append(vec("B13", "boundary", "2", 2.0**537, 2.0**537,
                       "K*D = 2^1074, A=2 -> ~2^-1073"))
    vectors.append(vec("B14", "boundary", "1", 1e-308, 1.0,
                       "K subnormal, D=1: q ~ 1e-308 -> 1"))

    # ---- extremes that must stay NUMERIC_LIMIT -----------------------------
    vectors.append(vec("U1", "underflow", "1", 1e308, 1e308,
                       "ratio ~ 1e-616, below the binary64 range"))
    vectors.append(vec("U2", "underflow", "1", 1.7e308, 1.7e308,
                       "existing A-F01 expectation: NUMERIC_LIMIT"))
    vectors.append(vec("U3", "boundary", "1", 1e155, 1e155,
                       "ratio 1e-310 is representable, must NOT throw"))
    vectors.append(vec("U4", "underflow", "1", FLOAT_MAX, FLOAT_MAX,
                       "largest product, ratio ~ 3.1e-617 -> NUMERIC_LIMIT"))
    vectors.append(vec("U5", "underflow", "1", 1e200, 1e200,
                       "ratio 1e-400 -> NUMERIC_LIMIT"))

    # ---- ordinary inputs ---------------------------------------------------
    ordinary = [
        ("O01", "0", 100.0, 1.0, "A=0 short-circuit"),
        ("O02", "100", 100.0, 1.0, "M01-02: 1/2"),
        ("O03", "100", 100.0, 2.0, "1/3"),
        ("O04", "1", 1.0, 1.0, "1/2"),
        ("O05", "3", 7.0, 11.0, "small odd values"),
        ("O06", "1000000", 0.001, 1000.0, "scaled"),
        ("O07", "123456789", 0.5, 2.5, "typical"),
        ("O08", "9007199254740993", 1.0, 1.0, "Nat above 2^53"),
        ("O09", "123456789012345678901234567890", 3.25, 7.5, "big Nat"),
        ("O10", "1", 1e-3, 1e3, "K*D = 1"),
        ("O11", "1", 1e3, 1e3, "K*D = 1e6"),
        ("O12", "1", 1e300, 1e-300, "K*D ~ 1, opposite extremes"),
        ("O13", "7", 0.1, 0.1, "small product"),
        ("O14", "42", 1.0, 1.0, "42/43"),
        ("O15", str(10**30), 1.0, 1e30, "equal magnitudes"),
        ("O16", str(10**300), 1e6, 1.0, "A dominates"),
        ("O17", "1", 1e-6, 1e-6, "tiny product"),
        ("O18", "999999999999", 0.001, 0.001, "near one"),
        ("O19", "2", 2.0, 2.0, "2/6"),
        ("O20", "10", 0.5, 0.5, "10/10.25"),
        ("O21", "1", 1.7e308, 1e-308, "product ~ 1.7, no overflow"),
        ("O22", "5", 4.9e-324, 1e308, "MIN_VALUE * 1e308 ~ 4.9e-16"),
        ("O23", "17976931348623157", 0.5, 2.0, "17-digit A"),
        ("O24", "1", 2.2250738585072014e-308, 4.49423283715579e307, "min-normal * 2^? "),
    ]
    for vid, a, k, d, note in ordinary:
        vectors.append(vec(vid, "ordinary", a, k, d, note))

    # ---- seeded random ordinary inputs ------------------------------------
    rng = random.Random(20261202)
    for i in range(240):
        digits = rng.randint(1, 30)
        a = str(rng.randint(1, 10**digits - 1))
        k = 10.0 ** rng.uniform(-300.0, 300.0)
        k *= rng.uniform(1.0, 2.0)
        d = 10.0 ** rng.uniform(-300.0, 300.0)
        d *= rng.uniform(1.0, 2.0)
        if k > FLOAT_MAX:
            k = FLOAT_MAX
        if d > FLOAT_MAX:
            d = FLOAT_MAX
        vectors.append(vec(f"R{i:03d}", "random", a, k, d, "seeded random"))

    # ---- monotonicity grids ------------------------------------------------
    a_grid = sorted([
        1, 2, 3, 5, 10, 100, 1000, 10**4, 10**6, 10**9, 2**53 - 1, 2**53,
        2**53 + 2, 10**16, 2**54, 10**18, 10**30, 10**100, 10**200, 10**300,
    ])
    for i, a in enumerate(a_grid):
        vectors.append(vec(f"MA{i:02d}", "monoA", str(a), 0.75, 3.0, "A increasing"))

    k_grid = [
        SUBNORMAL_MIN, 1e-320, 1e-308, 1e-300, 1e-250, 1e-200, 1e-150,
        1e-100, 1e-50, 1e-20, 1e-10, 1e-5, 1e-3, 0.1, 0.5, 1.0, 2.0, 10.0,
        1e3, 1e6, 1e12, 1e50, 1e100, 1e150, 1e200, 1e250, 1e300, 1e307,
        FLOAT_MAX,
    ]
    for i, k in enumerate(k_grid):
        vectors.append(vec(f"MK{i:02d}", "monoK", "98765432109876543210", k, 1.5, "K increasing"))

    d_grid = [
        SUBNORMAL_MIN, 1e-320, 1e-308, 1e-300, 1e-200, 1e-100, 1e-50,
        1e-20, 1e-10, 1e-3, 0.1, 1.0, 2.0, 10.0, 1e3, 1e6, 1e12, 1e50,
        1e100, 1e150, 1e200, 1e250, 1e300, 1e307, FLOAT_MAX,
    ]
    for i, d in enumerate(d_grid):
        vectors.append(vec(f"MD{i:02d}", "monoD", "42", 0.25, d, "D increasing"))

    payload = {
        "generator": "gen-vectors.py",
        "seed": 20261202,
        "floatMax": FLOAT_MAX,
        "floatMinNormal": FLOAT_MIN,
        "subnormalMin": SUBNORMAL_MIN,
        "maxNat": MAX_NAT,
        "count": len(vectors),
        "vectors": vectors,
    }
    OUT.write_text(json.dumps(payload, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"wrote {OUT} with {len(vectors)} vectors")
    groups: dict[str, int] = {}
    for v in vectors:
        groups[v["group"]] = groups.get(v["group"], 0) + 1
    for name in sorted(groups):
        print(f"  {name:14s} {groups[name]}")


if __name__ == "__main__":
    main()
