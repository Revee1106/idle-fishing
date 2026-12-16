# RED harness setup (reproducible)
# The pre-fix code is materialised OUTSIDE the repository so no history is modified:
#   RED=~/idle-fishing-cp1-red
#   mkdir -p \/apps/simulator/if-content-p1/s2/r1/cp1; printf '{"type":"module"}' > \/package.json
#   node -e "require('node:fs').symlinkSync('<repo>/node_modules','<RED>/node_modules','junction')"
#   for f in fixed.ts s2/domain.ts s2/observation.ts s2/r1/cp1/{run,pair,trace,c06,cases,hash,manifest,repository}.ts; do
#     git show a691a06:<path> > \/<path>; done   # a691a06 tree still carries the pre-fix files
#   node \/red-fXX.mjs / node \/green-mirror.mjs fXX
# scripts/ holds verbatim copies of the executed scripts.
