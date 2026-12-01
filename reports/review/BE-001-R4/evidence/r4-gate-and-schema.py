import json
import sys
from pathlib import Path
from jsonschema import Draft202012Validator as Validator

root = Path(__file__).resolve().parent

# 1. Gate R3 16 probes + N01/N10 checks
audit = json.loads((root / 'r3-audit-results.json').read_text(encoding='utf-8'))
probes = audit['probes']
bad_probes = [p['id'] for p in probes if not p['match']]
assert len(probes) == 16, f'Expected 16 probes, got {len(probes)}'
assert not bad_probes, f'R3 probe mismatches: {bad_probes}'
assert all(audit['n01Checks'].values()), f'N01 failed: {audit["n01Checks"]}'
n10 = audit['n10Checks']
assert n10['runtimeRunConfigValidation'] == 'undefined'
assert n10['runtimeValidateConfigForTesting'] == 'function'
assert not n10['distIndexJsHasRunConfigValidation']
assert not n10['distIndexDtsHasRunConfigValidation']
assert not n10['distConfigApiDtsHasRunConfigValidation']
assert not n10['distConfigApiDtsHasValidationOptions']
assert n10['packageExports'] == ['.']

# 2. Gate R3 33 Schema + 34 Decimal oracle
oracle = json.loads((root / 'r3-oracle-results.json').read_text(encoding='utf-8'))
assert oracle['schemaTotal'] == 33 and oracle['schemaMismatches'] == 0, f'Schema mismatch: {oracle["schemaMismatches"]}'
assert oracle['numericTotal'] == 34 and oracle['numericMismatches'] == 0, f'Numeric mismatch: {oracle["numericMismatches"]}'

# 3. Cross-check R4 targeted 12 Schema cases against Draft202012Validator
targeted = json.loads((root / 'r4-targeted-schema.json').read_text(encoding='utf-8'))
Validator.check_schema(targeted['schema'])
validator = Validator(targeted['schema'])
rows = []
diffs = []
for case in targeted['cases']:
    py_ok = validator.is_valid(case['value'])
    cand_ok = len(case['actual']) == 0
    agree = (py_ok == cand_ok)
    rows.append({'name': case['name'], 'pythonDraft202012': py_ok, 'candidatePipeline': cand_ok, 'agree': agree, 'issues': case['actual']})
    if not agree:
        diffs.append(case['name'])
    print(f"[R4-SCHEMA {'OK  ' if agree else 'DIFF'}] {case['name']}: python={py_ok} candidate={cand_ok} issues={case['actual'][:2]}")

(root / 'r4-targeted-schema-results.json').write_text(
    json.dumps({'total': len(rows), 'mismatches': len(diffs), 'rows': rows}, indent=2) + '\n',
    encoding='utf-8', newline='\n'
)
assert not diffs, f'R4 targeted schema diffs: {diffs}'
print(f'ALL R4 INDEPENDENT GATES PASS: r3-probes=16/16, r3-schema=33/33, r3-decimal=34/34, r4-targeted-schema={len(rows)}/{len(rows)}')
