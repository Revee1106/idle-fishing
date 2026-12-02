#!/usr/bin/env python3
"""B-D04 evidence: deterministic curve vectors for the interpolation / static
maximum study.

Independent of the TypeScript prototype and of the production implementation.
Only the standard library is used.  The produced file is the single input set
for the exact Python reference (ref_lerp.py) and for the TypeScript runner
(run-lerp.ts), so both sides test exactly the same inputs.

Groups:
  probe        P008-P017 (reuse of the recorded probe inputs; generic tool)
  hit          exact first / middle / last control-point hits
  clamp        out-of-domain endpoint clamping
  linear       ordinary linear interpolation
  span         A-F03 x-span overflow vectors
  dyoverflow   opposite-sign y whose difference overflows (generic tool only;
               not reachable through the formal CFG04 schema, which keeps y
               positive/non-negative)
  extreme      DBL_MAX constants, magnitude disparity, subnormals
  legal        schema-legal positive-y curves, including the formal-config
               reachable defects used by the report
  static       interval maxima: endpoint / interior peak / clamped ends
  scans        dense points used to check monotonicity and static-max coverage

nonFinite vectors use string encoding ("INF", "-INF", "NAN") because JSON has
no NaN/Infinity.

Usage:  python gen-vectors.py
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

OUT = Path(__file__).with_name("vectors-in.json")
M = sys.float_info.max
BIG = 1.7e308


def vec(vid: str, group: str, points, query=None, rng=None, note: str = "", accepted=None) -> dict:
    entry = {"id": vid, "group": group, "points": [{"x": float(x), "y": float(y)} for x, y in points], "note": note}
    if query is not None:
        entry["query"] = float(query)
    if rng is not None:
        entry["range"] = [float(rng[0]), float(rng[1])]
    if accepted is not None:
        entry["accepted"] = float(accepted)
    return entry


def main() -> None:
    vectors: list[dict] = []

    # ---- P008-P017 (reused inputs) -----------------------------------------
    vectors.append(vec("P008", "probe", [(0, 1e308), (1, 1)], 1, note="exact last point, y 1e308 -> 1; current 0"))
    vectors.append(vec("P009", "probe", [(0, 1e308), (1, 1), (2, 5)], 1, note="exact middle point; current core 0"))
    vectors.append(vec("P010a", "probe", [(0, BIG), (1, -BIG)], 1, note="dy overflow, exact last point"))
    vectors.append(vec("P010b", "probe", [(0, BIG), (1, -BIG)], 0.5, note="dy overflow, midpoint"))
    vectors.append(vec("P011", "probe", [(0, 0.1), (3, 0.7)], 3, note="ordinary exact last point"))
    vectors.append(vec("P012", "probe", [(0, 1e308), (1, 1), (2, 5)], 1, note="config piecewiseYAt exact middle; current 0"))
    vectors.append(vec("P013", "probe", [(0, BIG), (1, 0), (2, 0)], 0.5, note="dy*dx finite"))
    vectors.append(vec("P014", "probe", [(0, BIG), (1, BIG)], rng=(0, 1), note="constant huge curve range"))
    vectors.append(vec("P015", "probe", [(0, -BIG), (2, BIG)], rng=(1, 2), note="current maxPiecewiseYInRange returns 0"))
    vectors.append(vec("P016", "probe", [(0, -BIG), (2, BIG)], 1, note="current returns Infinity"))
    vectors.append(vec("P017", "probe", [(0, 1e308), (2, 1e308)], rng=(0, 2), note="large but finite y"))

    # ---- exact hits --------------------------------------------------------
    for vid, q in (("H01", 0), ("H02", 50), ("H03", 100)):
        vectors.append(vec(vid, "hit", [(0, 10), (50, 15), (100, 20)], q, note="exact control point"))
    vectors.append(vec("H04", "hit", [(0, 1), (1, 1e308)], 0, note="exact first point"))
    vectors.append(vec("H05", "hit", [(0, 1e308), (1, 1), (2, 5)], 2, note="exact last point of 3"))
    for vid, q in (("H06", 4), ("H07", 5), ("H08", 6)):
        vectors.append(vec(vid, "hit", [(5, 7)], q, note="single-point curve"))
    vectors.append(vec("H09", "hit", [(5, 1e308)], 5, note="single huge point"))

    # ---- outside-domain clamping ------------------------------------------
    vectors.append(vec("C01", "clamp", [(0, 10), (100, 20)], -5))
    vectors.append(vec("C02", "clamp", [(0, 10), (100, 20)], 150))
    vectors.append(vec("C03", "clamp", [(0, 1e308), (10, 1)], 20))
    vectors.append(vec("C04", "clamp", [(0, 1e308), (10, 1)], -20))
    vectors.append(vec("C05", "clamp", [(0, 1), (10, 5)], -1e300, note="far clamp, large negative x"))
    vectors.append(vec("C06", "clamp", [(0, 1), (10, 5)], 1e300, note="far clamp, large positive x"))

    # ---- ordinary linear interpolation ------------------------------------
    vectors.append(vec("N01", "linear", [(0, 10), (100, 20)], 50))
    vectors.append(vec("N02", "linear", [(0, 10), (100, 20)], 25))
    vectors.append(vec("N03", "linear", [(0, -1), (10, 1)], 2.5))
    vectors.append(vec("N04", "linear", [(0, 1e-300), (10, 2e-300)], 5))
    vectors.append(vec("N05", "linear", [(0, 0), (1, 1e-300)], 0.5))

    # ---- A-F03 x-span overflow --------------------------------------------
    vectors.append(vec("S01", "span", [(-M, 0), (M, 1)], 0, note="A-F03 original"))
    vectors.append(vec("S02", "span", [(-M, 0), (M, 1)], -M / 2, note="A-F03 quarter"))
    vectors.append(vec("S03", "span", [(-M, 0), (M, 1)], M / 2, note="A-F03 three quarters"))
    vectors.append(vec("S04", "span", [(-M, 0), (M, 1)], -M, note="A-F03 exact first"))
    vectors.append(vec("S05", "span", [(-M, 0), (M, 1)], M, note="A-F03 exact last"))
    vectors.append(vec("S06", "span", [(-M, 0), (M, 1)], rng=(-M / 2, M / 2), note="A-F03 range max"))

    # ---- y-difference overflow (generic tool, negative y) -----------------
    vectors.append(vec("Y01", "dyoverflow", [(0, BIG), (1, -BIG)], 0.5))
    vectors.append(vec("Y02", "dyoverflow", [(0, BIG), (1, -BIG)], 0.75))
    vectors.append(vec("Y03", "dyoverflow", [(0, BIG), (1, -BIG)], 1))
    vectors.append(vec("Y04", "dyoverflow", [(0, -BIG), (2, BIG)], 1, note="P016 input"))
    vectors.append(vec("Y05", "dyoverflow", [(0, BIG), (2, -BIG)], rng=(0, 2)))
    vectors.append(vec("Y06", "dyoverflow", [(0, -BIG), (2, BIG)], rng=(0, 2)))

    # ---- extreme constants / disparity / subnormal ------------------------
    vectors.append(vec("X01", "extreme", [(0, BIG), (10, BIG)], 5))
    vectors.append(vec("X02", "extreme", [(0, BIG), (10, BIG)], rng=(2, 8)))
    vectors.append(vec("X03", "extreme", [(0, 1e308), (1, 1)], 0.5, note="magnitude disparity midpoint"))
    vectors.append(vec("X04", "extreme", [(0, 1e308), (1, 1)], 0.75))
    vectors.append(vec("X05", "extreme", [(0, 1e308), (1, 1)], 1 - 2.0**-53, note="one ulp below the exact hit"))
    vectors.append(vec("X06", "extreme", [(0, 1), (1, 1e308)], 2.0**-53, note="reverse disparity"))
    vectors.append(vec("X07", "extreme", [(0, 1e308), (1, 1), (2, 1e308)], 1, note="valley exact hit"))
    vectors.append(vec("X08", "extreme", [(0, 1e308), (1, 1), (2, 1e308)], rng=(0, 2)))
    vectors.append(vec("X09", "extreme", [(0, 0), (10, 0)], rng=(-5, 15), note="all-zero curve"))
    vectors.append(vec("X10", "extreme", [(0, 5e-324), (10, 1e-323)], 5, note="subnormal y"))
    vectors.append(vec("X11", "extreme", [(0, 1e-308), (10, 2e-308)], 5, note="near-min-normal y"))

    # ---- schema-legal positive-y curves (formal CFG04) -------------------
    vectors.append(vec("L01", "legal", [(1, 0), (11, 1e308)], rng=(1, 10),
                       note="legal fightBaseMs; current static max 0 because dy*dx overflows"))
    vectors.append(vec("L02", "legal", [(1, 1e308), (11, 0)], rng=(10, 11),
                       note="legal fightBaseMs; current static max 0 because dy*dx overflows"))
    vectors.append(vec("L03", "legal", [(1, 1e308), (2, 1)], 2,
                       note="legal exact last hit; current core 0, current config 1"))
    vectors.append(vec("L04", "legal", [(1, 1e308), (2, 1), (3, 5)], 2,
                       note="legal exact middle hit; current 0 in both implementations"))
    vectors.append(vec("L05", "legal", [(1, 1e308), (1000001, 1)], 999999,
                       note="runtime integer query one gram before the endpoint"))
    vectors.append(vec("L06", "legal", [(50, 1000), (120, 53000), (199, 1000)], rng=(50, 199),
                       note="R3-N02 interior peak"))
    vectors.append(vec("L07", "legal", [(1, 500000), (2, 500000)], rng=(1, 2),
                       note="R3-N02 constant at the hard limit"))
    vectors.append(vec("L08", "legal", [(1, 54000)], rng=(1, 1),
                       note="R3-N02 single point at the limit"))
    vectors.append(vec("L09", "legal", [(0, 5), (10, 10)], rng=(20, 30), note="curve left of range"))
    vectors.append(vec("L10", "legal", [(0, 5), (10, 10)], rng=(-30, -20), note="curve right of range"))
    vectors.append(vec("L11", "legal", [(1, 1e308), (2, 1), (3, 5)], rng=(1, 3)))
    vectors.append(vec("L12", "legal", [(1, 1e308), (2, 1), (3, 5)], rng=(1.5, 3)))
    vectors.append(vec("L13", "legal", [(1, 1e308), (2, 1), (3, 5)], rng=(2.5, 3)))
    vectors.append(vec("L14", "legal", [(1, 1e308), (2, 1)], 1.5))
    vectors.append(vec("L15", "legal", [(1, 1), (2, 1e308)], 1.5))
    vectors.append(vec("L16", "legal", [(1, 1e308), (1000001, 1)], rng=(1, 1000001)))

    # ---- static maxima, ordinary ----------------------------------------
    vectors.append(vec("M01", "static", [(0, 0), (100, 1000)], rng=(10, 90), note="maximum at the right range endpoint"))
    vectors.append(vec("M02", "static", [(0, 1000), (100, 0)], rng=(10, 90), note="maximum at the left range endpoint"))
    vectors.append(vec("M03", "static", [(0, 0), (50, 1000), (100, 0)], rng=(10, 90), note="interior control point"))
    vectors.append(vec("M04", "static", [(0, 1000), (100, 0)], rng=(100, 200), note="range entirely right of the domain"))
    vectors.append(vec("M05", "static", [(0, 5), (10, 10)], rng=(3, 3), note="degenerate range"))
    vectors.append(vec("M06", "static", [(0, 1), (10, 2)], rng=(0, 0)))
    vectors.append(vec("M07", "static", [(0, 1), (10, 2)], rng=(10, 10)))
    vectors.append(vec("M08", "static", [(0, 0), (10, 10)], rng=(-5, 15), note="both clamps"))
    vectors.append(vec("M09", "static", [(0, 10), (10, 0)], rng=(-5, 15)))
    vectors.append(vec("M10", "static", [(0, 1000), (100, 0)], rng=(10, 90)))

    # ---- independent-review counterexamples and underflow guards ----------
    vectors.append(vec("R01", "accepted-limit", [(0, 0), (2, 1e308)], 5e-324, accepted=0.0,
                       note="review A: fraction t = MIN_VALUE/2 underflows; exact 2.4703282292062327e-16"))
    vectors.append(vec("R02", "review", [(0, -1), (1, 1.0000000000000002)], 0.5,
                       note="review B: 2*0.5 cancels the 2^-52 bit in dy; exact 1.1102230246251565e-16"))
    vectors.append(vec("R03", "accepted-limit", [(0, 0), (2, -1e308)], 5e-324, accepted=0.0,
                       note="review A with negative endpoint"))
    vectors.append(vec("R04", "accepted-limit", [(-M, 1e308), (2, 0)], 1.9999999999999998, accepted=0.0,
                       note="s-side fraction underflow with an overflowed span"))
    vectors.append(vec("R05", "review", [(0, -1), (1, 1.0000000000000002)], 0.25,
                       note="review B off midpoint"))
    vectors.append(vec("R06", "review", [(0, -1e308), (1, 1e308)], 0.5,
                       note="opposite signs cancel exactly to zero"))
    vectors.append(vec("R07", "review", [(0, 0), (2, 1e308)], 1e-320,
                       note="fraction just above the underflow threshold"))
    vectors.append(vec("R08", "review", [(0, 0), (2, 1e308)], 1e-300,
                       note="fraction far above the underflow threshold"))

    # R09 (second review): rescaled-span fraction rounds to 0 for x1, while the
    # neighbouring double x2 gets a tiny nonzero fraction.  A guard on t===0
    # broke monotonicity, so R2 removed the guards and accepts the anchor value.
    R09_AX = -6.452489555564349e307
    R09_BX = 1.1689263966453524e308
    R09_X1 = -6.452489555564348e307
    R09_X2 = -6.452489555564347e307
    vectors.append(vec("R09a", "review", [(R09_AX, -1), (R09_BX, 0.01)], R09_X1,
                       note="rescaled t=0 artifact; exact -0.9999999999999999; runtime anchor -1"))
    vectors.append(vec("R09b", "review", [(R09_AX, -1), (R09_BX, 0.01)], R09_X2,
                       note="neighbouring double with tiny nonzero t; exact -0.9999999999999999"))
    vectors.append(vec("R09r", "review", [(R09_AX, -1), (R09_BX, 0.01)], rng=(R09_AX, R09_X2),
                       note="range whose exact max is above the anchor; static max must cover x1"))

    # R10: s=0 mirror path (x near the right endpoint, rescaled span).
    R10_AX = -1.1689263966453524e308
    R10_BX = 6.452489555564349e307
    R10_X1 = 6.452489555564347e307
    R10_X2 = 6.452489555564348e307
    vectors.append(vec("R10a", "review", [(R10_AX, 0.01), (R10_BX, -1)], R10_X1,
                       note="mirror s=0 artifact near the right endpoint"))
    vectors.append(vec("R10b", "review", [(R10_AX, 0.01), (R10_BX, -1)], R10_X2,
                       note="mirror neighbouring double"))
    vectors.append(vec("R10r", "review", [(R10_AX, 0.01), (R10_BX, -1)], rng=(R10_AX, R10_X2),
                       note="mirror range coverage"))

    # ---- non-finite inputs (encoded) -------------------------------------
    non_finite = [
        {"id": "NF01", "group": "nonfinite", "points": [["0", "INF"], ["1", "1"]], "query": "0.5"},
        {"id": "NF02", "group": "nonfinite", "points": [["0", "1"], ["1", "NAN"]], "query": "0.5"},
        {"id": "NF03", "group": "nonfinite", "points": [["0", "INF"], ["1", "1"]], "range": ["0", "1"]},
        {"id": "NF04", "group": "nonfinite", "points": [], "range": ["0", "1"]},
        {"id": "NF05", "group": "nonfinite", "points": [["10", "1"], ["0", "2"]], "query": "5"},
        {"id": "NF06", "group": "nonfinite", "points": [["0", "1"], ["10", "2"]], "range": ["5", "4"]},
        {"id": "NF07", "group": "nonfinite", "points": [["0", "1"], ["10", "2"]], "range": ["0", "INF"]},
        {"id": "NF08", "group": "nonfinite", "points": [["0", "1"], ["10", "2"]], "query": "INF"},
    ]

    # ---- dense scans ------------------------------------------------------
    def lin(a: float, b: float, n: int = 129) -> list[float]:
        return [a + (b - a) * i / (n - 1) for i in range(n)]

    scans = [
        {"id": "SC01", "direction": "increasing", "points": [(0, 0), (10, 1e308)], "xs": lin(0, 10)},
        {"id": "SC02", "direction": "decreasing", "points": [(0, 1e308), (10, 0)], "xs": lin(0, 10)},
        {"id": "SC03", "direction": "increasing", "points": [(-M, 0), (M, 1)], "xs": [M * (i / 64 - 1) for i in range(129)]},
        {"id": "SC04", "direction": "decreasing", "points": [(0, 1e308), (1, 1)], "xs": lin(0, 1)},
        {"id": "SC05", "direction": "increasing", "points": [(0, 5e-324), (10, 1e-323)], "xs": lin(0, 10)},
        {"id": "SC06", "direction": "none", "points": [(0, 0), (5, 1e308), (10, 0)], "xs": lin(0, 10)},
        # R2: no underflow guards remain, so these scans only check monotonicity
        # and static coverage; their reference values are accepted limits.
        {"id": "SC07", "direction": "increasing", "points": [(0, 0), (2, 1e308)],
         "xs": [5e-324 * (2.0 ** k) for k in range(0, 41)], "accepted": True},
        {"id": "SC08", "direction": "decreasing", "points": [(0, 0), (2, -1e308)],
         "xs": [5e-324 * (2.0 ** k) for k in range(0, 41)], "accepted": True},
        {"id": "SC09", "direction": "increasing", "points": [(R09_AX, -1), (R09_BX, 0.01)],
         "xs": [R09_X1, R09_X2]},
        {"id": "SC10", "direction": "decreasing", "points": [(R10_AX, 0.01), (R10_BX, -1)],
         "xs": [R10_X1, R10_X2]},
    ]
    for scan in scans:
        scan["points"] = [{"x": float(x), "y": float(y)} for x, y in scan["points"]]

    # Sign policy vectors: an exact hit preserves a stored -0, every computed
    # zero is normalised to +0.  Handled by the TypeScript side only.
    sign_vectors = [
        {"id": "Z01", "points": [{"x": 0, "y": -0.0}, {"x": 10, "y": -0.0}], "query": 0, "expect": "minus0"},
        {"id": "Z02", "points": [{"x": 0, "y": -0.0}, {"x": 10, "y": -0.0}], "query": 5, "expect": "plus0"},
        {"id": "Z03", "points": [{"x": 0, "y": -0.0}, {"x": 10, "y": -0.0}], "range": [2, 8], "expect": "plus0"},
        {"id": "Z04", "points": [{"x": 0, "y": -1}, {"x": 10, "y": 1}], "query": 5, "expect": "plus0"},
        {"id": "Z05", "points": [{"x": 0, "y": -0.0}, {"x": 10, "y": 0.0}], "query": 0, "expect": "minus0"},
    ]

    payload = {
        "generator": "gen-vectors.py",
        "floatMax": M,
        "vectors": vectors,
        "nonFinite": non_finite,
        "scans": scans,
        "signVectors": sign_vectors,
    }
    OUT.write_text(json.dumps(payload, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"wrote {OUT}: {len(vectors)} finite vectors, {len(non_finite)} non-finite, {len(scans)} scans")
    groups: dict[str, int] = {}
    for v in vectors:
        groups[v["group"]] = groups.get(v["group"], 0) + 1
    for name in sorted(groups):
        print(f"  {name:12s} {groups[name]}")


if __name__ == "__main__":
    main()
