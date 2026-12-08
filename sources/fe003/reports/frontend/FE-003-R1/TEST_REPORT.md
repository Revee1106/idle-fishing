# FE-003-R1 全量测试报告（Test Report）

## 1. Cocos Creator 3.8.8 全 6 目标构建与隔离审计

| 目标 | 文件数 | 总字节数 | 清单 SHA-256 摘要 | 启动场景 | 状态 |
| --- | ---: | ---: | --- | --- | --- |
| `web-mobile` | 25 | 2,642,464 | `5b5cb1c3fb282b631c845e9cb3875640b440f686471afca457a8d30f8eddfd85` | `MainGame.scene` | **PASS** |
| `wechatgame` | 37 | 2,554,410 | `8d3517fe6bb4ce9d09394453d3a6a64767d025684bdbab22af09c9a6d9f51bbc` | `MainGame.scene` | **PASS** |
| `web-mobile-fe003-dev` | 25 | 2,663,458 | `d7e6e461c7ac106a1b1bc218fd020f6f48dbaedb5af7caa36006aee78b937343` | `Fe003Dev.scene` | **PASS** |
| `web-mobile-fe002-dev` | 25 | 2,655,775 | `d7602b4115011b506086e2692a6b21efbfbea461be9daf4986d98d2953332fdb` | `Fe002Dev.scene` | **PASS** |
| `web-mobile-fe001-dev` | 25 | — | — | `Boot.scene` (`FE-001`) | **PASS** |
| `web-mobile-s0` | 36 | 2,212,169 | — | `Boot.scene` (`S0`) | **PASS** |
| `audit-build-isolation`（前 4 目标） | — | — | — | 含 `fe003_be009_runtime_provenance_verified` | **OVERALL: PASS** |

证据：[`evidence/03-isolation-audit.json`](evidence/03-isolation-audit.json)、[`evidence/03-isolation-audit.log`](evidence/03-isolation-audit.log)、[`evidence/wechat-build-audit.json`](evidence/wechat-build-audit.json)。

## 2. 后端基线全量回归（`BE-009` 冻结代码下）

| 命令 | 测试数 | 通过 | 失败 | 退出码 | 证据 |
| --- | ---: | ---: | ---: | ---: | --- |
| `npm run verify:be009` | 246 | **246** | 0 | 0 | [`evidence/09-backend-regression.log`](evidence/09-backend-regression.log) |
| `npm run verify`（BE-000） | 82 | **82** | 0 | 0 | [`evidence/09-backend-regression.log`](evidence/09-backend-regression.log) |
| `npm run verify:be001` | 199 | **199** | 0 | 0 | [`evidence/09-backend-regression.log`](evidence/09-backend-regression.log) |
| `npm run verify:be002` | 155 | **155** | 0 | 0 | [`evidence/09-backend-regression.log`](evidence/09-backend-regression.log) |
| `npm run verify:be003` | 40 | **40** | 0 | 0 | [`evidence/09-backend-regression.log`](evidence/09-backend-regression.log) |
| `npm run verify:be004` | 64 | **64** | 0 | 0 | [`evidence/09-backend-regression.log`](evidence/09-backend-regression.log) |
| `npm run verify:be005` | 25 | **25** | 0 | 0 | [`evidence/09-backend-regression.log`](evidence/09-backend-regression.log) |
| `npm run verify:be006` | 45 | **45** | 0 | 0 | [`evidence/09-backend-regression.log`](evidence/09-backend-regression.log) |
| `npm run verify:be007` | 60 | **60** | 0 | 0 | [`evidence/09-backend-regression.log`](evidence/09-backend-regression.log) |
| `npm run verify:be008` | 137 | **137** | 0 | 0 | [`evidence/09-backend-regression.log`](evidence/09-backend-regression.log) |
| `node --test tests/integration/curve-consistency.test.ts` | 6 | **6** | 0 | 0 | [`evidence/09b-curve-consistency.log`](evidence/09b-curve-consistency.log) |
| **后端基线总计** | **1059** | **1059** | **0** | **0** | `246` + `807` + `6` 全部通过 |

## 3. 前端 Node 全量套件与严格类型检查

