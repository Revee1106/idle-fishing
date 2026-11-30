# BE-001-REWORK-02 independent verification runner.
# Every step writes its real output and real exit code; the summary file is
# generated from those exit codes, never from a hard-coded success list.
$ErrorActionPreference = 'Continue'
$root = 'E:\idle-fishing-be001-rework02'
$ev = Join-Path $root 'reports\backend\BE-001-REWORK-02\evidence'
$logDir = Join-Path $ev 'logs'
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
Set-Location $ev

function Write-Lf([string]$path, [string]$text) {
  [System.IO.File]::WriteAllText($path, ($text -replace "`r`n", "`n"), (New-Object System.Text.UTF8Encoding($false)))
}

$steps = @(
  @{ name = 'wp-a-172-consumer';      exe = 'node';   args = @('consumer.mjs');        log = 'wp-a-172-consumer.log' },
  @{ name = 'r1-48-probes';           exe = 'node';   args = @('probes.mjs');          log = 'r1-48-probes.log' },
  @{ name = 'r1-48-probe-gate';       exe = 'python'; args = @('check-probes.py');     log = 'r1-48-probe-gate.log' },
  @{ name = 'r2-delta';               exe = 'node';   args = @('delta.mjs');           log = 'r2-delta.log' },
  @{ name = 'r2-delta-gate';          exe = 'node';   args = @('delta-gate.mjs');      log = 'r2-delta-gate.log' },
  @{ name = 'schema-cases';           exe = 'node';   args = @('schema-cases.mjs');    log = 'schema-cases.log' },
  @{ name = 'schema-compare';         exe = 'python'; args = @('schema-compare.py');   log = 'schema-compare.log' },
  @{ name = 'r2-decimal-oracle';      exe = 'python'; args = @('reference.py');        log = 'r2-decimal-oracle.log' },
  @{ name = 'resolution-conflict';    exe = 'node';   args = @('resolution-conflict.mjs'); log = 'resolution-conflict.log' },
  @{ name = 'threshold-neighborhood-double'; exe = 'node'; args = @('threshold-neighborhood.mjs'); log = 'threshold-neighborhood-double.log' },
  @{ name = 'threshold-neighborhood-exact';  exe = 'python'; args = @('threshold-neighborhood.py'); log = 'threshold-neighborhood-exact.log' },
  @{ name = 'api-surface-check';      exe = 'node';   args = @('api-surface-check.mjs');   log = 'api-surface.log' }
)

$results = @()
foreach ($step in $steps) {
  Write-Host "=== RUN $($step.name)"
  $output = & $step.exe @($step.args) 2>&1 | Out-String
  $code = $LASTEXITCODE
  Write-Lf (Join-Path $logDir $step.log) $output
  $results += "$($step.name) EXIT=$code"
  Write-Host "=== EXIT $($step.name) = $code"
}
Write-Lf (Join-Path $logDir 'independent-results.txt') (($results -join "`n") + "`n")
Write-Host ($results -join "`n")
