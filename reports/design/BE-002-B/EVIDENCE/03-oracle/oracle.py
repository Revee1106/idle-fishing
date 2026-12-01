# BE-002-B oracle: exact / rigorous decisions for the CFG03 inverse-CDF span rule.
# Independent of the TS code base. Uses mpmath (dps 100 + rigorous interval arithmetic).
# Output: oracle-points.json (consumed by probe-span.ts) and a human-readable log on stdout.
import json, math, random, sys
from fractions import Fraction
import mpmath
from mpmath import mp, mpf, iv

mp.dps = 100
iv.dps = 100
EPS = mpf(2) ** -53
UMAX = 1 - EPS  # largest U53 lattice value (exact in mpf)

def a_star(n):
    """Last-bucket threshold: last span >= 2^-53  <=>  alpha <= A*(n)."""
    return mp.atanh(mpf(1) / (2 * n - 1)) / mp.atanh(mpf(1) / (2 ** 54 - 1))

def a_star_log(n):
    return mp.log1p(mpf(-1) / n) / mp.log1p(-EPS)

def b_star(n):
    """First-bucket threshold: first span >= 2^-53  <=>  alpha >= B*(n)."""
    return mp.log(n) / (53 * mp.log(2))

def a_star_iv(n):
    return iv.log(1 - iv.mpf(1) / n) / iv.log(1 - iv.mpf(2) ** -53)

def b_star_iv(n):
    return iv.log(iv.mpf(n)) / (53 * iv.log(iv.mpf(2)))

def iv_le(x, interval):
    """Rigorous x <= interval value. None if undecidable at current precision."""
    if x <= interval.a: return True
    if x > interval.b: return False
    return None

def iv_ge(x, interval):
    if x >= interval.b: return True
    if x < interval.a: return False
    return None

def exact_decision(n, alpha):
    """Return (firstOk, lastOk) rigorously, raising if undecided."""
    if n <= 1: return True, True
    x = mpf(alpha)  # exact binary64 import
    last = iv_le(x, a_star_iv(n))
    first = iv_ge(x, b_star_iv(n))
    if last is None or first is None:
        raise RuntimeError(f"undecided n={n} alpha={alpha!r}")
    return first, last

def spans(n, alpha):
    g = lambda t: mpf(t) ** (1 / mpf(alpha))
    return [g(mpf(k + 1) / n) - g(mpf(k) / n) for k in range(n)]

def exact_top_index(n, alpha):
    v = n * UMAX ** mpf(alpha)
    k = int(mp.floor(v))
    # guard: distance to an integer must be resolvable at this precision
    frac = v - k
    if frac < mpf(10) ** -80 or (1 - frac) < mpf(10) ** -80:
        raise RuntimeError("top index too close to integer")
    return min(n - 1, k)

def nextup(x): return math.nextafter(x, math.inf)
def nextdown(x): return math.nextafter(x, -math.inf)

def nearest_below(t):
    """Largest binary64 <= t (t is mpf, positive, not exactly representable)."""
    f = float(t)  # round-to-nearest
    while mpf(f) > t: f = nextdown(f)
    while mpf(nextup(f)) <= t: f = nextup(f)
    return f

points = []
def add(n, alpha, kind):
    first, last = exact_decision(n, alpha)
    entry = {
        "n": n, "alpha": repr(alpha), "alphaHex": float.hex(alpha), "kind": kind,
        "exactFirstOk": first, "exactLastOk": last, "exactAccept": first and last,
    }
    if alpha >= 1 and n <= 10 ** 6:
        entry["exactTopIndexAtUmax"] = exact_top_index(n, alpha)
    points.append(entry)
    return entry

log = print
log("== BE-002-B oracle ==")
log(f"python {sys.version.split()[0]} mpmath {mpmath.__version__} dps={mp.dps}")

# --- 1. thresholds, two independent formulas + rigorous interval ---------------
log("\n-- 1. Exact thresholds A*(n) (last bucket) and B*(n) (first bucket)")
NS = [2, 3, 11, 100, 1000, 10 ** 6, 2 ** 31, 2 ** 53 - 1]
for n in NS:
    a1, a2, ai = a_star(n), a_star_log(n), a_star_iv(n)
    b1, bi = b_star(n), b_star_iv(n)
    agree = abs(a1 - a2) <= abs(a1) * mpf(10) ** -90 and ai.a <= a1 <= ai.b
    log(f"n={n}: A*={mp.nstr(a1, 30)}  B*={mp.nstr(b1, 30)}  atanh/log/iv agree={agree}  ivWidthA={mp.nstr(ai.delta.b, 3)}")
    assert agree and bi.a <= b1 <= bi.b

# --- 2. binary64 neighbour scans around A*(n) and B*(n) ------------------------
log("\n-- 2. binary64 nextUp/nextDown scans (exact verdicts)")
SCAN_NS = [2, 11, 100, 1000]
summary = {}
for n in SCAN_NS:
    a = a_star(n)
    lo = nearest_below(a)
    hi = nextup(lo)
    log(f"n={n}: largest accepted alpha (exact) = {lo!r} ({float.hex(lo)}), smallest rejected = {hi!r}")
    summary[n] = {"lastAcceptMax": repr(lo), "lastRejectMin": repr(hi)}
    # fine ulp scan +-16
    x = lo
    for _ in range(16): x = nextdown(x)
    for i in range(33):
        add(n, x, "A-ulp")
        x = nextup(x)
    # coarse scan in absolute alpha offsets (float rounding band of the sampler)
    for d in range(-48, 49):
        cand = float(a + mpf(d) / 4)
        add(n, cand, "A-coarse")
    b = b_star(n)
    blo = nearest_below(b)
    bhi = nextup(blo)
    log(f"n={n}: first-bucket smallest accepted alpha = {bhi!r}, largest rejected = {blo!r}")
    summary[n]["firstAcceptMin"] = repr(bhi)
    summary[n]["firstRejectMax"] = repr(blo)
    x = blo
    for _ in range(8): x = nextdown(x)
    for i in range(17):
        add(n, x, "B-ulp")
        x = nextup(x)

