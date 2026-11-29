from pathlib import Path
import hashlib, json, os, re, subprocess
out=Path(__file__).resolve().parent
root=out.parents[3]
def git(*a):return subprocess.check_output(['git',*a],cwd=root)
def digest(b):return hashlib.sha256(b).hexdigest()
items=git('ls-files','-s','-z').split(b'\0')
different=[]
count=0
for item in items:
    if not item:continue
    spec,raw=item.split(b'\t',1)
    mode,sha,stage=spec.split()
    path=raw.decode('utf8')
    content=(root/path).read_bytes()
    oid=hashlib.sha1(b'blob '+str(len(content)).encode()+b'\0'+content).hexdigest()
    count+=1
    if sha.decode()!=oid:different.append(path)
bundle={}
for target in ['web-mobile','wechatgame']:
    file=root/'apps/game-client/build'/target/'assets/main/index.js'
    data=file.read_bytes()
    names=['FormalAppEntry','FormalShellView','FormalAppController','ShellNavigation','ViewportSafeArea','MockApplicationApi','BootEntry']
    bundle[target]={'path':file.relative_to(root).as_posix(),'sha256':digest(data),'bytes':len(data),'modules':{n:(n+'.ts').encode() in data for n in names}}
patterns={'private-key':'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----','github-key':r'(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})','aws-key':r'AKIA[0-9A-Z]{16}','openai-key':r'sk-(?:proj-)?[a-zA-Z0-9_-]{32,}'}
matches=[]
for name in git('diff','--name-only','-z','HEAD^','HEAD').split(b'\0'):
    if not name:continue
    p=root/name.decode(); data=p.read_bytes()
    if b'\x00' in data:continue
    for key,regex in patterns.items():
        if re.search(regex,data.decode('utf-8','ignore')):matches.append([name.decode(),key])
record=dict(head=git('rev-parse','HEAD').decode().strip(),tracked=count,rawBlobMismatches=different,
    gitDiffTracking=git('diff','HEAD','--name-status').decode(),status=git('status','--short').decode().strip(),
    addedTextCredentialScanMatches=matches,bundles=bundle)
(out/'worktree-proof.json').write_bytes((json.dumps(record,indent=2)+'\n').encode())
print(json.dumps(record,ensure_ascii=True))
assert not different and not matches and not record['gitDiffTracking']

