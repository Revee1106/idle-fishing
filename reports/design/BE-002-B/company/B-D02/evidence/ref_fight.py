# B-D02: independent exact reference for the fight termination bound (Python fractions, per-gram enumeration).
# Usage (single line): python reports/design/BE-002-B/company/B-D02/evidence/ref_fight.py
# Reads fight-vectors-in.json (written by run-fight.ts), writes ref-fight-out.json.
# Independence: no binary search, no float load comparison (integer exponents are exact rationals),
# piecewise interpolation and work rounding done in exact rationals. Inputs are the exact values of the
# config doubles (Fraction(float)). Non-integer exponents fall back to float pow and are counted in meta.
import json
import math
import os
from fractions import Fraction as F

HERE = os.path.dirname(os.path.abspath(__file__))
MICRO = 1_000_000
float_pow_uses = 0


def fr(x):
    return F(x) if isinstance(x, int) else F(float(x))


def rpow(ratio, e):
    global float_pow_uses
    if float(e).is_integer():
        return ratio ** int(e)
    float_pow_uses += 1
    return F(math.pow(float(ratio), float(e)))


def piecewise(points, x):
    pts = [(fr(p['x']), fr(p['y'])) for p in points]
    if x <= pts[0][0]:
        return pts[0][1]
    if x >= pts[-1][0]:
        return pts[-1][1]
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        if x0 <= x <= x1:
            if x1 == x0:
                return max(y0, y1)
            return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
    raise ValueError('unreachable')


def round_half_up(q):
    return math.floor(q + F(1, 2))


def path_bound(inp, exact_progress):
    s = inp['species']
    cap = min(fr(inp['rodCapacityN']), fr(inp['lineCapacityN']))
    L = fr(inp['requiredLineM'])
    basic = (fr(inp['reelOperationMs']) + 1000 * L / fr(inp['reelBaseMps'])) / fr(inp['reelEfficiency'])
    basic = max(F(1), basic)
    f = inp['fight']
    lo_w, hi_w = fr(f['minWorkMs']), fr(f['maxWorkMs'])
    ref = fr(s['referenceG'])
    buf = fr(inp['burstBuffer'])
    if exact_progress:
        ps, pb = fr(inp['sustainProgress']), fr(inp['burstProgress'])
    else:
        ps = F(round_half_up(fr(inp['sustainProgress']) * MICRO), MICRO)
        pb = F(round_half_up(fr(inp['burstProgress']) * MICRO), MICRO)
    best, kind, arg = None, 'EMPTY', None
    for w in range(int(s['minWeightG']), int(s['maxWeightG']) + 1):
        ratio = F(w) / ref
        fs = fr(s['sustainN']) * rpow(ratio, s['sustainExponent'])
        fb = fr(s['burstExtraN']) * rpow(ratio, s['burstExponent'])
        peak = fs + fb * (1 - buf)
        extra = max(F(0), piecewise(s['fightBaseMs'] if 'fightBaseMs' in s else s['points'], F(w)))
        total_ms = min(hi_w, max(lo_w, basic + extra))
        total = round_half_up(total_ms * MICRO)  # integer micro-work
        if fs > cap:
            k, n = 'SUSTAIN', min(math.floor(total * ps), math.floor(total * pb))
        elif peak > cap:
            k, n = 'BURST', math.floor(total * pb)
        else:
            k, n = 'COMPLETE', total
        if best is None or n > best:
            best, kind, arg = n, k, w
    return best, kind, arg


def main():
    with open(os.path.join(HERE, 'fight-vectors-in.json'), encoding='utf-8') as fh:
        paths = json.load(fh)
    out = []
    for p in paths:
        b, k, w = path_bound(p['input'], exact_progress=False)
        be, _, _ = path_bound(p['input'], exact_progress=True)
        out.append({'vector': p['vector'], 'rodId': p['rodId'], 'lineId': p['lineId'], 'positionId': p['positionId'],
                    'speciesId': p['speciesId'], 'boundMicro': None if b is None else str(b), 'kind': k, 'argW': w,
                    'boundMicroExactProgress': None if be is None else str(be)})
    meta = {'paths': len(out), 'floatPowUses': float_pow_uses, 'python': os.sys.version.split()[0]}
    with open(os.path.join(HERE, 'ref-fight-out.json'), 'w', encoding='utf-8') as fh:
        json.dump({'meta': meta, 'paths': out}, fh, indent=1)
    print(json.dumps(meta))


if __name__ == '__main__':
    main()
