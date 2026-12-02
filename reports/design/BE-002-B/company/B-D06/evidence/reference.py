"""Generate inputs and expectations independently of JS production/experimental code."""
import json
import math
import re
import struct
from fractions import Fraction
from pathlib import Path

MAX = 2**53 - 1
MICRO = 10**6
INVALID = "INVALID_ARGUMENT"


def bits(x):
    return struct.pack(">d", x).hex()


def adjacent(x):
    return [math.nextafter(x, -math.inf), x, math.nextafter(x, math.inf)]


def js_round(q):
    return math.floor(q + Fraction(1, 2))


def quant(x):
    if not math.isfinite(x):
        return dict(productBits=bits(x), round=str(x), B=None,
                    safe=False, result=INVALID)
    exact = Fraction.from_float(x) * MICRO
    try:
        product = float(exact)  # nearest binary64, ties-to-even at this operation only
        if x == 0:
            product = x
        rounded = js_round(Fraction.from_float(product))
    except OverflowError:
        product = math.copysign(math.inf, x)
        rounded = 'inf' if x > 0 else '-inf'
    safe = isinstance(rounded, int) and abs(rounded) <= MAX
    result = INVALID if x < 0 else 'NUMERIC_LIMIT'
    if safe and x >= 0:
        result = str(max(int(x > 0), rounded))
    return dict(productBits=bits(product), round=str(rounded), B=str(js_round(exact)),
                safe=safe, result=result)


def ref_time(done, required, start, end, rate):
    if (not all(re.fullmatch(r'0|[1-9][0-9]*', n) for n in (done, required))
            or not 0 <= start <= MAX or rate < 0):
        return INVALID, INVALID
    d, w = int(done), int(required)
    if d >= w:
        at = start
    elif rate == 0:
        at = None
    else:
        ticks, rem = divmod(w - d, rate)
        at = start + ticks + bool(rem)
    candidate = at if at is None or at <= MAX else None
    if not start <= end <= MAX:
        return candidate, INVALID
    reached = at is not None and at <= end
    return candidate, dict(done=str(min(w, d + (end - start) * rate)),
                           completedAtMs=at if reached else None, reachedRequired=reached)


def integrated_schedule(done, required, start, schedule):
    """Use the unrestricted cumulative work of whole constant-rate segments."""
    work = int(done)
    first = start if work >= int(required) else None
    for end, rate in schedule:
        gain = (end - start) * rate
        if first is None and work + gain >= int(required):
            ticks, leftover = divmod(int(required) - work, rate)
            first = start + ticks + bool(leftover)
        work += gain
        start = end
    return dict(done=str(min(work, int(required))), first=first)


def generate():
    values = [('zero', 0.), ('negativeZero', -0.), ('tiny', 4e-7),
              ('minSubnormal', math.ulp(0.)), ('negative', -1.),
              ('negativeSubnormal', -math.ulp(0.)), ('large', 1e12),
              ('literal991', 9007199254.740991), ('literal993', 9007199254.740993),
              ('productOverflow', float.fromhex('0x1.fffffffffffffp1023')),
              ('nan', math.nan), ('inf', math.inf), ('negativeInf', -math.inf)]
    for label, center in [('half', .5e-6), ('half1', 1.5e-6), ('half2', 2.5e-6),
                          ('half4', 4.5e-6), ('safeEdge', MAX / MICRO)]:
        values.extend((label + suffix, x) for suffix, x in zip(['Down', '', 'Up'], adjacent(center)))
    qrows = [dict(id=name, bits=bits(x), **quant(x)) for name, x in values]
    times = [
        ('exact', 0, MICRO, 0, 1, MICRO), ('short', 0, MICRO+1, 0, 1, MICRO),
        ('ceil', 0, MICRO+1, 0, 2, MICRO), ('partialMs', 999999, MICRO, 0, 1, MICRO),
        ('span', 0, 2**63, 0, MAX, 1), ('exactMax', 0, MAX, 0, MAX, 1),
        ('sumUnsafe', 0, MAX, 1, MAX, 1), ('atMax', 0, 1, MAX-1, MAX, 1),
        ('pastMax', 0, 2, MAX-1, MAX, 1), ('zeroRequired', 0, 0, 5, 5, 0),
        ('equal', 5, 5, 7, 8, 0), ('above', 6, 5, 7, 8, 0),
        ('stalled', 1, 2, 0, MAX, 0), ('empty', 1, 2, 4, 4, 1),
        ('reverse', 0, 1, 2, 1, 1), ('badDone', '01', 2, 0, 1, 1),
        ('badRequired', 1, '1.1', 0, 1, 1), ('badRate', 0, 1, 0, 1, -1),
        ('unsafeStart', 0, 1, MAX+1, MAX+1, 1), ('unsafeEnd', 0, 1, 0, MAX+1, 1)]
    for power in (53, 63, 200):
        for offset in (-1, 0, 1):
            times.append((f'power{power}_{offset}', 2**power-2, 2**power+offset, 5, 7, 2))
    trows = []
    for name, d, w, start, end, rate in times:
        candidate, integration = ref_time(str(d), str(w), start, end, rate)
        trows.append(dict(id=name, done=str(d), required=str(w), start=start, end=end,
                          rate=str(rate), candidate=candidate, integration=integration))
    schedules = []
    for name, d, w, start, segments in [
        ('switch', 0, 16, 0, [(4, 2), (5, 0), (9, 3), (11, 8)]),
        ('flat', 2**128, 2**128+21, 70, [(85, 3)]),
        ('never', 0, 2**200, 0, [(15, 2**80)]),
        ('already', 12, 10, 1, [(5, 0), (20, 1)])]:
        schedules.append(dict(id=name, done=str(d), required=str(w), start=start,
                              segments=[[end, str(rate)] for end, rate in segments],
                              expected=integrated_schedule(d, w, start, segments)))
    return dict(quant=qrows, times=trows, schedules=schedules)


if __name__ == '__main__':
    output = generate()
    Path(__file__).with_name('reference.json').write_bytes(
        (json.dumps(output, indent=2) + '\n').encode())
    print({key: len(rows) for key, rows in output.items()})
