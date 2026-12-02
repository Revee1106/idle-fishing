# B-D01 independent reference for supplementary vectors.
# Independent of proto-span.ts: uses mpmath interval arithmetic on the log form
#   lastOk  <=> alpha <= A*(n) = log1p(-1/n)/log1p(-2^-53)
#   firstOk <=> alpha >= B*(n) = ln(n)/(53 ln 2)
# (the prototype uses BigInt atanh series; the only shared fact is the frozen rule itself).
# Usage (single line): python reports/design/BE-002-B/company/B-D01/evidence/ref_supplementary.py
import json, math, random, sys, os
import mpmath
from mpmath import mp, mpf, iv

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'ref-supplementary.json')
MAXN = 2**53 - 1

def A_iv(n, dps):
    iv.dps = dps
    return iv.log(1 - iv.mpf(1) / n) / iv.log(1 - iv.mpf(2) ** -53)

def B_iv(n, dps):
    iv.dps = dps
    return iv.log(iv.mpf(n)) / (53 * iv.log(iv.mpf(2)))

def decide(n, alpha):
    """(firstOk, lastOk) rigorously; escalates dps; raises if undecided at 3000 dps."""
    if n <= 1:
        return True, True
    x = mpf(alpha)  # exact binary64
    first = last = None
    for dps in (60, 120, 400, 1000, 3000):
        iv.dps = dps
        xi = iv.mpf(alpha)
        if last is None:
            a = A_iv(n, dps)
            if xi <= a.a: last = True
            elif xi > a.b: last = False
        if first is None:
            b = B_iv(n, dps)
            if xi >= b.b: first = True
            elif xi < b.a: first = False
        if first is not None and last is not None:
            return first, last
    raise RuntimeError(f'undecided n={n} alpha={alpha!r}')

def neighbours(T):
    """binary64 values around the real T: nextdown(f), f, nextup(f) with f = nearest(T)."""
    mp.dps = 80
    f = float(T)
    return [math.nextafter(f, -math.inf), f, math.nextafter(f, math.inf)]

def rel_gap_log2(alpha, T):
    mp.dps = 120
    g = abs(mpf(alpha) - T) / T
    return float(mpmath.log(g, 2)) if g != 0 else float('-inf')

vecs = []
def add(vid, n, alpha, note, T=None):
    f, l = decide(n, alpha)
    rec = {'id': vid, 'n': str(n), 'alpha': repr(alpha), 'alphaHex': float.hex(alpha), 'refFirstOk': f, 'refLastOk': l,
           'refAccept': f and l, 'note': note}
    if T is not None:
        rec['relGapLog2'] = rel_gap_log2(alpha, T)
    vecs.append(rec)

mp.dps = 120
def A(n): return mpmath.log1p(mpf(-1) / n) / mpmath.log1p(-mpf(2) ** -53)
def B(n): return mpmath.log(n) / (53 * mpmath.log(2))

# 1. degenerate n=1 (rule: single bucket, span 1)
for a in (1.0, 5e-324, 1.7976931348623157e308, 6243314768165359.0):
    add(f'deg-n1-{a!r}', 1, a, 'n=1 single bucket')
# 2. alpha = 1 (uniform, span 1/n)
for n in (2, 3, 11, 2**52, MAXN):
    add(f'alpha1-n{n}', n, 1.0, 'alpha=1 uniform')
# 3. powers of two: first-bucket threshold k/53 (non-dyadic => never equal)
for k in (1, 2, 10, 30, 52):
    n = 2**k
    for i, a in enumerate(neighbours(mpf(k) / 53)):
        add(f'pow2-k{k}-B{i - 1:+d}', n, a, f'n=2^{k}, alpha near k/53', mpf(k) / 53)
    for i, a in enumerate(neighbours(A(n))):
        add(f'pow2-k{k}-A{i - 1:+d}', n, a, f'n=2^{k}, alpha near A*', A(n))
# 4. threshold neighbours (equality probes; ANALYSIS 4 proves equality unreachable)
for n in (3, 7, 12345, 123456789, 2**52 + 1, 6004799503160661, MAXN - 1, MAXN):
    for i, a in enumerate(neighbours(B(n))):
        add(f'nearB-n{n}{i - 1:+d}', n, a, 'alpha near B*(n)', B(n))
    for i, a in enumerate(neighbours(A(n))):
        add(f'nearA-n{n}{i - 1:+d}', n, a, 'alpha near A*(n)', A(n))
# 5. extreme alpha
for a in (5e-324, 1e-323, 2.2250738585072014e-308, 2.225073858507201e-308, 1e-300):
    for n in (2, MAXN):
        add(f'tiny-n{n}-{a!r}', n, a, 'alpha near Number.MIN_VALUE')
for a in (1.7976931348623157e308, math.nextafter(1.7976931348623157e308, 0), 1e300, 2.0**1023):
    for n in (2, MAXN):
        add(f'huge-n{n}-{a!r}', n, a, 'alpha near Number.MAX_VALUE')

# 6. hard (knife-edge) search: sample n, keep the binary64 neighbours with the smallest relative gap
random.seed(20261202)
SEARCH = 40000
cands = []
mp.dps = 60
for _ in range(SEARCH):
    r = random.random()
    if r < 0.5:
        n = random.randint(2, MAXN)
    else:
        n = int(2 ** random.uniform(1, 53))
        n = max(2, min(MAXN, n))
    for side, T in (('A', A(n)), ('B', B(n))):
        f = float(T)
        for a in (math.nextafter(f, -math.inf), f, math.nextafter(f, math.inf)):
            g = abs(mpf(a) - T) / T
            cands.append((float(mpmath.log(g, 2)), side, n, a))
cands.sort(key=lambda c: c[0])
seen = set()
hard = 0
for g, side, n, a in cands:
    if (n, a) in seen:
        continue
    seen.add((n, a))
    T = A(n) if side == 'A' else B(n)
    add(f'hard-{side}-n{n}', n, a, f'knife-edge search rank {hard} (side {side})', T)
    hard += 1
    if hard >= 24:
        break

meta = {'python': sys.version.split()[0], 'mpmath': mpmath.__version__, 'search_n': SEARCH, 'seed': 20261202,
        'count': len(vecs)}
json.dump({'meta': meta, 'vectors': vecs}, open(OUT, 'w', encoding='utf-8'), indent=1)
print(json.dumps(meta))
print('hardest relGapLog2:', [round(v['relGapLog2'], 2) for v in vecs if v['id'].startswith('hard-')][:10])