# task-named vectors
log("\n-- 3. Named vectors (ISSUES.md / R2-N05)")
named = [(2, 6243314768165358.0), (2, 6243314768165359.0), (2, 6243314768165360.0),
         (11, 858477780502743.0), (11, 858477780502744.0), (11, 858477780502745.0), (11, 1073097225628430.0),
         (11, 1.0), (11, 0.5), (11, 2.0), (11, 1000.0), (11, 0.01), (11, 1e-300), (11, 9e15)]
for n, al in named:
    e = add(n, al, "named")
    log(f"n={n} alpha={al!r}: exactFirstOk={e['exactFirstOk']} exactLastOk={e['exactLastOk']} accept={e['exactAccept']}"
        + (f" exactTopIndex@Umax={e['exactTopIndexAtUmax']}" if 'exactTopIndexAtUmax' in e else ""))

# --- 4. random scan (wide) ----------------------------------------------------
rng = random.Random(20261202)
for _ in range(3000):
    n = rng.choice([2, 3, 5, 11, 100, 1000, rng.randint(2, 10 ** 6), rng.randint(2, 2 ** 53 - 1)])
    alpha = 10 ** rng.uniform(-3, 17)
    add(n, alpha, "random")
# random near-threshold scan (relative 1e-12 around A*)
for _ in range(1000):
    n = rng.randint(2, 10 ** 6)
    a = a_star(n)
    alpha = float(a * (1 + mpf(rng.uniform(-1, 1)) * mpf(10) ** -12))
    add(n, alpha, "random-nearA")

# --- 5. narrowest-bucket claim -------------------------------------------------
log("\n-- 5. Narrowest exact span is at an endpoint (n=11, 50; several alpha)")
ok = True
for n in [11, 50]:
    for alpha in [0.01, 0.3, 0.9999, 1.0, 1.0001, 3.0, 1e3, 1e9]:
        s = spans(n, alpha)
        k = min(range(n), key=lambda i: s[i])
        mono = all(s[i] < s[i + 1] for i in range(n - 1)) if alpha < 1 else (
            all(s[i] > s[i + 1] for i in range(n - 1)) if alpha > 1 else True)
        if alpha == 1.0:
            # all spans equal 1/n exactly; argmin is a rounding artefact
            mono = max(s) - min(s) < mpf(10) ** -90
        else:
            ok &= k in (0, n - 1)
        ok &= mono
        log(f"n={n} alpha={alpha}: argmin={k} " + ("allSpansEqual" if alpha == 1.0 else "strictlyMonotoneIncrements") + f"={mono}")
log(f"endpoint claim holds on sample: {ok}")

# --- 6. U53 top-lattice reachability (exact arithmetic) -------------------------
log("\n-- 6. U53 lattice: largest U = 1-2^-53 = hi*2^26+lo with hi=2^27-1, lo=2^26-1")
hi_, lo_ = 2 ** 27 - 1, 2 ** 26 - 1
j = hi_ * 67108864 + lo_
log(f"j = {j} == 2^53-1: {j == 2 ** 53 - 1}; first32 >= {hex(hi_ << 5)}, second32 >= {hex(lo_ << 6)}")
log("exact sampler: last bucket non-empty on lattice  <=>  ((n-1)/n)^(1/alpha) <= 1-2^-53  <=>  last span >= 2^-53")

# --- 7. libm pow (CPython math.pow) top-index boundary vs exact, for comparison with V8 --------
log("\n-- 7. CPython/MSVC libm pow: largest alpha with floor(n*pow(1-2^-53,alpha)) == n-1 (binary search on binary64)")
UM = 1 - 2.0 ** -53
def libm_top(n, al): return min(n - 1, math.floor(n * math.pow(UM, al)))
libm = {}
for n in SCAN_NS:
    lo_f, hi_f = 1.0, 2.0 ** 60
    # bisect over binary64 ordering using float bits
    import struct
    b2i = lambda f: struct.unpack('<q', struct.pack('<d', f))[0]
    i2b = lambda i: struct.unpack('<d', struct.pack('<q', i))[0]
    L, H = b2i(lo_f), b2i(hi_f)
    assert libm_top(n, lo_f) == n - 1 and libm_top(n, hi_f) < n - 1
    while H - L > 1:
        M = (L + H) // 2
        if libm_top(n, i2b(M)) == n - 1: L = M
        else: H = M
    last_reach = i2b(L)
    exact_ok = nearest_below(a_star(n))
    ulps = L - b2i(exact_ok)
    libm[n] = {"libmLastTopReach": repr(last_reach), "exactLastAccept": repr(exact_ok), "ulpGap": ulps}
    log(f"n={n}: libm last alpha reaching top = {last_reach!r}; exact last accepted = {exact_ok!r}; gap = {ulps} ulp")
summary["libm"] = {str(k): v for k, v in libm.items()}

json.dump({"points": points, "summary": summary}, open("oracle-points.json", "w"), indent=0)
log(f"\nwrote {len(points)} points")
