param(
  [Parameter(Mandatory)][string] $ReviewOutput,
  [Parameter(Mandatory)][string] $R1Root,
  [ValidateSet('All', 'Advertising', 'EarlyHistory', 'LateHistory')][string] $Group = 'All'
)
$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '../../../..')).Path
Set-Location $repo
$ev = Join-Path $PSScriptRoot 'green'
$exitFile = Join-Path $ev 'exits.txt'
$probeRoot = Join-Path ([System.IO.Path]::GetTempPath()) ('be010-r4-probes-' + [guid]::NewGuid())
New-Item -ItemType Directory -Force -Path $ev, $probeRoot | Out-Null
"Candidate $(git rev-parse HEAD) | $Group | $repo" | Set-Content $exitFile
function Run-Gate([string]$label, [string]$command, [string[]]$argv) {
  & $command @argv *> (Join-Path $ev "$label.log")
  "$label | $LASTEXITCODE | $command $($argv -join ' ')" | Add-Content $exitFile
  Write-Output "$label exit=$LASTEXITCODE"
}
if ($Group -in 'All', 'Advertising') {
  foreach ($name in 'contracts','game-config','game-core','game-application') {
    $parent = (Resolve-Path -LiteralPath (Join-Path $repo "packages/$name")).Path
    $target = [IO.Path]::GetFullPath((Join-Path $parent 'dist'))
    if ($target -ne [IO.Path]::GetFullPath((Join-Path $repo "packages/$name/dist"))) { throw "Unexpected build directory $target" }
    if (Test-Path -LiteralPath $target) {
      $resolved = (Resolve-Path -LiteralPath $target).Path
      if ($resolved -ne $target) { throw "Unexpected resolved build directory $resolved" }
      $item = Get-Item -LiteralPath $target
      if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Unexpected link $target" }
      Remove-Item -LiteralPath $target -Recurse -Force
    }
    if (Test-Path -LiteralPath $target) { throw "Build directory remains $target" }
    "Absent: $target" | Add-Content (Join-Path $ev 'clean-dist.log')
  }
  Run-Gate 'verify-be010-clean' 'npm.cmd' @('run','verify:be010')
  Run-Gate 'r4-time-evidence' 'node' @('--test','tests/backend/be-010/r4-time-evidence.test.ts')
  $repoUri = ([uri]("$repo/")).AbsoluteUri
  $r1Uri = ([uri]("$R1Root/")).AbsoluteUri
  foreach ($file in Get-ChildItem (Join-Path $PSScriptRoot 'original-probes') -Filter '*.mjs') {
    $dest = Join-Path $probeRoot $file.Name
    $original = [IO.File]::ReadAllText($file.FullName)
    $adapted = $original.Replace('../../../idle-fishing-review-be010-gemini/', $repoUri)
    if ($adapted.Replace($repoUri, '../../../idle-fishing-review-be010-gemini/') -cne $original) { throw "Non-path change in $file" }
    [IO.File]::WriteAllText($dest, $adapted)
    Run-Gate $file.BaseName 'node' @('--test',$dest)
  }
  foreach ($file in Get-ChildItem (Join-Path $ReviewOutput 'evidence/historical-probes') -Filter '*.mjs') {
    $dest = Join-Path $probeRoot $file.Name
    $original = [IO.File]::ReadAllText($file.FullName)
    $adapted = $original.Replace('file:///E:/idle-fishing-review-be010-gemini-r1/',$r1Uri).Replace('file:///E:/idle-fishing-review-be010-gemini/',$repoUri)
    if ($adapted.Replace($r1Uri,'file:///E:/idle-fishing-review-be010-gemini-r1/').Replace($repoUri,'file:///E:/idle-fishing-review-be010-gemini/') -cne $original) {
      throw "Non-path change in $file"
    }
    [IO.File]::WriteAllText($dest, $adapted)
  }
  foreach ($file in Get-ChildItem $probeRoot -Filter '*.test.mjs' | Where-Object Name -notlike 'probe-*') {
    Run-Gate ('historical-' + $file.BaseName) 'node' @('--test',$file.FullName)
  }
  Run-Gate 'coverage-be010' 'node' @('--experimental-test-coverage','--test','tests/backend/be-010/*.test.ts')
}
if ($Group -in 'All', 'EarlyHistory') {
  Run-Gate 'verify-be009' 'npm.cmd' @('run','verify:be009')
  Run-Gate 'verify' 'npm.cmd' @('run','verify')
  foreach ($n in 1..4) {
    $suite = '{0:000}' -f $n
    Run-Gate "verify-be$suite" 'npm.cmd' @('run',"verify:be$suite")
  }
}
if ($Group -in 'All', 'LateHistory') {
  if ($Group -eq 'LateHistory') {
    foreach ($build in 'build:contracts', 'build:config', 'build:cocos', 'build:application', 'build:cocos:application') {
      Run-Gate ('setup-' + $build.Replace(':','-')) 'npm.cmd' @('run',$build)
      if ($LASTEXITCODE) { throw "Build prerequisite failed: $build" }
    }
  }
  foreach ($n in 5..8) {
    $suite = '{0:000}' -f $n
    Run-Gate "verify-be$suite" 'npm.cmd' @('run',"verify:be$suite")
  }
  Run-Gate 'curve-consistency' 'node' @('--test','tests/integration/curve-consistency.test.ts')
  Run-Gate 'r5-retention-matrix' 'node' @('--test','tests/backend/be-009/r5-retention-matrix.test.ts')
  Run-Gate 'd02' 'node' @('--test','tests/backend/be-009/special-rod-archive.test.ts')
  Run-Gate 'save-t06' 'node' @('--test','tests/backend/be-009/offline-consistency.test.ts')
  Run-Gate 'typecheck' 'npm.cmd' @('run','typecheck')
  Run-Gate 'typecheck-cocos' 'npm.cmd' @('run','typecheck:cocos')
}
