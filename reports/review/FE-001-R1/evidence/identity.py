from pathlib import Path
import json, hashlib, re, subprocess, collections
out=Path(__file__).resolve().parent
root=out.parents[3]
def git(*args):
    return subprocess.check_output(['git',*args],cwd=root)
def s(*args):
    return git(*args).decode().strip()
def sha(data):
    return hashlib.sha256(data).hexdigest()
head=s('rev-parse','HEAD')
parent=s('show','-s','--format=%P')
remote=s('ls-remote','origin','refs/heads/candidate/fe-001','refs/heads/handoff/be-001-contracts','refs/heads/main','refs/tags/baseline/v0.3-contract*')
delta=s('diff','--name-status','HEAD^','HEAD').splitlines()
assert len(delta)==45 and all(f.startswith('A\t') for f in delta)
def manifest(path,history=False):
    data=(root/path).read_bytes()
    rows=[]
    for line in data.decode('utf-8-sig').splitlines():
        if not line or line.startswith('#'): continue
        expected, name=line.split(maxsplit=1)
        name=name.lstrip('*')
        value=git('show',parent+':'+name) if history else (root/path.parent/name).read_bytes()
        mode='raw'
        if history and sha(value)!=expected:
            value=value.replace(b'\r\n',b'\n').replace(b'\n',b'\r\n')
            mode='historical CRLF in memory'
        rows.append(dict(path=name,sha256=sha(value),expected=expected,match=sha(value)==expected,mode=mode))
    return dict(manifestHash=sha(data),rows=rows)
fe=manifest(Path('reports/frontend/FE-001/EVIDENCE_MANIFEST.sha256'))
be=manifest(Path('reports/backend/BE-001/EVIDENCE_MANIFEST.sha256'),True)
meta=collections.defaultdict(list)
for f in s('ls-files','apps/game-client/assets/**/*.meta','apps/game-client/assets/*.meta').splitlines():
    data=json.loads((root/f).read_text(encoding='utf-8-sig'))
    def uuids(obj):
        if not isinstance(obj,dict):return
        if obj.get('uuid'):meta[obj['uuid']].append(f)
        for child in obj.get('subMetas',{}).values():uuids(child)
    uuids(data)
added=[line.split('\t')[1] for line in delta if line.endswith('.meta')]
metaCheck={f:dict(pair=(root/f[:-5]).exists(),owners=meta[json.loads((root/f).read_bytes())['uuid']]) for f in added}
contractPaths=['docs/interfaces/contracts.ts','packages/contracts/src/index.ts']
blobs={f:s('rev-parse','HEAD:'+f) for f in contractPaths}
decl=len(re.findall(rb'^export (?:interface|type|enum|class|(?:declare )?const|function)\s',git('show','HEAD:'+contractPaths[0]),re.M))
other='9b5f81a04f2b1447e15d9ef36d18cb70d2d15cf3'
ancestor=subprocess.run(['git','merge-base','--is-ancestor',other,'HEAD'],cwd=root).returncode
proof=dict(head=head,parent=parent,remote=remote,detached=s('rev-parse','--abbrev-ref','HEAD'),autocrlf=s('config','--local','core.autocrlf'),longpaths=s('config','--local','core.longpaths'),changes=delta,otherAncestorExit=ancestor,blobs=blobs,declarations=decl,meta=metaCheck,fe=fe,be=be)
(out/'identity.json').write_bytes((json.dumps(proof,indent=2)+'\n').encode())
assert head=='b930b71e0ae89bd7c08eb5df2d8fa2f6aeb41208' and parent=='250f377f9df3ce8d1a4312f097268a51f61965ec'
assert len(set(blobs.values()))==1 and decl==172 and ancestor==1
assert all(v['pair'] and v['owners']==[k] for k,v in metaCheck.items())
assert len(fe['rows'])==25 and fe['manifestHash']=='e63ef574c97b0c9e50574e82f3a01989afc0f2a49fae3a455ef3f0b5cd347be4'
assert all(r['match'] for m in (fe,be) for r in m['rows'])
print('45 additions,',decl,'declarations,',len(added),'new metadata,',len(fe['rows']),len(be['rows']),'manifest entries')

