<#
OBS-04 (reviewer-owned, independent): final build artifact provenance.

A. Legitimate rebuild state: verify counts, frozen digests, toolchain metadata and fail-closed flags of the real
   provenance + trusted cache produced by the candidate tooling.
B. Stale / tampered build artifacts: run the isolation audit against a COPY of the formal build output, then
   re-run the provenance --strict-cache gate against the untouched repo to see whether build-output tampering is
   visible to provenance at all.
C. Wrong source: in a scratch clone with its own npm ci, mutate a real BE-009 source file and require the
   sync/build gate to fail closed (and clean up) instead of emitting artifacts from wrong source.
D. Re-audit after a legitimate rebuild/restore.

Usage: powershell -File probes/obs04-artifact-provenance.ps1 -Out <outputDir> [-RepoRoot <clone>]
#>
param(
  [Parameter(Mandatory)][string]$Out,
  [string]$RepoRoot = 'E:\idle-fishing-review-fe003-final-20261207-2215'
)
$ErrorActionPreference = 'Continue'
$ev = Join-Path $Out 'evidence\obs04'
New-Item -ItemType Directory -Force -Path $ev | Out-Null
$log = Join-Path $ev 'obs04.log'
if (Test-Path $log) { Remove-Item $log -Force }
function Write-Log([string]$m) { $m | Tee-Object -FilePath $log -Append | Out-Null; Write-Host $m }

$result = [ordered]@{ schema = 'fe003-review-obs04-artifact-provenance-v1'; executedAtUtc = (Get-Date -Format o); steps = [ordered]@{} }

# ---------------- A. Legitimate rebuild state ----------------
$provPath = Join-Path $RepoRoot 'apps/game-client/build/fe003-runtime-provenance.json'
$cachePath = Join-Path $RepoRoot 'apps/game-client/build/fe003-trusted-build-cache.json'
$prov = Get-Content $provPath -Raw | ConvertFrom-Json
$cache = Get-Content $cachePath -Raw | ConvertFrom-Json
$result.steps.legitRebuild = [ordered]@{
  provenanceSource                = $prov.provenanceSource
  builtDuringSync                 = $prov.builtDuringSync
  backendFrozenSha                = $prov.backendFrozenSha
  backendVerifiedSha              = $prov.backendVerifiedSha
  syncedFileCount                 = $prov.syncedFileCount
  mjsModuleCount                  = $prov.mjsModuleCount
  combinedManifestSha256          = $prov.combinedManifestSha256
  contractsDistIndexDtsSha256     = $prov.contractsDistIndexDtsSha256
  inputDigestSha256               = $prov.inputDigestSha256
  node                            = $prov.versions.node
  typescript                      = $prov.versions.typescript
  cocosCreator                    = $prov.versions.cocosCreator
  cacheSchema                     = $cache.schema
  cacheInputDigestMatchesProvenance = ($cache.inputDigestSha256 -eq $prov.inputDigestSha256)
  cacheCombinedMatchesProvenance  = ($cache.combinedManifestSha256 -eq $prov.combinedManifestSha256)
  toolchainCompilerSha            = $prov.toolchain.typescriptCompilerSha256
}
Write-Log "A: provenanceSource=$($prov.provenanceSource) files=$($prov.syncedFileCount) mjs=$($prov.mjsModuleCount) combined=$($prov.combinedManifestSha256)"

# ---------------- B. Stale / tampered build artifacts ----------------
$copyRoot = Join-Path $ev 'build-root-tampered'
if (Test-Path $copyRoot) { Remove-Item -Recurse -Force $copyRoot }
New-Item -ItemType Directory -Force -Path $copyRoot | Out-Null
Copy-Item -Recurse -Force (Join-Path $RepoRoot 'apps/game-client/build/web-mobile') (Join-Path $copyRoot 'web-mobile')
$auditScript = Join-Path $RepoRoot 'tests/frontend/fe-002-r1/audit-build-isolation.mjs'

$auditOnCopy = Join-Path $ev 'audit-copy-pristine.json'
& node $auditScript "--targets=web-mobile" "--build-root=$copyRoot" "--out=$auditOnCopy" 2>&1 | Out-File -Encoding utf8 (Join-Path $ev 'audit-copy-pristine.log')
$result.steps.copyPristineAuditExit = $LASTEXITCODE