| 套件 / 命令 | 测试数 | 通过 | 失败 | 备注 | 证据 |
| --- | ---: | ---: | ---: | --- | --- |
| `fe-000` | 36 | **36** | 0 | PASS | [`evidence/node-fe-000.log`](evidence/node-fe-000.log) |
| `fe-001` | 32 | **32** | 0 | PASS | [`evidence/node-fe-001.log`](evidence/node-fe-001.log) |
| `fe-002` | 19 | **19** | 0 | PASS | [`evidence/node-fe-002.log`](evidence/node-fe-002.log) |
| `fe-002-r1` | 11 | **11** | 0 | PASS | [`evidence/node-fe-002-r1.log`](evidence/node-fe-002-r1.log) |
| `fe-002-r2` | 6 | **5** | 1 | 仅 `NEW-06-02` 因宿主机外部归档 `E:\idle-fishing-review-output\FE-002-R1\candidate\apps\game-client\build` 不存在失败（未改断言） | [`evidence/node-fe-002-r2.log`](evidence/node-fe-002-r2.log) |
| `fe-002-r3` | 5 | **5** | 0 | PASS（含构建/声明失败关闭） | [`evidence/node-fe-002-r3.log`](evidence/node-fe-002-r3.log) |
| `fe-002-r4` | 5 | **5** | 0 | PASS | [`evidence/node-fe-002-r4.log`](evidence/node-fe-002-r4.log) |
| `fe-002-r5` | 3 | **3** | 0 | PASS | [`evidence/node-fe-002-r5.log`](evidence/node-fe-002-r5.log) |
| `fe-003` | 6 | **6** | 0 | PASS | [`evidence/node-fe-003.log`](evidence/node-fe-003.log) |
| `fe-003-r1`（R1-01/03/05 新增） | 13 | **13** | 0 | 3 套件（R1-03=3、R1-05=3/8时序、R1-01=7/8场景） | [`evidence/node-fe-003-r1.log`](evidence/node-fe-003-r1.log) |
| `npm --prefix apps/game-client run typecheck` | — | **PASS** | — | `ELECTRON_RUN_AS_NODE` 清除后 exit 0 | [`evidence/typecheck.log`](evidence/typecheck.log) |
| `sync-be009-runtime.mjs --strict-cache` | — | **PASS** | — | `VERIFIED_TRUSTED_BUILD_CACHE` (`160` 文件) | [`evidence/sync-strict-cache.log`](evidence/sync-strict-cache.log) |

## 4. Chrome 真浏览器与微信产物专项回归

| 验证脚本 | 检查数 | 结果 | 证据 |
| --- | ---: | --- | --- |
| `verify-fe003-r1-chrome.mjs`（R1-02/03/04） | 7 | **7/7 PASS** | [`evidence/chrome/fe003-r1-chrome-report.json`](evidence/chrome/fe003-r1-chrome-report.json)、[`evidence/chrome-r1-7.log`](evidence/chrome-r1-7.log) |
| `verify-fe003-chrome-persistence.mjs` | 25 | **25/25 PASS** | [`evidence/fe003-chrome-25/fe003-chrome-persistence-report.json`](evidence/fe003-chrome-25/fe003-chrome-persistence-report.json)、[`evidence/chrome-fe003-25.log`](evidence/chrome-fe003-25.log) |
| `verify-fe002-web.mjs` | 14 | **14/14 PASS** | [`evidence/fe002-web-14/web-e2e-report.json`](evidence/fe002-web-14/web-e2e-report.json)、[`evidence/chrome-fe002-14.log`](evidence/chrome-fe002-14.log) |
| `probe-real-ui-player-ops.mjs`（真鼠标） | — | **PASS** | [`evidence/fe002-real-mouse/real-ui-player-ops.json`](evidence/fe002-real-mouse/real-ui-player-ops.json)、[`evidence/chrome-real-mouse.log`](evidence/chrome-real-mouse.log) |
| `probe-p1-03-corrupt-drift.mjs`（损坏漂移） | — | **PASS** | [`evidence/fe002-corrupt-drift/green-corrupt-drift-ui.json`](evidence/fe002-corrupt-drift/green-corrupt-drift-ui.json)、[`evidence/chrome-corrupt-drift.log`](evidence/chrome-corrupt-drift.log) |
| `verify-wechat-build.mjs` | 10 | **10/10 PASS** | [`evidence/wechat-build-audit.json`](evidence/wechat-build-audit.json)、[`evidence/wechat-build-audit.log`](evidence/wechat-build-audit.log) |
| `verify-fe001-web.mjs` | 11 | **11/11 PASS** | [`evidence/fe001-web-11/fe001-web-e2e-results.json`](evidence/fe001-web-11/fe001-web-e2e-results.json)、[`evidence/chrome-fe001-11.log`](evidence/chrome-fe001-11.log) |
| `verify-web-build.mjs`（S0 回归） | 40 | **40/40 PASS** | [`evidence/s0-web-40/r1-green-web-results.json`](evidence/s0-web-40/r1-green-web-results.json)、[`evidence/chrome-s0-40.log`](evidence/chrome-s0-40.log) |
