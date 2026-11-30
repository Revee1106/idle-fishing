# BE-001-REWORK-02 engineering regression runner.
# Runs the nine mandated commands from the isolated workspace and records
# the real stdout/stderr plus the real exit code of each command.
$ErrorActionPreference = 'Continue'
$root = 'E:\idle-fishing-be001-rework02'
$logDir = Join-Path $root 'reports\backend\BE-001-REWORK-02\evidence\logs'
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
Set-Location $root

function Write-Lf([string]$path, [string]$text) {
  [System.IO.File]::WriteAllText($path, ($text -replace "`r`n", "`n"), (New-Object System.Text.UTF8Encoding($false)))
}

$commands = @(
  @{ name = 'npm-ci';                          command = 'npm ci --ignore-scripts --no-audit --no-fund' },
  @{ name = 'build-contracts';                 command = 'npm run build:contracts' },
  @{ name = 'typecheck-contracts';             command = 'npm run typecheck:contracts' },
  @{ name = 'typecheck-config';                command = 'npm run typecheck:config' },
  @{ name = 'build-config';                    command = 'npm run build:config' },
  @{ name = 'typecheck-contracts-consumers';   command = 'npm run typecheck:contracts:consumers' },
  @{ name = 'test-be001';                      command = 'npm run test:be001' },
  @{ name = 'verify-be001';                    command = 'npm run verify:be001' },
  @{ name = 'verify';                          command = 'npm run verify' }
)

$results = @()
foreach ($entry in $commands) {
  Write-Host "=== RUN $($entry.name) : $($entry.command)"
  $output = Invoke-Expression $entry.command 2>&1 | Out-String
  $code = $LASTEXITCODE
  Write-Lf (Join-Path $logDir ($entry.name + '.log')) $output
  $results += "$($entry.name) EXIT=$code"
  Write-Host "=== EXIT $($entry.name) = $code"
}
Write-Lf (Join-Path $logDir 'command-results.txt') (($results -join "`n") + "`n")
Write-Host ($results -join "`n")
