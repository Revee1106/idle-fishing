# Generates EVIDENCE_MANIFEST.sha256 over every real file byte in this report
# directory (excluding the manifest itself), sha256sum-compatible, sorted by path.
$ErrorActionPreference = 'Stop'
$root = 'E:\idle-fishing-be001-rework02\reports\backend\BE-001-REWORK-02'
$manifest = Join-Path $root 'EVIDENCE_MANIFEST.sha256'
$files = Get-ChildItem -Path $root -Recurse -File |
  Where-Object { $_.FullName -ne $manifest } |
  Sort-Object { $_.FullName.Substring($root.Length + 1).Replace('\', '/') }

$lines = foreach ($file in $files) {
  $rel = $file.FullName.Substring($root.Length + 1).Replace('\', '/')
  $hash = (Get-FileHash -Path $file.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
  "$hash  $rel"
}
$text = ($lines -join "`n") + "`n"
[System.IO.File]::WriteAllText($manifest, $text, (New-Object System.Text.UTF8Encoding($false)))
Write-Host "files=$($files.Count)"
Get-FileHash -Path $manifest -Algorithm SHA256 | ForEach-Object { "manifest-sha256=$($_.Hash.ToLowerInvariant())" }
