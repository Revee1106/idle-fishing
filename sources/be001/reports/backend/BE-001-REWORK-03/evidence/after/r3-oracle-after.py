import json
from decimal import Decimal as D, getcontext
from pathlib import Path
from jsonschema import Draft202012Validator as Validator

root = Path(__file__).resolve().parent
getcontext().prec = 100

# 1. Independent Draft 2020-12 JSON Schema comparison
schema_data = json.loads((root / 'r3-schema-cases.json').read_text(encoding='utf-8'))
Validator.check_schema(schema_data['schema'])
validator = Validator(schema_data['schema'])

schema_rows = []
schema_mismatches = []
for case in schema_data['cases']:
    std_valid = validator.is_valid(case['value'])
    pipe_valid = len(case['actual']) == 0
    agree = (std_valid == pipe_valid)
    row = {
        'name': case['name'],
        'pythonDraft202012': std_valid,
        'candidatePipeline': pipe_valid,
        'agree': agree,
        'candidateIssues': case['actual'],
    }
    schema_rows.append(row)
    if not agree:
        schema_mismatches.append(row)
    print(f"[SCHEMA {'OK  ' if agree else 'DIFF'}] {case['name']}: python={std_valid} candidate={pipe_valid} issues={case['actual'][:2]}")

# 2. Independent 100-digit Decimal oracle against direct dist validateConfig results
num_data = json.loads((root / 'r3-numeric-results.json').read_text(encoding='utf-8'))
threshold = D(2) ** -53
num_rows = []
num_mismatches = []
for row in num_data:
    n = row['n']
    alpha = D(str(row['alpha']))
    if n <= 1:
        exact_first = D(1)
        exact_last = D(1)
    else:
        exact_first = (D(1) / D(n)) ** (D(1) / alpha)
        exact_last = D(1) - (D(n - 1) / D(n)) ** (D(1) / alpha)
    exact_min = min(exact_first, exact_last)
    exact_ok = exact_min >= threshold
    agree = (exact_ok == row['accepted'])
    out_row = {
        'name': row['name'],
        'n': n,
        'alpha': row['alpha'],
        'exactFirst': str(exact_first),
        'exactLast': str(exact_last),
        'exactMin': str(exact_min),
        'exactAccepted': exact_ok,
        'candidateAccepted': row['accepted'],
        'candidateErrorCodes': row['errorCodes'],
        'agree': agree,
        'zeroUDraw': row['zeroUDraw'],
        'maxUDraw': row['maxUDraw'],
    }
    num_rows.append(out_row)
    if not agree:
        num_mismatches.append(out_row)
    print(f"[NUM    {'OK  ' if agree else 'DIFF'}] {row['name']}: n={n} alpha={row['alpha']} exact={exact_ok} candidate={row['accepted']} maxUDraw={row['maxUDraw']}/{n-1} codes={row['errorCodes']}")

report = {
    'schemaTotal': len(schema_rows),
    'schemaMismatches': len(schema_mismatches),
    'schemaRows': schema_rows,
    'numericTotal': len(num_rows),
    'numericMismatches': len(num_mismatches),
    'numericRows': num_rows,
}
(root / 'r3-oracle-results.json').write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8', newline='\n')
print(f"\nSUMMARY: schema={len(schema_rows)-len(schema_mismatches)}/{len(schema_rows)} agree ({len(schema_mismatches)} diffs); numeric={len(num_rows)-len(num_mismatches)}/{len(num_rows)} agree ({len(num_mismatches)} diffs)")
