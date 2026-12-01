"""Exact-decimal check of the discrete-resolution decision near 2^-53.

Reads the double-precision results produced by threshold-neighborhood.mjs and
recomputes the frozen inverse-CDF span with 100-digit Decimal arithmetic, then
compares the accept/reject decision on both sides of the boundary.
Verification only: this file never enters the game runtime.
"""
import json
from decimal import Decimal as D, getcontext
from pathlib import Path

root = Path(__file__).resolve().parent
getcontext().prec = 100
data = json.loads((root / 'threshold-neighborhood-double.json').read_text(encoding='utf-8'))
threshold = D(2) ** -53
n = data['n']

mismatches = []
out = []
for row in data['rows']:
    alpha = D(row['alpha'])
    first = (D(1) / D(n)) ** (D(1) / alpha)
    last = 1 - (D(n - 1) / D(n)) ** (D(1) / alpha)
    exact_mass = min(first, last)
    exact_accepted = exact_mass >= threshold
    # relative deviation of the double span from the exact span
    rel = abs(D(row['mass']) - exact_mass) / exact_mass
    out.append({
        'alpha': row['alpha'],
        'doubleLast': row['last'],
        'naiveLast': row['naiveLast'],
        'exactLast': str(last),
        'doubleAccepted': row['accepted'],
        'exactAccepted': exact_accepted,
        'relativeError': str(rel),
    })
    if row['accepted'] != exact_accepted:
        mismatches.append(row['alpha'])

for row in out:
    print(f"{row['alpha']} double={row['doubleAccepted']} exact={row['exactAccepted']} relErr={D(row['relativeError']):.3E}")

if mismatches:
    print(f'ROUNDING MISMATCH at {mismatches}')
    raise SystemExit(1)

exact_first_rejected = min(r['alpha'] for r in out if not r['exactAccepted'])
exact_last_accepted = max(r['alpha'] for r in out if r['exactAccepted'])
naive_wrong = [r['alpha'] for r in out
               if (r['naiveLast'] >= float(threshold)) != r['exactAccepted']]
print(f'exact boundary: accepted up to {exact_last_accepted}, rejected from {exact_first_rejected}')
print(f'double decision agrees with exact decimal on all {len(out)} alphas')
print(f'naive 1-pow() decisions that disagree with exact: {naive_wrong}')

(root / 'threshold-neighborhood.json').write_text(
    json.dumps({
        'n': n,
        'threshold': float(threshold),
        'exactLastAcceptedAlpha': exact_last_accepted,
        'exactFirstRejectedAlpha': exact_first_rejected,
        'doubleMatchesExact': len(mismatches) == 0,
        'naiveFormulaDisagreements': naive_wrong,
        'rows': out,
    }, indent=2) + '\n',
    encoding='utf-8',
    newline='\n')
