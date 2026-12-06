# BE-010-R1 · 证据清单

- 整改起点：`3f3a2b1f54fd563c6e2a986199fe3c72e5c2374d`
- Phase 0 冻结：`24e38e9e5f478dff8b07b26bc9c46b74153a645e`
- 本轮证据：`reports/backend/BE-010-R1/evidence/`
- 原 BE-010 原始证据：`reports/backend/BE-010/evidence/`（本轮已校验并强制归档）

## 1. 原 BE-010 证据补齐

- 原因：根 `.gitignore` 的 `*.log` 规则导致 14 个原始日志未推送；远端仅见 `SHA256SUMS.txt` 与 `contract.diff`。
- 核查：在 `BE-010/evidence` 执行 `sha256sum -c SHA256SUMS.txt`，14 个原始文件全部 OK。
- 处置：对明确证据文件执行 `git add -f`，未扩大忽略规则；未重新生成日志冒充原始证据。

## 2. 本轮命令与结果

| 命令 | 结果 | 日志 |
|---|---|---|
| `npm run verify:be010` | 36/36 + Node/Cocos ESM PASS | `verify-be010.log` |
| `npm run verify:be009` | 246/246 + ESM | `verify-be009.log` |
| `npm run verify:be008` | 137/137 | `verify-be008.log` |
| `npm run verify:be006` | 45/45 | `verify-be006.log` |
| `npm run verify` | 82/82 | `verify.log` |
| `verify:be001/2/3/4/5/7` | exit 0 | `verify-be00*.log` |
| 曲线一致性 | 6/6 | `curve-consistency.log` |
| `typecheck` / `typecheck:cocos` | PASS | `typecheck*.log` |

## 3. 文件 SHA-256

| 文件 | SHA-256 |
|---|---|
| `evidence/curve-consistency.log` | `3792b0c8edf94a2fcd4dc9152080bc1c648322e320982dec8d135d72d72e8ec7` |
| `evidence/typecheck-cocos.log` | `375da6707caab0da669686fd8d614b6a07513088cffa0f8fe6858743fcda28ae` |
| `evidence/typecheck.log` | `8d2bd92486211912f21f0af7b36564557a73dc1ec5efc7a7f09e648710b1d059` |
| `evidence/verify-be001.log` | `af890bcaaf5971ad712cccc29659a2f666ea1f2836503d1bced7a3bc6aa8093d` |
| `evidence/verify-be002.log` | `71f2ce442c481ae31d3fc9683d9ad1401f4a74991b3821322ac09bec97fa3c93` |
| `evidence/verify-be003.log` | `10cb1a6f118068c917ec7e5cf434db8d9e33aa2eb1b7791baf250bd28283b7a4` |
| `evidence/verify-be004.log` | `d5b4fdc99ff5693397ea9b0d8d253acb61438f11bb2b9972d157e43521f21836` |
| `evidence/verify-be005.log` | `9894ddcad5c0e33c6aaed4da7365c2d050f46d190125616e0c210dd42d50ed05` |
| `evidence/verify-be006.log` | `5008a016c5b0c0446362780575f8011717f40827e1785c954a387b00f2a361b8` |
| `evidence/verify-be007.log` | `6d18c11ac060903a75a58be385918d0ae80585e7daa54ef1c008db76caa22c4e` |
| `evidence/verify-be008.log` | `be7a094357d17ab217214c8d1ba9cd8a7364caf598e34424a0980beb25feecea` |
| `evidence/verify-be009.log` | `9a2194ef5b408f4d5d8b8df55c5b8a8f4a39887b62afc325a2ccae296ab6ff87` |
| `evidence/verify-be010.log` | `865508c1eef14bb35bd06b5be23b179560e33362ed19393bc93113816a64b243` |
| `evidence/verify.log` | `4f8f9c573311b3ed1bcee9258f50adbfbf090bdb9cb963a26f8e25f9c71d3ffb` |
