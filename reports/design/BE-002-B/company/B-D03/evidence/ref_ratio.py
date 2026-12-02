#!/usr/bin/env python3
"""B-D03 evidence: independent exact reference for ratio(A,K,D).

Reference-only code.  It shares no algorithm with the TypeScript prototype: the
ratio is evaluated with exact rational arithmetic (`fractions.Fraction`) and the
final binary64 value comes from CPython's correctly-rounded integer division
(`float(Fraction)`), not from any scaled floating-point expression.

Contract semantics implemented here:
  * A is a Nat; it is first converted to binary64 exactly as the production
    gate does (`float(int(a))`), because doc 15 requires continuous formulas to
    convert their inputs to `number` and doc 16 keeps NUMERIC_LIMIT for a Nat
    that is not finitely representable.
  * K and D are the binary64 values parsed from vectors-in.json; the exact real
    product K*D (not a rounded product) is used.
  * ratio = A / (A + K*D), A = 0 -> 0.
  * If the exact value is strictly positive but rounds to 0.0 it is reported as
    UNDERFLOW, which is the case production must turn into NUMERIC_LIMIT.

For comparison the exact-Nat ratio is also computed (A stays an arbitrary
precision integer) so the report can quantify the (separate) effect of the
documented double conversion of A.

Usage:  python ref_ratio.py            (writes ref-out.json next to it)
"""

from __future__ import annotations

import json
import struct
import sys
from fractions import Fraction
from pathlib import Path

HERE = Path(__file__).resolve().parent
IN = HERE / "vectors-in.json"
OUT = HERE / "ref-out.json"

SMALL_GROUPS = {"counterexample", "legit-one", "boundary", "underflow", "ordinary"}


def bits(x: float) -> int:
    return struct.unpack(">Q", struct.pack(">d", x))[0]


def ulp_delta(x: float, y: float) -> int:
    """Distance in representable steps between two non-negative binary64 values."""
    if x == y:
        return 0
    return abs(bits(x) - bits(y))


def ratio_fraction(a: str, k: float, d: float, exact_nat: bool = False) -> Fraction:
    A = Fraction(int(a)) if exact_nat else Fraction(float(int(a)))
    if A == 0:
        return Fraction(0)
    K = Fraction(k)
    D = Fraction(d)
    return A / (A + K * D)


def main() -> None:
    payload = json.loads(IN.read_text(encoding="utf-8"))
    max_nat = payload["maxNat"]
    results = []
    worst_ulp = 0
    worst_id = ""
    underflows = []
    for v in payload["vectors"]:
        a, k, d = v["a"], v["k"], v["d"]
        # Hex cross-check: the JSON decimal must round-trip to the same binary64.
        assert float.fromhex(v["kHex"]) == k, (v["id"], "k hex mismatch")
        assert float.fromhex(v["dHex"]) == d, (v["id"], "d hex mismatch")
        exact = ratio_fraction(a, k, d)
        rounded = float(exact)
        status = "UNDERFLOW" if rounded == 0.0 and exact != 0 else "OK"
        exact_nat_value = ratio_fraction(a, k, d, exact_nat=True)
        rounded_exact_nat = float(exact_nat_value)
        delta = ulp_delta(rounded, rounded_exact_nat) if status == "OK" else None
        if status == "OK" and delta is not None and delta > worst_ulp:
            worst_ulp, worst_id = delta, v["id"]
        if status == "UNDERFLOW":
            underflows.append(v["id"])
        entry = {
            "id": v["id"],
            "group": v["group"],
            "a": a,
            "kHex": v["kHex"],
            "dHex": v["dHex"],
            "status": status,
            "rounded": rounded if status == "OK" else None,
            "roundedExactNat": rounded_exact_nat if rounded_exact_nat != 0.0 else None,
            "ulpFromExactNat": delta,
        }
        if v["group"] in SMALL_GROUPS:
            entry["exactNum"] = str(exact.numerator)
            entry["exactDen"] = str(exact.denominator)
        results.append(entry)

    # Exact decimal expectations for the four reported counterexamples: the
    # literals in the report (10^-100, 10^308, ...) are exact decimals, so the
    # decimal-arithmetic answers are recorded separately from binary64 ones.
    decimal_cases = {
        "C1": (Fraction(10**308), Fraction(10**308), Fraction(2)),
        "C2": (Fraction(1), Fraction(1, 10**100), Fraction(10**308)),
        "C3": (Fraction(1), Fraction(1, 10**308), Fraction(10**308)),
        "C4": (Fraction(1), Fraction(1, 10**300), Fraction(10**300)),
    }
    decimal_expectations = {}
    for cid, (A, K, D) in decimal_cases.items():
        exact = A / (A + K * D)
        decimal_expectations[cid] = {
            "exact": str(exact),
            "asFloat": float(exact),
            "approx": float(exact),
        }

    summary = {
        "total": len(results),
        "ok": sum(1 for r in results if r["status"] == "OK"),
        "underflow": len(underflows),
        "underflowIds": underflows,
        "maxUlpFromExactNat": worst_ulp,
        "maxUlpVector": worst_id,
        "maxNatFinite": float(int(max_nat)) == sys.float_info.max,
    }
    out = {
        "reference": "ref_ratio.py (Fraction exact arithmetic, CPython correctly rounded int/int -> float)",
        "python": sys.version.split()[0],
        "floatMax": sys.float_info.max,
        "semantics": "A -> binary64 once; exact K*D; >=1 correct rounding; UNDERFLOW means exact>0 but rounds to 0.0",
        "summary": summary,
        "decimalExpectations": decimal_expectations,
        "results": results,
    }
    OUT.write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")

    print(f"wrote {OUT} with {len(results)} reference results")
    print(f"python {sys.version.split()[0]}  floatMax={sys.float_info.max!r}")
    print(f"OK={summary['ok']} UNDERFLOW={summary['underflow']} {underflows}")
    print(f"max |rounded - exactNatRounded| = {worst_ulp} ulp at {worst_id}")
    for cid in ("C1", "C2", "C3", "C4"):
        exp = decimal_expectations[cid]
        r = next(x for x in results if x["id"] == cid)
        print(
            f"{cid}: decimalExact={exp['exact']}  decimalFloat={exp['asFloat']!r}  "
            f"binary64ExactRounded={r['rounded']!r}  status={r['status']}"
        )


if __name__ == "__main__":
    main()