# B1: remove a required formal symbol from the bundle
$indexJs = Join-Path $copyRoot 'web-mobile/assets/main/index.js'
$origIndex = Get-Content $indexJs -Raw
($origIndex -replace 'ThreeSlotSaveRepository', 'ThreeSlotSaveRepositry') | Set-Content -NoNewline -Encoding utf8 $indexJs
$auditB1 = Join-Path $ev 'audit-copy-symbol-removed.json'
& node $auditScript "--targets=web-mobile" "--build-root=$copyRoot" "--out=$auditB1" 2>&1 | Out-File -Encoding utf8 (Join-Path $ev 'audit-copy-symbol-removed.log')
$result.steps.symbolRemovedAuditExit = $LASTEXITCODE
$b1 = Get-Content $auditB1 -Raw | ConvertFrom-Json
$result.steps.symbolRemovedFailures = @($b1.targets.'web-mobile'.failures)
$origIndex | Set-Content -NoNewline -Encoding utf8 $indexJs

# B2: keep every required symbol but rewrite the embedded runtime payload (slot filename constant)
$touched = 0
Get-ChildItem $copyRoot -Recurse -File -Include *.js, *.mjs | ForEach-Object {
  $t = Get-Content $_.FullName -Raw
  if ($t -and $t.Contains('save_slot_')) {
    ($t -replace 'save_slot_', 'save_slotX_') | Set-Content -NoNewline -Encoding utf8 $_.FullName
    $touched += 1
  }
}
$result.steps.embeddedRuntimeRewrittenFiles = $touched
$auditB2 = Join-Path $ev 'audit-copy-embedded-runtime-rewritten.json'
& node $auditScript "--targets=web-mobile" "--build-root=$copyRoot" "--out=$auditB2" 2>&1 | Out-File -Encoding utf8 (Join-Path $ev 'audit-copy-embedded-runtime-rewritten.log')
$result.steps.embeddedRuntimeRewrittenAuditExit = $LASTEXITCODE
$b2 = Get-Content $auditB2 -Raw | ConvertFrom-Json
$result.steps.embeddedRuntimeRewrittenStatus = $b2.overallStatus
$result.steps.embeddedRuntimeRewrittenFailures = @($b2.targets.'web-mobile'.failures)

# B3: does the provenance strict-cache gate see build-output tampering at all?
Push-Location $RepoRoot
& node apps/game-client/scripts/sync-be009-runtime.mjs --strict-cache 2>&1 | Out-File -Encoding utf8 (Join-Path $ev 'strict-cache-after-copy-tamper.log')
$result.steps.strictCacheExitAfterBuildCopyTamper = $LASTEXITCODE
Pop-Location

# ---------------- C. Wrong source in a scratch clone ----------------
$scratch = Join-Path $ev 'wrong-source-repo'
if (Test-Path $scratch) { Remove-Item -Recurse -Force $scratch }
& git clone --quiet --no-hardlinks $RepoRoot $scratch 2>&1 | Out-Null
& git -C $scratch checkout --quiet --detach 20f2e3746c14973dadb683ce8ee088670b2f3055 2>&1 | Out-Null
$result.steps.scratchHead = (& git -C $scratch rev-parse HEAD)
Push-Location $scratch
& npm ci --ignore-scripts --silent 2>&1 | Out-File -Encoding utf8 (Join-Path $ev 'scratch-npm-ci.log')
if ($LASTEXITCODE -ne 0) { Write-Log "C: scratch npm ci failed $LASTEXITCODE"; $result.steps.scratchNpmCiFailed = $true }
& node apps/game-client/scripts/sync-be009-runtime.mjs --build 2>&1 | Out-File -Encoding utf8 (Join-Path $ev 'scratch-sync-baseline.log')
$result.steps.scratchBaselineSyncExit = $LASTEXITCODE
$baselineProv = Join-Path $scratch 'apps/game-client/build/fe003-runtime-provenance.json'
if (Test-Path $baselineProv) {
  $bp = Get-Content $baselineProv -Raw | ConvertFrom-Json
  $result.steps.scratchBaselineCombined = $bp.combinedManifestSha256
  $result.steps.scratchBaselineFileCount = $bp.syncedFileCount
}
Add-Content -Encoding utf8 -Path 'packages/game-application/src/index.ts' -Value "`nexport const OBS04_WRONG_SOURCE = 1;`n"
& node apps/game-client/scripts/sync-be009-runtime.mjs --build 2>&1 | Out-File -Encoding utf8 (Join-Path $ev 'scratch-sync-wrong-source.log')
$result.steps.wrongSourceSyncExit = $LASTEXITCODE
$result.steps.wrongSourceRuntimeDistPresent = (Test-Path 'apps/game-client/assets/scripts/runtime-dist')
$result.steps.wrongSourceProvenancePresent = (Test-Path 'apps/game-client/build/fe003-runtime-provenance.json')
$result.steps.wrongSourceCachePresent = (Test-Path 'apps/game-client/build/fe003-trusted-build-cache.json')
$tail = @()
foreach ($line in (Get-Content (Join-Path $ev 'scratch-sync-wrong-source.log') -Tail 8)) {
  $text = [string]$line
  if ($text.Length -gt 500) { $tail += $text.Substring(0, 500) + ' ...[truncated]' } else { $tail += $text }
}
$result.steps.wrongSourceLogTail = $tail
& git checkout -- packages/game-application/src/index.ts
& node apps/game-client/scripts/sync-be009-runtime.mjs --build 2>&1 | Out-File -Encoding utf8 (Join-Path $ev 'scratch-sync-restored.log')
$result.steps.restoredSyncExit = $LASTEXITCODE
if (Test-Path $baselineProv) {
  $rp = Get-Content $baselineProv -Raw | ConvertFrom-Json
  $result.steps.restoredCombinedMatchesBaseline = ($rp.combinedManifestSha256 -eq $result.steps.scratchBaselineCombined)
}
Pop-Location

