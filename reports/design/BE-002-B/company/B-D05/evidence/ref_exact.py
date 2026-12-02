# B-D05 independent high-precision reference verifier (ISS-008).
# Uses Python 3.14 + mpmath (dps=100 + rigorous interval arithmetic iv) + fractions.Fraction
# + CPython/MSVC libm math.pow for cross-libm comparison against Node/V8.
# Reads v8-experiments-out.json and writes ref-exact-out.json.

import json
import math
import platform
import struct
import sys
from fractions import Fraction
from pathlib import Path
import mpmath
from mpmath import iv, mp, mpf

mp.dps = 100
iv.dps = 100

HERE = Path(__file__).resolve().parent
V8_PATH = HERE / "v8-experiments-out.json"
OUT_PATH = HERE / "ref-exact-out.json"

POW2_53 = 2 ** 53
EPS = mpf(2) ** -53
U_MAX_MPF = 1 - EPS
U_MAX_F64 = 1.0 - 2.0 ** -53


def hex_to_f64(hex_str: str) -> float:
    clean = hex_str[2:] if hex_str.startswith("0x") else hex_str
    return struct.unpack(">d", bytes.fromhex(clean))[0]


def f64_to_hex(x: float) -> str:
    return "0x" + struct.pack(">d", x).hex()


def exact_sample_index(n: int, alpha_f64: float, j: int) -> dict:
    """
    Rigorous exact mathematical index floor(n * (j/2^53)^alpha) using mpmath interval
    arithmetic (iv, dps=100), importing alpha_f64 as its exact binary64 dyadic rational.
    """
    if j == 0:
        return {
            "exactPowStr": "0",
            "exactScaledStr": "0",
            "exactIndex": 0,
            "certified": True,
            "distToInt": "0 (exact integer)",
        }
    if alpha_f64 == 1.0:
        q_exact = Fraction(n * j, POW2_53)
        k_exact = q_exact.numerator // q_exact.denominator
        return {
            "exactPowStr": mp.nstr(mpf(j) / mpf(POW2_53), 30),
            "exactScaledStr": mp.nstr(mpf(n) * mpf(j) / mpf(POW2_53), 30),
            "exactIndex": k_exact,
            "certified": True,
            "distToInt": str(q_exact - k_exact),
        }
    u_iv = iv.mpf(j) / iv.mpf(POW2_53)
    a_iv = iv.mpf(alpha_f64)  # exact binary64 import
    n_iv = iv.mpf(n)
    p_iv = u_iv ** a_iv
    s_iv = n_iv * p_iv
    lo_floor = int(mp.floor(mpf(s_iv.a)))
    hi_floor = int(mp.floor(mpf(s_iv.b)))
    if lo_floor != hi_floor:
        # Escalate precision if ever near an exact integer
        old_iv_dps = iv.dps
        try:
            iv.dps = 300
            with mp.workdps(300):
                u_iv2 = iv.mpf(j) / iv.mpf(POW2_53)
                a_iv2 = iv.mpf(alpha_f64)
                s_iv2 = iv.mpf(n) * (u_iv2 ** a_iv2)
                lo_floor = int(mp.floor(mpf(s_iv2.a)))
                hi_floor = int(mp.floor(mpf(s_iv2.b)))
                if lo_floor != hi_floor:
                    raise RuntimeError(f"Undecided floor at dps=300: n={n}, alpha={alpha_f64!r}, j={j}")
                p_val = (mpf(j) / mpf(POW2_53)) ** mpf(alpha_f64)
                s_val = mpf(n) * p_val
                return {
                    "exactPowStr": mp.nstr(p_val, 30),
                    "exactScaledStr": mp.nstr(s_val, 30),
                    "exactIndex": lo_floor,
                    "certified": True,
                    "distToInt": mp.nstr(min(s_val - lo_floor, lo_floor + 1 - s_val), 8),
                }
        finally:
            iv.dps = old_iv_dps

    p_mid = (mpf(j) / mpf(POW2_53)) ** mpf(alpha_f64)
    s_mid = mpf(n) * p_mid
    return {
        "exactPowStr": mp.nstr(p_mid, 30),
        "exactScaledStr": mp.nstr(s_mid, 30),
        "exactIndex": lo_floor,
        "certified": True,
        "distToInt": mp.nstr(min(s_mid - lo_floor, lo_floor + 1 - s_mid), 8),
    }


