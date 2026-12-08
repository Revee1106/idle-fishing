param(
  [string]$Only = ''
)
$ErrorActionPreference = 'Stop'
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..\..')).Path
$EvDir = Join-Path $RepoRoot 'reports\frontend\FE-003-R3\evidence\green'
$LogDir = Join-Path $EvDir 'logs'
$RedirDir = Join-Path $RepoRoot 'reports\frontend\FE-003-R3\evidence\redirected-reports'
$ChromeTemp = Join-Path ([IO.Path]::GetTempPath()) 'fe003-r3-chrome-temp'
New-Item -ItemType Directory -Force -Path $EvDir, $LogDir, $RedirDir, $ChromeTemp | Out-Null

$ResultsJsonl = Join-Path $EvDir 'regression-results.jsonl'
if ($Only -eq '' -and (Test-Path $ResultsJsonl)) { Remove-Item $ResultsJsonl -Force }

$env:REDIRECT_LEGACY_REPORTS_DIR = $RedirDir
$env:CHROME_EXE = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
$env:COCOS_CREATOR_EXE = 'C:\ProgramData\cocos\editors\Creator\3.8.8\CocosCreator.exe'
if (Test-Path Env:ELECTRON_RUN_AS_NODE) { Remove-Item Env:ELECTRON_RUN_AS_NODE }
$env:CI = '1'
$RedirectHook = (Join-Path $RepoRoot 'tests\frontend\fe-003-r3\redirect-legacy-reports.cjs') -replace '\\', '/'
$env:NODE_OPTIONS = "--require `"$RedirectHook`""
$env:TMP = $ChromeTemp
$env:TEMP = $ChromeTemp

function Run-Step {
  param([string]$Name, [string]$Command)
  $log = Join-Path $LogDir "$Name.log"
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
  $rec = [ordered]@{
    step = $Name
    command = $Command
    exitCode = $exit
    seconds = [math]::Round($sw.Elapsed.TotalSeconds, 1)
    at = (Get-Date -Format o)
  }
  ($rec | ConvertTo-Json -Compress) | Add-Content -Encoding utf8 $ResultsJsonl
  Write-Host "=== [$([math]::Round($sw.Elapsed.TotalSeconds,1))s] END $Name exit=$exit"
  return $exit
}

$steps = [ordered]@{
  # 6.1 Cocos 6 targets
  'C00-build-web-mobile'            = 'node apps/game-client/scripts/build-cocos.mjs web-mobile'
  'C01-build-wechatgame'            = 'node apps/game-client/scripts/build-cocos.mjs wechatgame'
  'C02-build-fe003-dev'             = 'node apps/game-client/scripts/build-cocos.mjs web-mobile-fe003-dev'
  'C03-build-fe002-dev'             = 'node apps/game-client/scripts/build-cocos.mjs web-mobile-fe002-dev'
  'C04-build-fe001-dev'             = 'node apps/game-client/scripts/build-cocos.mjs web-mobile-fe001-dev'
  'C05-build-s0'                    = 'node apps/game-client/scripts/build-cocos.mjs web-mobile-s0'

  # 6.1 Typecheck, sync, structural isolation, WeChat static, Layer 3 artifact gate & positive/negative controls
  'C06-typecheck-cocos'             = 'npm run typecheck:cocos'
  'C07-typecheck-client'            = 'npm --prefix apps/game-client run typecheck'
  'C08-isolation-audit-4targets'    = "node tests/frontend/fe-002-r1/audit-build-isolation.mjs --targets=web-mobile,web-mobile-fe002-dev,wechatgame,web-mobile-fe003-dev --out=`"$EvDir\isolation-audit-structural.json`""
  'C09-wechat-static-audit'         = "node tests/frontend/fe-000/verify-wechat-build.mjs apps/game-client/build/wechatgame `"$EvDir\wechat-build-audit.json`""
  'C10-sync-build'                  = 'node apps/game-client/scripts/sync-be009-runtime.mjs --build'
  'C11-sync-strict-cache'           = 'node apps/game-client/scripts/sync-be009-runtime.mjs --strict-cache'
  'C12-verify-build-artifacts-all6' = "node apps/game-client/scripts/verify-build-artifacts.mjs --out=`"$EvDir\verify-build-artifacts-all6.json`""
  'C13-formal-artifact-gate-ctrl'   = 'node tests/frontend/fe-003-r3/verify-formal-artifact-gate-control.mjs'

  # 6.2 All 11 frontend Node suites (142 tests)
  'N00-fe000'                       = 'node tests/frontend/fe-000/run-node-tests.mjs'
  'N01-fe001'                       = 'node tests/frontend/fe-001/run-fe001-tests.mjs'
  'N02-fe002'                       = 'node tests/frontend/fe-002/run-fe002-tests.mjs'
  'N03-fe002-r1'                    = 'node tests/frontend/fe-002-r1/run-fe002-r1-tests.mjs'
  'N04-fe002-r2'                    = 'node tests/frontend/fe-002-r2/run-fe002-r2-tests.mjs'
  'N05-fe002-r3'                    = 'node tests/frontend/fe-002-r3/run-fe002-r3-tests.mjs'
  'N06-fe002-r4'                    = 'node tests/frontend/fe-002-r4/run-fe002-r4-tests.mjs'
  'N07-fe002-r5'                    = 'node tests/frontend/fe-002-r5/run-fe002-r5-tests.mjs'
  'N08-fe003'                       = 'node tests/frontend/fe-003/run-fe003-tests.mjs'
  'N09-fe003-r1'                    = 'node tests/frontend/fe-003-r1/run-fe003-r1-tests.mjs'
  'N10-r2-02-provenance'            = 'node --test tests/frontend/fe-003-r2/r2-02-provenance.test.mjs'

  # 6.2 Chrome + Lifecycle + R3-02 + OBS-05
  'H00-fe003-persistence-25'        = 'node tests/frontend/fe-003/verify-fe003-chrome-persistence.mjs'
  'H01-r2-01-10'                    = "node tests/frontend/fe-003-r2/verify-fe003-r2-chrome.mjs --out=`"$EvDir\r2-01-green.json`" --label=fe003-r3-green"
  'H02-r1-7'                        = "node tests/frontend/fe-003-r1/verify-fe003-r1-chrome.mjs --out-dir=`"$EvDir\r1-chrome`""
  'H03-r3-02-dev-recovery-owner'    = "node tests/frontend/fe-003-r3/verify-fe003-r3-dev-recovery-owner.mjs --mode=green --out=`"$EvDir\r3-02-green-chrome.json`""
  'H04-obs05-lifecycle'             = 'node tests/frontend/fe-003-r3/run-obs05-probe.mjs'

  # 6.3 Historical negative control (read-only 1d7e7e8, expected non-zero exit due to forbidden dev/spike leaks)
  'X01-hist-1d7e7e8-negative'       = "node tests/frontend/fe-002-r1/audit-build-isolation.mjs --targets=web-mobile,wechatgame --build-root=E:\idle-fishing-review-output\FE-002-R1\candidate\apps\game-client\build --out=`"$EvDir\hist-1d7e7e8-audit.json`""
}

if ($Only -ne '') {
  $wanted = $Only.Split(',') | ForEach-Object { $_.Trim() } | Where-Object { $_ -ne '' }
  $filtered = [ordered]@{}
  foreach ($k in $steps.Keys) { if ($wanted -contains $k) { $filtered[$k] = $steps[$k] } }
  $steps = $filtered
}

$summary = @()
foreach ($k in $steps.Keys) {
  $exit = Run-Step -Name $k -Command $steps[$k]
  $ok = if ($k -eq 'X01-hist-1d7e7e8-negative') { $exit -ne 0 } else { $exit -eq 0 }
  $summary += [pscustomobject]@{ step = $k; exit = $exit; pass = $ok }
}

Write-Host '=== R3 REGRESSION SUMMARY ==='
$summary | Format-Table -AutoSize | Out-String -Width 200 | Write-Host
$failed = @($summary | Where-Object { -not $_.pass })
Write-Host "failed=$($failed.Count)"
if ($failed.Count -gt 0) { exit 1 } else { exit 0 }
