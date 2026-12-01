import json
import sys
from pathlib import Path
from jsonschema import Draft202012Validator as Validator

root = Path(__file__).resolve().parent
data = json.loads((root / 'schema-cases.json').read_text(encoding='utf-8'))
Validator.check_schema(data['schema'])
validator = Validator(data['schema'])

mismatches = []
for case in data['cases']:
    standard_valid = validator.is_valid(case['value'])
    pipeline_valid = len(case['actual']) == 0
    print(f"{case['name']}: python={standard_valid} pipeline={pipeline_valid}")
    if standard_valid != pipeline_valid:
        mismatches.append(case['name'])

if mismatches:
    print(f"SCHEMA MISMATCH: {mismatches}")
    sys.exit(1)
print(f"standard JSON Schema and pipeline agree on {len(data['cases'])} cases")