def exact_span_check(n: int, alpha_f64: float) -> dict:
    if n <= 1:
        return {"firstOk": True, "lastOk": True, "accept": True, "firstSpanStr": "1", "lastSpanStr": "1"}
    a = mpf(alpha_f64)
    a_iv = iv.mpf(alpha_f64)
    a_star_iv = iv.log(1 - iv.mpf(1) / n) / iv.log(1 - iv.mpf(2) ** -53)
    b_star_iv = iv.log(iv.mpf(n)) / (53 * iv.log(iv.mpf(2)))
    if a_iv.b <= a_star_iv.a:
        last_ok = True
    elif a_iv.a > a_star_iv.b:
        last_ok = False
    else:
        raise RuntimeError(f"Undecided last span for n={n}, alpha={alpha_f64!r}")
    if a_iv.a >= b_star_iv.b:
        first_ok = True
    elif a_iv.b < b_star_iv.a:
        first_ok = False
    else:
        raise RuntimeError(f"Undecided first span for n={n}, alpha={alpha_f64!r}")
    first_span = mpf(n) ** (-1 / a)
    last_span = 1 - (1 - mpf(1) / n) ** (1 / a)
    return {
        "firstOk": first_ok,
        "lastOk": last_ok,
        "accept": first_ok and last_ok,
        "firstSpanStr": mp.nstr(first_span, 25),
        "lastSpanStr": mp.nstr(last_span, 25),
        "lastSpanMinusEpsStr": mp.nstr(last_span - EPS, 12),
    }


def is_prime_deterministic(n: int) -> bool:
    if n < 2:
        return False
    for p in (2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37):
        if n == p:
            return True
        if n % p == 0:
            return False
    # Deterministic Miller-Rabin for n < 2^64
    d = n - 1
    s = 0
    while d % 2 == 0:
        d //= 2
        s += 1
    for a in (2, 325, 9375, 28178, 450775, 9780504, 1795265022):
        if a % n == 0:
            continue
        x = pow(a, d, n)
        if x == 1 or x == n - 1:
            continue
        for _ in range(s - 1):
            x = pow(x, 2, n)
            if x == n - 1:
                break
        else:
            return False
    return True


def gf2_mat_vec(cols: list[int], vec: int) -> int:
    out = 0
    i = 0
    while vec:
        if vec & 1:
            out ^= cols[i]
        vec >>= 1
        i += 1
    return out


def gf2_mat_mul(A: list[int], B: list[int]) -> list[int]:
    return [gf2_mat_vec(A, b) for b in B]


def gf2_mat_pow(base: list[int], exp: int) -> list[int]:
    res = [1 << j for j in range(128)]
    cur = base[:]
    e = exp
    while e > 0:
        if e & 1:
            res = gf2_mat_mul(res, cur)
        e >>= 1
        if e > 0:
            cur = gf2_mat_mul(cur, cur)
    return res


