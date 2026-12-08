param(
  [Parameter(Mandatory)][string]$Out,
  [string]$RepoRoot = 'E:\idle-fishing-review-fe003-final-20261207-2215'
)
$ErrorActionPreference = 'Stop'
$dest = Join-Path $Out 'evidence\compiled'
if (Test-Path $dest) { Remove-Item -Recurse -Force $dest }
New-Item -ItemType Directory -Force -Path $dest | Out-Null
$tsc = Join-Path $RepoRoot 'node_modules\typescript\bin\tsc'
Push-Location $RepoRoot
try {
  & node $tsc -p tests/frontend/fe-003-r1/tsconfig.json --outDir $dest
  if ($LASTEXITCODE -ne 0) { throw "tsc failed with $LASTEXITCODE" }
} finally { Pop-Location }
$src = Join-Path $RepoRoot 'apps\game-client\assets\scripts\runtime-dist'
$dst = Join-Path $dest 'apps\game-client\assets\scripts\runtime-dist'
New-Item -ItemType Directory -Force -Path (Split-Path $dst) | Out-Null
Copy-Item -Recurse -Force $src $dst
& node (Join-Path $Out 'probes\patch-relative-js.mjs') $dest
if ($LASTEXITCODE -ne 0) { throw "patch failed with $LASTEXITCODE" }
$count = (Get-ChildItem $dest -Recurse -Filter *.js -File).Count
"compiled dir ready: $dest ($count .js files)"
