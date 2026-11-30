from decimal import Decimal as D, getcontext
from pathlib import Path
import json
from jsonschema import Draft202012Validator as V
root = Path(__file__).resolve().parent
getcontext().prec = 100
for row in json.loads((root/'decimal-oracle.json').read_text()):
    n, a = row['n'], D.from_float(float(row['alpha']))
    first = (D(1)/n)**(1/a)
    last = 1-(D(n-1)/n)**(1/a)
    assert first == D(row['first']) and last == D(row['last'])
    assert row['ok'] == (min(first, last) >= D(2)**-53)
data = json.loads((root/'schema-inputs.json').read_text())
V.check_schema(data['schema'])
validator = V(data['schema'])
for item in data['cases']:
    print(item['name'], validator.is_valid(item['value']), not item['actual'])
