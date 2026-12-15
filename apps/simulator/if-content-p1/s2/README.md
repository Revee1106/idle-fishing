# S2A simulator

Run from the workspace root with Node 24 and the locked dependencies.

\`\`\`powershell
npm ci
npm run build
npm run build:config
npm run build:application
npm exec --no -- tsc -p apps/simulator/if-content-p1/s2/tsconfig.json --noEmit
node --test tests/content/if-content-p1/sim/s2/s2.test.ts
\`\`\`

The A1 diagnostic inputs are fixed by diagnostics.json. These commands were already consumed by the checkpoint. The reservation prevents an accidental rerun under another ID.

\`\`\`powershell
node apps/simulator/if-content-p1/s2/run.ts diagnose --case C01 --seed 89 --run-id a1-c01-89
node apps/simulator/if-content-p1/s2/run.ts diagnose --case C02 --seed 89 --run-id a1-c02-89
\`\`\`

The application gates actual offline settlement on a ThreeSlotSaveRepository. The in-memory fixture therefore changes the file port only. The disk fixture uses a new private temporary directory. The C02 failure is injected at the save commit port and does not alter the production engine or storage algorithms.

The observer uses the exported engine factory with the same production settlement function and forwards the unchanged advance context. It reads cash before and after each settlement, before the next settlement, and at the final slice output. The start operation can append one refill entry before the next settlement. Each cash boundary requires the preceding last entry to remain present and reconciles incoming gold, outgoing gold, and balance. The evidence journal records candidates first and separate physical commit outcomes. Only a confirmed range contributes irreversible assets. The shorter observation boundary does not shorten engine slices.

A1 executes no ordinary smoke. C03–C08, strategy registration, frozen manifests and the final trajectory verification remain pending.
