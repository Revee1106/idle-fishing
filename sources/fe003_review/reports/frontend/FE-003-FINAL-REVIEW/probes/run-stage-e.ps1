param(
  [Parameter(Mandatory)][string]$Group,
  [string]$Only = '',
  [string]$RepoRoot = 'E:\idle-fishing-review-fe003-final-20261207-2215',
  [string]$Out = 'E:\idle-fishing-review-output\FE-003-FINAL-REVIEW-20261207-2215'
)
$ErrorActionPreference = 'Stop'
$logDir = Join-Path $Out "evidence\stage-e"
$redir  = Join-Path $Out 'evidence\redirected-reports'
New-Item -ItemType Directory -Force -Path $logDir, $redir | Out-Null
$results = Join-Path $logDir 'results.jsonl'
$env:REVIEW_REDIRECT_ROOT = $redir
$env:CHROME_EXE = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
$env:COCOS_CREATOR_EXE = 'C:\ProgramData\cocos\editors\Creator\3.8.8\CocosCreator.exe'
if (Test-Path Env:ELECTRON_RUN_AS_NODE) { Remove-Item Env:ELECTRON_RUN_AS_NODE }
$env:CI = '1'
$redirectHook = (Join-Path $Out 'probes\redirect-report-writes.cjs') -replace '\\', '/'
$env:NODE_OPTIONS = "--require `"$redirectHook`""
$junk = (Join-Path $Out 'evidence\chrome-temp'); New-Item -ItemType Directory -Force -Path $junk | Out-Null
$env:TMP = $junk; $env:TEMP = $junk

function Run-Step {
  param([string]$Name, [string]$Command, [switch]$NoFail)
  $log = Join-Path $logDir "$Name.log"
  $sw = [Diagnostics.Stopwatch]::StartNew()
  Write-Host "=== [$(Get-Date -Format HH:mm:ss)] START $Name :: $Command"
  Push-Location $RepoRoot
  $prevEap = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    & cmd.exe /c "$Command" 2>&1 | Out-File -FilePath $log -Encoding utf8
    $exit = $LASTEXITCODE
  } catch {
    Add-Content -Encoding utf8 $log "[runner] step threw: $($_.Exception.Message)"
    $exit = 1
  } finally {
    $ErrorActionPreference = $prevEap
    Pop-Location
  }
  $sw.Stop()
  $line = [ordered]@{ step = $Name; command = $Command; exitCode = $exit; seconds = [math]::Round($sw.Elapsed.TotalSeconds,1); at = (Get-Date -Format o) }
  ($line | ConvertTo-Json -Compress) | Add-Content -Encoding utf8 $results
  Write-Host "=== [$([math]::Round($sw.Elapsed.TotalSeconds,1))s] END $Name exit=$exit"
  if ($exit -ne 0 -and -not $NoFail) { Write-Host "!!! FAILED STEP $Name (continuing: later steps still recorded)" }
  return $exit
}

$steps = [ordered]@{}
if ($Group -eq 'env') {
  $steps['E00-preflight'] = 'git rev-parse HEAD && git status --porcelain=v1 && node -v && npm -v'
}
if ($Group -eq 'backend') {
  $steps['B01-npm-verify']       = 'npm run verify'
  $steps['B02-verify-be001']     = 'npm run verify:be001'
  $steps['B03-verify-be002']     = 'npm run verify:be002'
  $steps['B04-verify-be003']     = 'npm run verify:be003'
  $steps['B05-verify-be004']     = 'npm run verify:be004'
  $steps['B06-verify-be005']     = 'npm run verify:be005'
  $steps['B07-verify-be006']     = 'npm run verify:be006'
  $steps['B08-verify-be007']     = 'npm run verify:be007'
  $steps['B09-verify-be008']     = 'npm run verify:be008'
  $steps['B10-verify-be009']     = 'npm run verify:be009'
  $steps['B11-curve-consistency'] = 'node --test tests/integration/curve-consistency.test.ts'
}
if ($Group -eq 'node') {
  $steps['N00-fe000']     = 'node tests/frontend/fe-000/run-node-tests.mjs'
  $steps['N01-fe001']     = 'node tests/frontend/fe-001/run-fe001-tests.mjs'
  $steps['N02-fe002']     = 'node tests/frontend/fe-002/run-fe002-tests.mjs'
  $steps['N03-fe002-r1']  = 'node tests/frontend/fe-002-r1/run-fe002-r1-tests.mjs'
  $steps['N04-fe002-r2']  = 'node tests/frontend/fe-002-r2/run-fe002-r2-tests.mjs'
  $steps['N05-fe002-r3']  = 'node tests/frontend/fe-002-r3/run-fe002-r3-tests.mjs'
  $steps['N06-fe002-r4']  = 'node tests/frontend/fe-002-r4/run-fe002-r4-tests.mjs'
  $steps['N07-fe002-r5']  = 'node tests/frontend/fe-002-r5/run-fe002-r5-tests.mjs'
  $steps['N08-fe003']     = 'node tests/frontend/fe-003/run-fe003-tests.mjs'
  $steps['N09-fe003-r1']  = 'node tests/frontend/fe-003-r1/run-fe003-r1-tests.mjs'
  $steps['N10-r2-02-provenance'] = 'node --test tests/frontend/fe-003-r2/r2-02-provenance.test.mjs'
}
if ($Group -eq 'cocos') {
  $steps['C00-build-web-mobile']        = 'node apps/game-client/scripts/build-cocos.mjs web-mobile'
  $steps['C01-build-wechatgame']        = 'node apps/game-client/scripts/build-cocos.mjs wechatgame'
  $steps['C02-build-fe003-dev']         = 'node apps/game-client/scripts/build-cocos.mjs web-mobile-fe003-dev'
  $steps['C03-build-fe002-dev']         = 'node apps/game-client/scripts/build-cocos.mjs web-mobile-fe002-dev'
  $steps['C04-build-fe001-dev']         = 'node apps/game-client/scripts/build-cocos.mjs web-mobile-fe001-dev'
  $steps['C05-build-s0']                = 'node apps/game-client/scripts/build-cocos.mjs web-mobile-s0'
}
if ($Group -eq 'audit') {
  $steps['C06-typecheck-cocos'] = 'npm run typecheck:cocos'
  $steps['C07-isolation-audit'] = "node tests/frontend/fe-002-r1/audit-build-isolation.mjs --targets=web-mobile,web-mobile-fe002-dev,wechatgame,web-mobile-fe003-dev --out=`"$logDir\isolation-audit.json`""
  $steps['C08-wechat-static-audit'] = "node tests/frontend/fe-000/verify-wechat-build.mjs apps/game-client/build/wechatgame `"$logDir\wechat-build-audit.json`""
  $steps['C09-sync-build'] = 'node apps/game-client/scripts/sync-be009-runtime.mjs --build'
  $steps['C10-sync-strict-cache'] = 'node apps/game-client/scripts/sync-be009-runtime.mjs --strict-cache'
}
if ($Group -eq 'chrome') {
  $steps['H00-fe003-persistence-25'] = 'node tests/frontend/fe-003/verify-fe003-chrome-persistence.mjs'
  $steps['H01-r2-01-10']  = "node tests/frontend/fe-003-r2/verify-fe003-r2-chrome.mjs --out=`"$logDir\r2-01-review-green.json`" --label=fe003-r2-review-green"
  $steps['H02-r1-7']      = "node tests/frontend/fe-003-r1/verify-fe003-r1-chrome.mjs --out-dir=`"$logDir\r1-chrome`""
  $steps['H03-fe002-14']  = "node tests/frontend/fe-002/verify-fe002-web.mjs"
  $steps['H04-real-mouse'] = 'node tests/frontend/fe-002-r1/probe-real-ui-player-ops.mjs'
  $steps['H05-corrupt-drift'] = "node tests/frontend/fe-002-r1/probe-p1-03-corrupt-drift.mjs --mode=green --out-dir=`"$logDir\corrupt-drift`""
  $steps['H06-fe001-11']  = "node tests/frontend/fe-001/verify-fe001-web.mjs --out-dir=`"$logDir\fe001-web`""
  $steps['H07-s0-40']     = "node tests/frontend/fe-000/verify-web-build.mjs --out-dir=`"$logDir\s0-web`""
}
if ($steps.Count -eq 0) { throw "Unknown group: $Group" }
if ($Only -ne '') {
  $wanted = $Only.Split(',') | ForEach-Object { $_.Trim() } | Where-Object { $_ -ne '' }
  $filtered = [ordered]@{}
  foreach ($k in $steps.Keys) { if ($wanted -contains $k) { $filtered[$k] = $steps[$k] } }
  if ($filtered.Count -eq 0) { throw "No steps matched -Only '$Only' in group '$Group'" }
  $steps = $filtered
}

$summary = @()
foreach ($k in $steps.Keys) {
  $exit = Run-Step -Name $k -Command $steps[$k]
  $summary += [pscustomobject]@{ step = $k; exit = $exit }
}
Write-Host "=== GROUP $Group SUMMARY"
$summary | Format-Table -AutoSize | Out-String -Width 200 | Write-Host
$failures = @($summary | Where-Object { $_.exit -ne 0 })
Write-Host "failures=$($failures.Count)"
if ($failures.Count -gt 0) { exit 1 } else { exit 0 }
