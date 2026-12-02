#!/usr/bin/env python3
"""B-D04 evidence: independent exact reference for piecewise-linear curves.

Reference-only code.  It shares no algorithm with the TypeScript prototype:
curve values are evaluated with exact rational arithmetic (fractions.Fraction)
and the final binary64 comes from CPython's correctly-rounded int/int -> float.
No floating-point interpolation expression appears here.

For a query x:
  * x <= first.x -> first.y; x >= last.x -> last.y;
  * otherwise t = (x-a.x)/(b.x-a.x) exactly and y = a.y + (b.y-a.y)*t.

For a range [minX,maxX]:
  the maximum of a continuous piecewise-linear function on a closed interval is
  attained at an interval endpoint or at a control point inside the interval;
  the exact value at each candidate is computed as above (clamping outside the
  control-point domain) and the exact maximum is rounded once.

Usage:  python ref_lerp.py
"""

from __future__ import annotations

import json
import sys
from fractions import Fraction
from pathlib import Path

HERE = Path(__file__).resolve().parent
IN = HERE / "vectors-in.json"
OUT = HERE / "ref-out.json"


def y_exact(points: list[dict], x: float) -> Fraction:
    pts = [(Fraction(p["x"]), Fraction(p["y"])) for p in points]
    fx = Fraction(x)
    if fx <= pts[0][0]:
        return pts[0][1]
    if fx >= pts[-1][0]:
        return pts[-1][1]
    for i in range(1, len(pts)):
        ax, ay = pts[i - 1]
        bx, by = pts[i]
        if fx <= bx:
            t = (fx - ax) / (bx - ax)
            return ay + (by - ay) * t
    return pts[-1][1]


def max_exact(points: list[dict], min_x: float, max_x: float) -> Fraction:
    candidates = [y_exact(points, min_x), y_exact(points, max_x)]
    for p in points:
        if min_x < p["x"] < max_x:
            candidates.append(Fraction(p["y"]))
    best = candidates[0]
    for value in candidates[1:]:
        if value > best:
            best = value
    return best


def main() -> None:
    payload = json.loads(IN.read_text(encoding="utf-8"))
    vector_results = {}
    for v in payload["vectors"]:
        points = v["points"]
        if "query" in v:
            exact = y_exact(points, v["query"])
            rounded = float(exact)
            vector_results[v["id"]] = {
                "kind": "query",
                "x": v["query"],
                "rounded": rounded,
                "exact": str(exact),
            }
        else:
            min_x, max_x = v["range"]
            exact = max_exact(points, min_x, max_x)
            rounded = float(exact)
            vector_results[v["id"]] = {
                "kind": "range",
                "minX": min_x,
                "maxX": max_x,
                "rounded": rounded,
                "exact": str(exact),
            }
    scan_results = {}
    for scan in payload["scans"]:
        scan_results[scan["id"]] = {
            "rounded": [float(y_exact(scan["points"], x)) for x in scan["xs"]],
        }

    out = {
        "reference": "ref_lerp.py (exact Fraction interpolation; CPython correctly rounded int/int -> float)",
        "python": sys.version.split()[0],
        "semantics": "clamp outside control-point domain; exact linear interpolation inside; exact max at interval endpoints or interior control points",
        "vectorResults": vector_results,
        "scanResults": scan_results,
    }
    OUT.write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"wrote {OUT}: {len(vector_results)} vectors, {len(scan_results)} scans")
    for vid in ("P008", "P009", "P012", "P015", "P016", "L01", "L02", "L03"):
        row = vector_results[vid]
        print(f"  {vid}: {row['rounded']!r}  exact={row['exact'][:64]}{'...' if len(row['exact']) > 64 else ''}")


if __name__ == "__main__":
    main()
