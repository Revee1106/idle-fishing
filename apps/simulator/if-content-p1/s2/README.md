# S2A simulator

Run from the workspace root with Node 24 and the locked dependencies.

```powershell
npm ci
npm run build
npm run build:config
npm run build:application
npm exec --no -- tsc -p apps/simulator/if-content-p1/s2/tsconfig.json --noEmit
node --test tests/content/if-content-p1/sim/s2/s2.test.ts
```

The A1 diagnostic inputs are fixed by diagnostics.json. These commands were already consumed by the checkpoint. The reservation prevents an accidental rerun under another ID.

```powershell
node apps/simulator/if-content-p1/s2/run.ts diagnose --case C01 --seed 89 --run-id a1-c01-89
node apps/simulator/if-content-p1/s2/run.ts diagnose --case C02 --seed 89 --run-id a1-c02-89
```

The application gates actual offline settlement on a ThreeSlotSaveRepository. The in-memory fixture therefore changes the file port only. The disk fixture uses a new private temporary directory. The C02 failure is injected at the save commit port and does not alter the production engine or storage algorithms.

The observer uses the exported engine factory with the same production settlement function and forwards the unchanged advance context. It reads cash before and after each settlement, before the next settlement, and at the final slice output. The start operation can append one refill entry before the next settlement. Each cash boundary requires the preceding last entry to remain present and reconciles incoming gold, outgoing gold, and balance. The evidence journal records candidates first and separate physical commit outcomes. Only a confirmed range contributes irreversible assets. The shorter observation boundary does not shorten engine slices.

A1 executes no ordinary smoke. C03–C08, strategy registration, frozen manifests and the final trajectory verification remain pending.

## A2 registered commands

The S2A manifest binds the production pack, source digest, strategies, seed, calendar and budgets. Only the enumerated S2A scenario keys can run. The plan commands make no saved game and confer no S2B execution authority.

```powershell
node apps/simulator/if-content-p1/s2/run.ts validate --manifest apps/simulator/if-content-p1/s2/s2a-manifest.json
node apps/simulator/if-content-p1/s2/run.ts run --manifest apps/simulator/if-content-p1/s2/s2a-manifest.json --cell H01 --seed 1 --run-id a3-h01
node apps/simulator/if-content-p1/s2/run.ts run --manifest apps/simulator/if-content-p1/s2/s2a-manifest.json --cell H02 --seed 1 --run-id a3-h02
node apps/simulator/if-content-p1/s2/run.ts run --manifest apps/simulator/if-content-p1/s2/s2a-manifest.json --cell H03 --seed 1 --run-id a3-h03
node apps/simulator/if-content-p1/s2/run.ts run --manifest apps/simulator/if-content-p1/s2/s2a-manifest.json --cell H04 --seed 1 --run-id a3-h04
node apps/simulator/if-content-p1/s2/run.ts run --manifest apps/simulator/if-content-p1/s2/s2a-manifest.json --cell H05 --seed 1 --run-id a3-h05
node apps/simulator/if-content-p1/s2/run.ts run --manifest apps/simulator/if-content-p1/s2/s2a-manifest.json --cell H06 --seed 1 --run-id a3-h06
node apps/simulator/if-content-p1/s2/run.ts run --manifest apps/simulator/if-content-p1/s2/s2a-manifest.json --cell H07 --seed 1 --run-id a3-h07
node apps/simulator/if-content-p1/s2/run.ts run --manifest apps/simulator/if-content-p1/s2/s2a-manifest.json --cell D01 --seed 89 --run-id a3-d01
node apps/simulator/if-content-p1/s2/run.ts run --manifest apps/simulator/if-content-p1/s2/s2a-manifest.json --cell D02 --seed 89 --run-id a3-d02
node apps/simulator/if-content-p1/s2/run.ts run --manifest apps/simulator/if-content-p1/s2/s2a-manifest.json --cell D03 --seed 89 --run-id a3-d03
node apps/simulator/if-content-p1/s2/run.ts run --manifest apps/simulator/if-content-p1/s2/s2a-manifest.json --cell F01 --seed 1 --run-id a3-f01
node apps/simulator/if-content-p1/s2/run.ts run --manifest apps/simulator/if-content-p1/s2/s2a-manifest.json --cell F02 --seed 1 --run-id a3-f02
node apps/simulator/if-content-p1/s2/run.ts run --manifest apps/simulator/if-content-p1/s2/s2a-manifest.json --cell F03 --seed 1 --run-id a3-f03
node apps/simulator/if-content-p1/s2/run.ts run --manifest apps/simulator/if-content-p1/s2/s2a-manifest.json --cell F04 --seed 1 --run-id a3-f04
node apps/simulator/if-content-p1/s2/run.ts run --manifest apps/simulator/if-content-p1/s2/s2a-manifest.json --cell F05 --seed 1 --run-id a3-f05
node apps/simulator/if-content-p1/s2/run.ts run --manifest apps/simulator/if-content-p1/s2/s2a-manifest.json --cell F06 --seed 1 --run-id a3-f06
node apps/simulator/if-content-p1/s2/run.ts diagnose --case C03 --seed 89 --run-id a3-c03-89
node apps/simulator/if-content-p1/s2/run.ts diagnose --case C04 --seed 89 --run-id a3-c04-89
node apps/simulator/if-content-p1/s2/run.ts diagnose --case C05 --seed 89 --run-id a3-c05-89
node apps/simulator/if-content-p1/s2/run.ts diagnose --case C06 --seed 89 --run-id a3-c06-89
node apps/simulator/if-content-p1/s2/run.ts diagnose --case C07 --seed 89 --run-id a3-c07-89
node apps/simulator/if-content-p1/s2/run.ts diagnose --case C08 --seed 89 --run-id a3-c08-89
```

Read-only plan and evidence commands

```powershell
node apps/simulator/if-content-p1/s2/run.ts plan --seeds 1
node apps/simulator/if-content-p1/s2/run.ts plan --seeds 10
node apps/simulator/if-content-p1/s2/run.ts plan --seeds 100
node apps/simulator/if-content-p1/s2/run.ts content-plan
node apps/simulator/if-content-p1/s2/run.ts verify --run-id a3-h01
```

Numeric percentiles use nearest rank. Time percentiles use Kaplan–Meier with same-time events before censoring. A percentile remains unidentified if survival does not reach the requested threshold. The final sample register preserves failures and unattempted rows. R01–R22 and full population endpoints remain separately tracked.