def main():
    v8 = json.loads(V8_PATH.read_text(encoding="utf-8"))

    # --- 1. Topic 1: Exact rational check of U53 boundary cases ---
    t1_checks = []
    for row in v8["topic1_u53Lattice"]["boundaryCases"]:
        first = int(row["firstHex"], 16)
        second = int(row["secondHex"], 16)
        hi = first >> 5
        lo = second >> 6
        j = (hi << 26) + lo
        frac = Fraction(j, POW2_53)
        f64 = hex_to_f64(row["uBits"])
        f64_frac = Fraction(*f64.as_integer_ratio())
        t1_checks.append({
            "id": row["id"],
            "exactJ": str(j),
            "v8ExpectedJ": row["expectedJ"],
            "jMatches": str(j) == row["expectedJ"],
            "f64ExactEqualsFraction": f64_frac == frac,
            "strictlyLtOne": frac < 1,
        })

    # --- 2. Topic 2: Exact reference vs V8 for n=1,2,11,100,1000,near MAX_SAFE_INTEGER ---
    t2_checks = []
    for row in v8["topic2_theoreticalLattice"]:
        alpha = hex_to_f64(row["alphaBits"])
        n = row["n"]
        j = int(row["uJ"])
        ex = exact_sample_index(n, alpha, j)
        sp = exact_span_check(n, alpha)
        t2_checks.append({
            "id": row["id"],
            "n": n,
            "alpha": row["alpha"],
            "uJ": row["uJ"],
            "exactSpanAccept": sp["accept"],
            "bd01MatchesExact": (row["bd01Verdict"] == "ACCEPT") == sp["accept"],
            "exactIndex": ex["exactIndex"],
            "exactWeight": row["a"] + ex["exactIndex"],
            "v8RawIndex": row["rawIndex"],
            "v8ClampedIndex": row["clampedIndex"],
            "v8ClampedMatchesExact": row["clampedIndex"] == ex["exactIndex"],
            "exactScaledStr": ex["exactScaledStr"],
        })

    # --- 3. Topic 3.1: ISS-008 counterexample & neighborhood (exact vs V8 vs CPython/MSVC libm) ---
    iss008_ref = []
    for row in v8["topic3_1_iss008"]:
        alpha = hex_to_f64(row["alphaBits"])
        n = row["n"]
        j = POW2_53 - 1
        ex = exact_sample_index(n, alpha, j)
        sp = exact_span_check(n, alpha)
        py_pow = math.pow(U_MAX_F64, alpha)
        py_scaled = n * py_pow
        py_raw = math.floor(py_scaled)
        py_clamped = min(n - 1, max(0, py_raw))
        iss008_ref.append({
            "id": row["id"],
            "n": n,
            "alpha": row["alpha"],
            "alphaBits": row["alphaBits"],
            "exactSpan": sp,
            "bd01MatchesExact": (row["bd01Verdict"] == "ACCEPT") == sp["accept"],
            "exactPowStr": ex["exactPowStr"],
            "exactScaledStr": ex["exactScaledStr"],
            "exactIndex": ex["exactIndex"],
            "v8PowBits": row["powBits"],
            "v8PowVal": row["powVal"],
            "v8ScaledVal": row["scaledVal"],
            "v8RawIndex": row["rawIndex"],
            "v8ClampedIndex": row["clampedIndex"],
            "pyLibmPowBits": f64_to_hex(py_pow),
            "pyLibmPowVal": py_pow,
            "pyLibmRawIndex": py_raw,
            "pyLibmClampedIndex": py_clamped,
            "v8MatchesExactIndex": row["clampedIndex"] == ex["exactIndex"],
            "v8MatchesPyLibmPowBits": row["powBits"] == f64_to_hex(py_pow),
        })

    # --- 4. Topic 3.2: Small-alpha clamp scan exact verification & CPython libm comparison ---
    # Check exact (1 - 2^-53)^alpha vs midpoint 1 - 2^-54 around alpha = 0.5
    midpoint = 1 - mpf(2) ** -54
    half_down = math.nextafter(0.5, -math.inf)
    half_up = math.nextafter(0.5, math.inf)
    half_exact_analysis = []
    for label, al in [("nextDown(0.5)", half_down), ("0.5", 0.5), ("nextUp(0.5)", half_up)]:
        val = U_MAX_MPF ** mpf(al)
        py_p = math.pow(U_MAX_F64, al)
        half_exact_analysis.append({
            "label": label,
            "alpha": al,
            "alphaBits": f64_to_hex(al),
            "exactPowMinusMidpoint": mp.nstr(val - midpoint, 15),
            "exactGreaterThanMidpoint": bool(val > midpoint),
            "correctRoundingIsOne": bool(val > midpoint),
            "pyLibmPowIsOne": py_p == 1.0,
            "pyLibmPowBits": f64_to_hex(py_p),
        })

    small_alpha_ref_diffs = []
    small_alpha_checked = 0
    small_alpha_exact_all_in_last_bucket_at_umax = True
    small_alpha_clamp_only_fixes_overflow = True
    for row in v8["topic3_2_smallAlphaClamp"]["smallAlphaGrid"]:
        small_alpha_checked += 1
        alpha = hex_to_f64(row["alphaBits"])
        n = row["n"]
        j = int(row["uJ"])
        ex = exact_sample_index(n, alpha, j)
        sp = exact_span_check(n, alpha)
        py_p = math.pow(hex_to_f64(row["uBits"]), alpha)
        py_raw = math.floor(n * py_p)
        py_clamped = min(n - 1, max(0, py_raw))
        if row["uOffsetFromUmax"] == 0 and ex["exactIndex"] != n - 1:
            small_alpha_exact_all_in_last_bucket_at_umax = False
        if row["clampTriggered"] and ex["exactIndex"] != n - 1:
            small_alpha_clamp_only_fixes_overflow = False
        if (
            row["clampedIndex"] != ex["exactIndex"]
            or row["powIsOne"] != (py_p == 1.0)
            or (row["bd01Verdict"] == "ACCEPT") != sp["accept"]
        ):
            small_alpha_ref_diffs.append({
                "n": n,
                "alphaLabel": row["alphaLabel"],
                "uOffsetFromUmax": row["uOffsetFromUmax"],
                "exactIndex": ex["exactIndex"],
                "v8ClampedIndex": row["clampedIndex"],
                "v8PowIsOne": row["powIsOne"],
                "pyLibmPowIsOne": py_p == 1.0,
                "pyLibmClampedIndex": py_clamped,
            })

    # --- 5. Topic 3.3: Intermediate bucket exact vs V8 vs CPython libm ---
    mid_summary = []
    mid_diffs = []
    mid_total_points = 0
    mid_exact_disagreements = 0
    mid_libm_disagreements = 0
    for mp_block in v8["topic3_3_intermediateBuckets"]["midBucketProbePoints"]:
        n = mp_block["n"]
        alpha = hex_to_f64(mp_block["alphaBits"])
        b_idx = mp_block["boundaryBucket"]
        # Compute exact transition j* = ceil(2^53 * (b_idx / n)^(1/alpha))
        u_star = (mpf(b_idx) / mpf(n)) ** (1 / mpf(alpha))
        j_star_exact = int(mp.ceil(mpf(POW2_53) * u_star))
        if j_star_exact >= POW2_53:
            j_star_exact = POW2_53 - 1
        # Verify j_star_exact gives exactIndex >= b_idx and j_star_exact-1 gives < b_idx
        if j_star_exact > 0:
            while exact_sample_index(n, alpha, j_star_exact - 1)["exactIndex"] >= b_idx and j_star_exact > 0:
                j_star_exact -= 1
            while j_star_exact < POW2_53 and exact_sample_index(n, alpha, j_star_exact)["exactIndex"] < b_idx:
                j_star_exact += 1

        block_diffs = 0
        for wrow in mp_block["window"]:
            mid_total_points += 1
            j = int(wrow["j"])
            ex = exact_sample_index(n, alpha, j)
            u_f64 = hex_to_f64(wrow["uBits"])
            py_clamped = min(n - 1, max(0, math.floor(n * math.pow(u_f64, alpha))))
            if wrow["clampedIndex"] != ex["exactIndex"]:
                mid_exact_disagreements += 1
                block_diffs += 1
                mid_diffs.append({
                    "specId": mp_block["specId"],
                    "n": n,
                    "alpha": mp_block["alpha"],
                    "boundaryBucket": b_idx,
                    "j": str(j),
                    "exactIndex": ex["exactIndex"],
                    "v8ClampedIndex": wrow["clampedIndex"],
                    "pyLibmClampedIndex": py_clamped,
                    "exactScaledStr": ex["exactScaledStr"],
                })
            if wrow["clampedIndex"] != py_clamped:
                mid_libm_disagreements += 1

        v8_j = int(mp_block["v8TransitionJ"])
        mid_summary.append({
            "specId": mp_block["specId"],
            "n": n,
            "alpha": mp_block["alpha"],
            "boundaryBucket": b_idx,
            "exactTransitionJ": str(j_star_exact),
            "v8TransitionJ": str(v8_j),
            "transitionJShiftV8MinusExact": v8_j - j_star_exact,
            "windowPointDiffs": block_diffs,
            "monotoneInWindow": mp_block["monotoneInWindow"],
        })

    # Tail & head scans exact comparison
    tail_head_comparison = []
    for scan_kind, key in [("tail", "extremeTailScans"), ("head", "extremeHeadScans")]:
        for sc in v8["topic3_3_intermediateBuckets"][key]:
            n = sc["n"]
            alpha = hex_to_f64(sc["alphaBits"])
            exact_seen = set()
            v8_seen = set()
            point_diffs = []
            for r in sc["rows"]:
                j = int(r["j"])
                ex = exact_sample_index(n, alpha, j)
                exact_seen.add(ex["exactIndex"])
                v8_seen.add(r["clampedIndex"])
                if ex["exactIndex"] != r["clampedIndex"]:
                    point_diffs.append({
                        "j": r["j"],
                        "exactIndex": ex["exactIndex"],
                        "v8ClampedIndex": r["clampedIndex"],
                    })
            tail_head_comparison.append({
                "scanKind": scan_kind,
                "id": sc["id"],
                "n": n,
                "alpha": sc["alpha"],
                "rowsChecked": len(sc["rows"]),
                "exactMinBucket": min(exact_seen),
                "exactMaxBucket": max(exact_seen),
                "v8MinBucket": min(v8_seen),
                "v8MaxBucket": max(v8_seen),
                "exactVsV8PointDiffCount": len(point_diffs),
                "pointDiffs": point_diffs,
            })

    # --- 5b. Topic 3.4 (R1): S01 / S02 / S02b independent exact + CPython/MSVC libm verification ---
    t34_ref = {}
    for key in ("s01", "s02", "s02bNode24"):
        rec = v8["topic3_4_bucketSkipAndOptionsABC"][key]
        n = rec["n"]
        alpha = hex_to_f64(rec["alphaBits"])
        j1 = int(rec["j1"])
        j2 = int(rec["j2"])
        sp = exact_span_check(n, alpha)
        ex1 = exact_sample_index(n, alpha, j1)
        ex2 = exact_sample_index(n, alpha, j2)
        py_s1 = n * math.pow(j1 / POW2_53, alpha)
        py_s2 = n * math.pow(j2 / POW2_53, alpha)
        py_i1 = min(n - 1, max(0, math.floor(py_s1)))
        py_i2 = min(n - 1, max(0, math.floor(py_s2)))
        t34_ref[key] = {
            "id": rec["id"],
            "n": n,
            "alpha": rec["alpha"],
            "alphaBits": rec["alphaBits"],
            "exactSpan": sp,
            "bd01MatchesExact": (rec["bd01Verdict"] == "ACCEPT") == sp["accept"],
            "j1": str(j1),
            "j2": str(j2),
            "exactScaled1": ex1["exactScaledStr"],
            "exactScaled2": ex2["exactScaledStr"],
            "exactIdx1": ex1["exactIndex"],
            "exactIdx2": ex2["exactIndex"],
            "exactJump": ex2["exactIndex"] - ex1["exactIndex"],
            "v8Node24Idx1": rec["floatPair"]["clamped1"],
            "v8Node24Idx2": rec["floatPair"]["clamped2"],
            "v8Node24Jump": rec["floatPair"]["clampedJump"],
            "optionCIdx1": rec["optionCPair"]["idx1"],
            "optionCIdx2": rec["optionCPair"]["idx2"],
            "optionCMatchesExact": (
                rec["optionCPair"]["idx1"] == ex1["exactIndex"]
                and rec["optionCPair"]["idx2"] == ex2["exactIndex"]
            ),
            "pyLibmScaled1": py_s1,
            "pyLibmScaled2": py_s2,
            "pyLibmIdx1": py_i1,
            "pyLibmIdx2": py_i2,
            "pyLibmJump": py_i2 - py_i1,
        }

    # --- 6. Topic 4: Independent Python verification of xoshiro128** GF(2)^128 full period ---
    cols_from_prod = [int(h, 16) for h in v8["topic4_xoshiroReachability"]["transitionColsHex"]]
    # Also independently build the transition matrix in Python from the doc 19 §3 specification
    def py_xoshiro_step(s0, s1, s2, s3):
        t = (s1 << 9) & 0xffffffff
        n2 = (s2 ^ s0) & 0xffffffff
        n3 = (s3 ^ s1) & 0xffffffff
        n1 = (s1 ^ n2) & 0xffffffff
        n0 = (s0 ^ n3) & 0xffffffff
        f2 = (n2 ^ t) & 0xffffffff
        f3 = (((n3 << 11) | (n3 >> 21)) & 0xffffffff)
        return n0, n1, f2, f3

    py_cols = []
    for bit in range(128):
        v = 1 << bit
        s0 = v & 0xffffffff
        s1 = (v >> 32) & 0xffffffff
        s2 = (v >> 64) & 0xffffffff
        s3 = (v >> 96) & 0xffffffff
        n0, n1, f2, f3 = py_xoshiro_step(s0, s1, s2, s3)
        py_cols.append(n0 | (n1 << 32) | (f2 << 64) | (f3 << 96))

    prod_matches_spec_matrix = cols_from_prod == py_cols
    P = (1 << 128) - 1
    primes = [3, 5, 17, 257, 641, 65537, 274177, 6700417, 67280421310721]
    all_prime_verified = all(is_prime_deterministic(q) for q in primes)
    prod_p = 1
    for q in primes:
        prod_p *= q
    factorization_ok = all_prime_verified and (prod_p == P)

    I = [1 << j for j in range(128)]
    t_full_I = gf2_mat_pow(cols_from_prod, P) == I
    t_proper_ok = all(gf2_mat_pow(cols_from_prod, P // q) != I for q in primes)
    cols2 = gf2_mat_mul(cols_from_prod, cols_from_prod)
    t2_full_I = gf2_mat_pow(cols2, P) == I
    t2_proper_ok = all(gf2_mat_pow(cols2, P // q) != I for q in primes)

    # --- 7. Cross-runtime vector comparison: Node/V8 vs CPython/MSVC libm ---
    cr_pack = json.loads((HERE / "cross-runtime-vectors.json").read_text(encoding="utf-8"))
    cr_v8 = json.loads((HERE / "cross-runtime-v8-out.json").read_text(encoding="utf-8"))
    v8_by_id = {r["id"]: r for r in cr_v8["sampleOutcomes"]}
    cr_pow_bit_diffs = []
    cr_raw_idx_diffs = []
    cr_clamped_idx_diffs = []
    for sv in cr_pack["sampleVectors"]:
        alpha = hex_to_f64(sv["alphaBits"])
        u = hex_to_f64(sv["uBits"])
        py_pow = math.pow(u, alpha)
        py_pow_hex = f64_to_hex(py_pow)
        py_raw = math.floor(sv["n"] * py_pow)
        py_clamped = min(sv["n"] - 1, max(0, py_raw))
        v8_r = v8_by_id[sv["id"]]
        if py_pow_hex != v8_r["powBits"]:
            cr_pow_bit_diffs.append({
                "id": sv["id"],
                "category": sv["category"],
                "n": sv["n"],
                "alpha": sv["alpha"],
                "v8PowBits": v8_r["powBits"],
                "pyLibmPowBits": py_pow_hex,
                "v8RawIdx": v8_r["rawIndex"],
                "pyLibmRawIdx": py_raw,
                "v8ClampedIdx": v8_r["clampedIndex"],
                "pyLibmClampedIdx": py_clamped,
            })
        if py_raw != v8_r["rawIndex"]:
            cr_raw_idx_diffs.append({
                "id": sv["id"],
                "category": sv["category"],
                "n": sv["n"],
                "alpha": sv["alpha"],
                "v8RawIdx": v8_r["rawIndex"],
                "pyLibmRawIdx": py_raw,
            })
        if py_clamped != v8_r["clampedIndex"]:
            cr_clamped_idx_diffs.append({
                "id": sv["id"],
                "category": sv["category"],
                "n": sv["n"],
                "alpha": sv["alpha"],
                "v8ClampedIdx": v8_r["clampedIndex"],
                "pyLibmClampedIdx": py_clamped,
            })

    out = {
        "meta": {
            "pythonVersion": sys.version.split()[0],
            "mpmathVersion": mpmath.__version__,
            "dps": mp.dps,
            "platform": platform.platform(),
        },
        "topic1_u53ExactRational": {
            "total": len(t1_checks),
            "allExactMatch": all(c["jMatches"] and c["f64ExactEqualsFraction"] and c["strictlyLtOne"] for c in t1_checks),
            "cases": t1_checks,
        },
        "topic2_theoreticalLatticeExact": {
            "total": len(t2_checks),
            "allBd01MatchExact": all(c["bd01MatchesExact"] for c in t2_checks),
            "cases": t2_checks,
        },
        "topic3_1_iss008Exact": iss008_ref,
        "topic3_2_smallAlphaExact": {
            "halfExactAnalysis": half_exact_analysis,
            "gridPointsChecked": small_alpha_checked,
            "exactAllInLastBucketAtUmax": small_alpha_exact_all_in_last_bucket_at_umax,
            "clampOnlyFixesOverflow": small_alpha_clamp_only_fixes_overflow,
            "diffsCount": len(small_alpha_ref_diffs),
            "diffs": small_alpha_ref_diffs,
        },
        "topic3_3_intermediateBucketsExact": {
            "totalWindowPointsChecked": mid_total_points,
            "v8VsExactPointDisagreements": mid_exact_disagreements,
            "v8VsPyLibmPointDisagreements": mid_libm_disagreements,
            "boundarySummary": mid_summary,
            "pointDisagreements": mid_diffs,
            "tailHeadComparison": tail_head_comparison,
        },
        "topic3_4_bucketSkipExact": t34_ref,
        "topic4_xoshiroPeriodPythonVerify": {
            "prodMatrixMatchesSpec": prod_matches_spec_matrix,
            "allPrimeFactorsVerified": all_prime_verified,
            "factorizationEquals2Pow128Minus1": factorization_ok,
            "tPowFullIsIdentity": t_full_I,
            "tAllProperDivisorsNonIdentity": t_proper_ok,
            "t2PowFullIsIdentity": t2_full_I,
            "t2AllProperDivisorsNonIdentity": t2_proper_ok,
            "independentFullPeriodProved": prod_matches_spec_matrix and factorization_ok and t_full_I and t_proper_ok and t2_full_I and t2_proper_ok,
        },
        "topic5_v8VsPyLibmCrossCompare": {
            "sampleVectorsCompared": len(cr_pack["sampleVectors"]),
            "powBitDiffCount": len(cr_pow_bit_diffs),
            "rawIndexDiffCount": len(cr_raw_idx_diffs),
            "clampedIndexDiffCount": len(cr_clamped_idx_diffs),
            "powBitDiffs": cr_pow_bit_diffs,
            "rawIndexDiffs": cr_raw_idx_diffs,
            "clampedIndexDiffs": cr_clamped_idx_diffs,
        },
    }

    OUT_PATH.write_text(json.dumps(out, indent=2) + "\n", encoding="utf-8")
    print("=== B-D05 Python/mpmath independent verification complete ===")
    print(f"Topic 1 U53 exact rational: {out['topic1_u53ExactRational']['allExactMatch']} ({out['topic1_u53ExactRational']['total']} cases)")
    print(f"Topic 2 theoretical lattice: B-D01==exact {out['topic2_theoreticalLatticeExact']['allBd01MatchExact']} ({out['topic2_theoreticalLatticeExact']['total']} cases)")
    c_iss = [r for r in iss008_ref if r["id"] == "ISS008_n11_counterexample"][0]
    print(f"Topic 3.1 ISS-008: exactSpanAccept={c_iss['exactSpan']['accept']}, exactIdx={c_iss['exactIndex']}, v8Idx={c_iss['v8ClampedIndex']}, pyLibmIdx={c_iss['pyLibmClampedIndex']}")
    print(f"Topic 3.2 small alpha: checked={small_alpha_checked}, exactAllLastAtUmax={small_alpha_exact_all_in_last_bucket_at_umax}, clampOnlyFixesOverflow={small_alpha_clamp_only_fixes_overflow}, diffs={len(small_alpha_ref_diffs)}")
    print(f"Topic 3.3 mid buckets: points={mid_total_points}, v8!=exact={mid_exact_disagreements}, v8!=pyLibm={mid_libm_disagreements}")
    print(f"Topic 3.4 S01: exactJump={t34_ref['s01']['exactJump']}, v8Jump={t34_ref['s01']['v8Node24Jump']}, pyJump={t34_ref['s01']['pyLibmJump']}, optCExact={t34_ref['s01']['optionCMatchesExact']}")
    print(f"Topic 3.4 S02: exactJump={t34_ref['s02']['exactJump']}, v8Node24Jump={t34_ref['s02']['v8Node24Jump']}, pyJump={t34_ref['s02']['pyLibmJump']}")
    print(f"Topic 3.4 S02b: exactJump={t34_ref['s02bNode24']['exactJump']}, v8Node24Jump={t34_ref['s02bNode24']['v8Node24Jump']}, pyJump={t34_ref['s02bNode24']['pyLibmJump']}")
    print(f"Topic 4 xoshiro period independent Python proof: {out['topic4_xoshiroPeriodPythonVerify']['independentFullPeriodProved']}")
    print(f"Topic 5 V8 vs CPython/MSVC libm on {len(cr_pack['sampleVectors'])} vectors: powBitDiffs={len(cr_pow_bit_diffs)}, rawIndexDiffs={len(cr_raw_idx_diffs)}, clampedIndexDiffs={len(cr_clamped_idx_diffs)}")


if __name__ == "__main__":
    main()
