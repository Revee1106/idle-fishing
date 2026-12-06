$ErrorActionPreference = 'Continue'
$repo = 'E:\idle-fishing-review-fe002-r5'
$r4 = 'E:\idle-fishing-review-fe002-r4'
$ev = 'E:\idle-fishing-review-output\FE-002-R5-REVIEW\evidence'
Set-Location $repo
$sum = Join-Path $ev 'chain-summary.txt'
"ELECTRON_RUN_AS_NODE(before)=$env:ELECTRON_RUN_AS_NODE" | Out-File $sum -Encoding utf8
Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
"ELECTRON_RUN_AS_NODE cleared; now='$env:ELECTRON_RUN_AS_NODE'" | Out-File $sum -Append -Encoding utf8
function Step($name, [scriptblock]$cmd) {
  $log = Join-Path $ev "$name.log"
  $t0 = Get-Date
  & $cmd *>&1 | Out-File -FilePath $log -Encoding utf8
  $code = $LASTEXITCODE
  "$name EXIT=$code ($([int]((Get-Date)-$t0).TotalSeconds)s)" | Tee-Object -FilePath $sum -Append
}
Step '00a-env' { "HEAD=$(git -C $repo rev-parse HEAD)"; "OS=$([Environment]::OSVersion.VersionString)"; "node=$(node -v)"; "npm=$(npm -v)"; "ELECTRON_RUN_AS_NODE='$env:ELECTRON_RUN_AS_NODE'"; "NODE_OPTIONS='$env:NODE_OPTIONS'"; "COCOS_CREATOR=$env:COCOS_CREATOR"; "CHROME_PATH=$env:CHROME_PATH"; [Environment]::GetEnvironmentVariables().GetEnumerator() | ? { $_.Key -match 'COCOS|CHROME|NODE|ELECTRON|FE00' } | % { "$($_.Key)=$($_.Value)" }; "tsc=$(node $repo\node_modules\typescript\bin\tsc -v)" }
Step '00-npm-ci' { npm ci }
Step '01-contracts' { npm run build:contracts }
Step '02-config' { npm run build:config }
Step '03-cocos' { npm run build:cocos }
Step '04-application' { npm run build:application }
Step '05-cocos-application' { npm run build:cocos:application }
Step '06-smoke' { npm run smoke:be008:dist }
Step '07-sync' { node apps/game-client/scripts/sync-be008-runtime.mjs }
Copy-Item "$repo\apps\game-client\build\fe002-runtime-provenance.json" "$ev\fe002-runtime-provenance.json" -Force
Step '08-typecheck' { npm --prefix apps/game-client run typecheck }
Step '10-fe000-node' { node tests/frontend/fe-000/run-node-tests.mjs }
Step '11-fe001-node' { node tests/frontend/fe-001/run-fe001-tests.mjs }
Step '12-fe002-node' { node tests/frontend/fe-002/run-fe002-tests.mjs }
Step '13-fe002-r1-node' { node tests/frontend/fe-002-r1/run-fe002-r1-tests.mjs }
Step '14-fe002-r2-node' { node tests/frontend/fe-002-r2/run-fe002-r2-tests.mjs }
Step '15-fe002-r3-node' { node tests/frontend/fe-002-r3/run-fe002-r3-tests.mjs }
Step '16-fe002-r4-node' { node tests/frontend/fe-002-r4/run-fe002-r4-tests.mjs }
Step '17-fe002-r5-node' { node tests/frontend/fe-002-r5/run-fe002-r5-tests.mjs }
# RED control on R4 (93f2ed5) compiled output, original probes unmodified
$env:REVIEW_REPO = $r4
Step '30-red-r4-probe32' { node "$ev\retry-equivalent-handle-review.mjs" }
Move-Item "$ev\retry-equivalent-handle-review.json" "$ev\red-r4-retry-equivalent-handle-review.json" -Force
$env:OUT_SUFFIX = '-red-r4'
Step '31-red-r4-probe33' { node "$ev\retry-rounds-review.mjs" }
Remove-Item Env:OUT_SUFFIX
# GREEN on R5 candidate
$env:REVIEW_REPO = $repo
Step '32-retry-equivalent-handle' { node "$ev\retry-equivalent-handle-review.mjs" }
Step '33-retry-rounds' { node "$ev\retry-rounds-review.mjs" }
Step '34-retry-boundaries' { node "$ev\retry-boundaries-review.mjs" }
Step '35-retry-replace-gate' { node "$ev\retry-replace-gate-review.mjs" }
Step '36-retry-extra-gc' { node --expose-gc "$ev\retry-extra-review.mjs" }
Step '37-replay-probe' { node --expose-gc "$ev\replay-probe-review.mjs" }
Step '38-r5-extra-probe' { node --expose-gc "$ev\r5-extra-review.mjs" }
# Real Cocos builds
Step '40-build-dev' { node apps/game-client/scripts/build-cocos.mjs web-mobile-fe002-dev }
Step '41-build-web' { node apps/game-client/scripts/build-cocos.mjs web-mobile }
$b = "$repo\apps\game-client\build"
Step '42-isolation-positive' { node tests/frontend/fe-002-r1/audit-build-isolation.mjs --targets=web-mobile,web-mobile-fe002-dev "--build-root=$b" "--out=$ev\isolation-positive.json" }
Step '43-chrome-fe002' { node tests/frontend/fe-002/verify-fe002-web.mjs }
New-Item -ItemType Directory -Force "$ev\chrome14" | Out-Null
Copy-Item "$repo\reports\frontend\FE-002\evidence\*" "$ev\chrome14\" -Recurse -Force
git -C $repo status --short *>&1 | Out-File (Join-Path $ev '43b-git-status-after-chrome.txt') -Encoding utf8
git -C $repo restore -- reports/frontend/FE-002/evidence *>&1 | Out-Null
git -C $repo status --short *>&1 | Out-File (Join-Path $ev '43c-git-status-after-restore.txt') -Encoding utf8
Step '44-ui-p1-03' { node "$ev\probe-p1-03-ui-review.mjs" }
Step '45-ui-player-ops' { node "$ev\probe-real-ui-player-ops-review.mjs" }
git -C $repo status --short *>&1 | Out-File (Join-Path $ev '46-git-status-final.txt') -Encoding utf8
"CHAIN DONE" | Tee-Object -FilePath $sum -Append
