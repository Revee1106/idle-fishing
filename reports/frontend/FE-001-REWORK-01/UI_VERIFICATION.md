# FE-001-REWORK-01 UI Verification Report

## 1. Real Compiled Cocos 3.8.8 Web Runtime Verification

All UI checks executed inside the actual compiled `apps/game-client/build/web-mobile` bundle via headless Chrome DevTools Protocol (CDP), with zero console errors and zero uncaught page exceptions (`evidence/fe001-web-e2e-results.json`, `evidence/chrome-review.json`).

## 2. Viewport & Safe-Area Geometry Verification

| Scenario | Viewport (CSS px) | Safe Insets (CSS px) | Measured Toolbar Screen Bounds (CSS px) | Pointer & Visual Result | Screenshot |
|---|---|---|---|---|---|
| Default S0 Boot | `390x844` | Default | `Canvas` children: `Camera`, `CodeFirstRoot`, `SpikeModalOverlay`, `StorageRecoveryOverlay` | `W01` PASS — S0 default boot untouched | `evidence/default-s0.png` |
| Portrait Home + Online/Offline Overflow | `390x844` | `T=47, B=34, L=0, R=0` | `StartFishing` enabled (`cmd=true`), `Back [N/A]` locked | Zero S0 bleed-through; displays `[COMMAND_REPLY]` + `[SUBSCRIPTION] BAIT_REWARD_OVERFLOW` + Offline Report overflow rows | `evidence/fe001-web-portrait-home-overflow.png` |
| Portrait Corrupt Preview A (`W05`) | `390x844` | `T=47, B=34, L=0, R=0` | `Route: recovery`; `Confirm Corrupt Marker` enabled; `Recover Save [N/A]`, `Back [N/A]`, `Start Fishing [LOCKED]` locked | Displays `domain=idle_fishing_formal`, `gen=1/review-a`, `rev=5`, `marker=aaaaaaaaaaaa..`, `slots=cccccccccccc..`, `Warning: Review checkpoint a` | `evidence/portrait-preview-A.png` |
| Portrait Release After Drift A -> B (`W06`) | `390x844` | `T=47, B=34, L=0, R=0` | Press on A -> B arrives -> Release | `requests: []` (0 requests sent); displays `gen=1/review-b`, `marker=bbbbbbbbbbbb..`, `slots=dddddddddddd..`, `PREVIEW CHANGED: previous confirmation cancelled` | `evidence/portrait-release-after-drift.png` |
| Portrait Concurrent Drift Re-Preview (`verify-fe001-web`) | `390x844` | `T=47, B=34, L=0, R=0` | `Route: recovery`, `Back [N/A]` | Displays `rev=6`, `marker=sha256-m1`, `slots=sha256-s6`, `CONCURRENT_RECOVERY_STATE_CHANGED — re-verify preview before confirming.` | `evidence/fe001-web-portrait-corrupt-drift.png` |
| Narrow Asymmetric Safe Area (`W15`) | `320x568` | `L=70, T=35, B=20, R=0` | `StartFishing`: `x=[79.31, 192.96], y=[189.76, 206.78]`; `Reports`: `x=[197.04, 310.69]` | Strictly inside `[70, 320] x [35, 548]`; `click('Reports')` succeeds; `Back [N/A]` on `home` | `evidence/narrow-safe-insets.png` |
| Automatic Resize + Landscape Pointer (`W16`, `W17`) | `844x390` | Auto `0`, then `L=44, R=44, B=21` | `StartFishing`: `x=[279.04, 419.48], y=[58.77, 79.80]`; `Reports`: `x=[424.52, 564.96]` | Auto-switched to `LANDSCAPE` with no manual `applyViewport`; pointer click dispatches (`n0=3 -> n1=4`); strictly inside `[44, 800]` | `evidence/landscape-real-pointer.png` |
| Landscape Reports + Back Enabled (`verify-fe001-web`) | `844x390` | `T=0, B=21, L=44, R=44` | `Route: reports`, `<- Back` enabled (`backEnabled=true -> false` after `back()`) | Full Offline Report Bait Overflow list visible; clean centered fit | `evidence/fe001-web-landscape-reports-overflow.png` |

## 3. Interactive State & Lifecycle Verification

- **Locked buttons (`W08`, `W09`)**: `BtnFormalStartFishing.interactable === false` during `FROZEN`; real pointer click triggers 0 API calls and preserves `lastCommand` (`BUSY`) byte-for-byte.
- **Same-page standard recovery (`W10`)**: `BtnFormalRecoverStandard` renders enabled `Recover Save` (`recover=true`) under `PENDING_RECOVERY_REQUIRED` and disabled `Recover Save [N/A]` under `TX_STATE_CORRUPT`.
- **DELETED retryable failure (`W12`, `W13`)**: Double-click sends 1 `startNewGame()`; after `BUSY` rejection, `BtnFormalStartNewGame` immediately returns to `interactable: true, label: 'Start New Game'`.
- **Mandatory route preemption (`W05`, `W11`, `W14`)**: Entering `FROZEN`, `DELETED`, or `INITIALIZING` while on `reports` immediately transitions to `recovery`, `deleted`, or `boot` and locks `BtnFormalBack`.
- **Platform visibility forwarding (`W18`)**: `document.visibilitychange` (`hidden` -> `visible`) forwards `['onHide', 'onShow']` to the injected `ApplicationApi`.
- **Node destroy auto-detachment & re-verify prompt clearing (`W19`, `W20`, `W21`)**: `view.node.destroy()` triggers `FormalShellNodeLifecycle.onDestroy()` -> `dispose()`, preventing stale `Label` mutations (`errors=0`, `before === after`); remounting onto `RUNNING/READY` clears the stale `re-verify preview` instruction and tears down cleanly to `0` subscribers.
