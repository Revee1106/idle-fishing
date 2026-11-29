from pathlib import Path
import os, time, subprocess, json
p = Path(__file__).resolve().parent
root = p.parents[3]
out = p.relative_to(root).as_posix()
steps = [
    ('ci','npm ci --ignore-scripts --no-audit --no-fund'),
    ('contracts-build','npm run build:contracts'),
    ('contracts','npm run verify:contracts'),
    ('cocos-core','npm run build:cocos'),
    ('fe-node','node tests/frontend/fe-001/run-fe001-tests.mjs'),
    ('web-build','npm --prefix apps/game-client run build:web'),
    ('client-types','npm --prefix apps/game-client run typecheck'),
    ('fe-web',f'node tests/frontend/fe-001/verify-fe001-web.mjs --out-dir={out}/fe-web'),
    ('s0-node','npm --prefix apps/game-client run test:frontend'),
    ('s0-web',f'node tests/frontend/fe-000/verify-web-build.mjs --out-dir={out}/s0-web'),
    ('wechat-build','npm --prefix apps/game-client run build:wechat'),
    ('wechat','npm --prefix apps/game-client run verify:wechat'),
    ('backend','npm run verify')]
results = []
for name, cmd in steps:
    start=time.monotonic()
    cp=subprocess.run(cmd,shell=True,cwd=root,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
    (p/(name+'.log')).write_bytes(cp.stdout.replace(b'\r\n',b'\n'))
    results.append(dict(name=name,command=cmd,exit=cp.returncode,seconds=round(time.monotonic()-start,2)))
    (p/'regression.json').write_bytes((json.dumps(results,indent=2)+'\n').encode())
    print(name,cp.returncode,flush=True)