# ---------------- D. Re-audit the real formal build ----------------
$auditFinal = Join-Path $ev 'audit-final-real-build.json'
Push-Location $RepoRoot
& node $auditScript '--targets=web-mobile' "--out=$auditFinal" 2>&1 | Out-File -Encoding utf8 (Join-Path $ev 'audit-final-real-build.log')
$result.steps.finalRealAuditExit = $LASTEXITCODE
& node apps/game-client/scripts/sync-be009-runtime.mjs --strict-cache 2>&1 | Out-File -Encoding utf8 (Join-Path $ev 'strict-cache-final.log')
$result.steps.finalStrictCacheExit = $LASTEXITCODE
Pop-Location

$assertions = [ordered]@{
  'A_legit_provenance_has_frozen_counts'                    = ($prov.syncedFileCount -eq 160 -and $prov.mjsModuleCount -eq 80)
  'A_legit_provenance_has_frozen_digests'                   = ($prov.combinedManifestSha256 -eq '3353d7f4859fb780b06ecfa5082b434722ce42558b71e53ea7e2f4675173e0c9' -and $prov.contractsDistIndexDtsSha256 -eq 'cfa162f62ee73fe429cb97a256ccf1b9c38a73dc08140822ef54c39abc928781')
  'A_legit_provenance_records_real_toolchain'               = ($prov.versions.node -eq 'v24.20.0' -and $prov.versions.typescript -eq '5.9.3' -and $null -ne $prov.toolchain.typescriptCompilerSha256)
  'A_trusted_cache_matches_provenance'                      = ($cache.inputDigestSha256 -eq $prov.inputDigestSha256 -and $cache.combinedManifestSha256 -eq $prov.combinedManifestSha256)
  'B0_pristine_copy_audit_passes'                           = ($result.steps.copyPristineAuditExit -eq 0)
  'B1_missing_formal_symbol_is_detected'                    = ($result.steps.symbolRemovedAuditExit -ne 0)
  'B2_embedded_runtime_rewrite_not_detected__documented_gap' = ($result.steps.embeddedRuntimeRewrittenAuditExit -eq 0)
  'B3_strict_cache_does_not_cover_build_output__documented_gap' = ($result.steps.strictCacheExitAfterBuildCopyTamper -eq 0)
  'C_baseline_scratch_sync_passes'                          = ($result.steps.scratchBaselineSyncExit -eq 0 -and $result.steps.scratchBaselineFileCount -eq 160)
  'C_wrong_source_fails_closed'                             = ($result.steps.wrongSourceSyncExit -ne 0)
  'C_wrong_source_leaves_no_artifacts'                      = (-not $result.steps.wrongSourceRuntimeDistPresent -and -not $result.steps.wrongSourceProvenancePresent -and -not $result.steps.wrongSourceCachePresent)
  'D_restored_source_rebuild_matches_baseline'              = ($result.steps.restoredSyncExit -eq 0 -and $result.steps.restoredCombinedMatchesBaseline -eq $true)
  'D_final_real_audit_and_strict_cache_pass'                = ($result.steps.finalRealAuditExit -eq 0 -and $result.steps.finalStrictCacheExit -eq 0)
}
$result.assertions = $assertions
$result.failed = @($assertions.Keys | Where-Object { -not $assertions[$_] })
($result | ConvertTo-Json -Depth 8) | Set-Content -Encoding utf8 (Join-Path $ev 'obs04-artifact-provenance.json')
Write-Log ''
foreach ($k in $assertions.Keys) { Write-Log ("  {0} {1}" -f ($(if ($assertions[$k]) { 'PASS' } else { 'FAIL' })), $k) }
Write-Log "failed=$($result.failed.Count)"
if ($result.failed.Count -gt 0) { exit 1 } else { exit 0 }
