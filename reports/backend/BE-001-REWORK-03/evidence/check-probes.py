import json
from pathlib import Path
root = Path(__file__).resolve().parent
out = json.loads((root/'11-wpb-adversarial-results-rework01.json').read_text())
rows = {item['id']:item for item in out['results']}
assert len(rows) == len(out['results']) == 48
assert all(row['status']=='PASS' for row in rows.values())
for suffix, code, path in json.loads((root/'semantic-diagnostics.json').read_text()):
    row = rows['AUD-CFG'+suffix]
    issues = row.get('issues', [row.get('actualIssue')])
    assert any(i['code']==code and i['path']==path for i in issues), suffix
    assert row.get('schemaErrorCount', 0)==0
print('48 distinct scenarios PASS; 32 targeted semantic diagnostics match')
