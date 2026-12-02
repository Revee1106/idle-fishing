$ErrorActionPreference = 'Stop'
$rows = @()
Push-Location $PSScriptRoot
try {
  foreach ($step in @(
    @{ tool = 'python'; script = 'reference.py' },
    @{ tool = 'node'; script = 'numeric.mjs' },
    @{ tool = 'node'; script = 'config.mjs' },
    @{ tool = 'node'; script = 'perf.mjs' }
  )) {
    & $step.tool $step.script
    $code = $LASTEXITCODE
    $rows += [pscustomobject]@{ command = "$($step.tool) $($step.script)"; exitCode = $code }
    $log = ($rows | ConvertTo-Json -AsArray).Replace("`r`n", "`n") + "`n"
    [IO.File]::WriteAllText((Join-Path $PSScriptRoot 'commands.json'), $log)
    if ($code -ne 0) { throw "Failed: $($step.script) ($code)" }
  }
} finally {
  Pop-Location
}
