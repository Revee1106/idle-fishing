# TEST_VERIFICATION（阶段 E 全量回归 — 独立复跑记录）

- 候选：`20f2e3746c14973dadb683ce8ee088670b2f3055`（独立克隆 `E:\idle-fishing-review-fe003-final-20261207-2215`，detached HEAD，`npm ci` 独立安装）
- 环境：Windows / Node `v24.20.0` / npm `11.4.2` / TypeScript `5.9.3` / Cocos Creator `3.8.8` / Chrome `158.0.8127.108`（Headless + CDP，每次运行使用独立临时 profile）
- 说明：所有命令由本人自建 runner（`probes/run-stage-e.ps1`）执行，逐步骤记录 `exitCode` 与耗时到 `evidence/stage-e/results.jsonl`；受测脚本默认写入仓库 `reports/` 的输出经 `probes/redirect-report-writes.cjs` 重定向到 `evidence/redirected-reports/`，**候选仓库工作树全程保持干净**（见 `evidence/F-final-cleanliness.log`）。

## 1. 后端（预期 1059）

| 步骤 | 命令 | tests | pass | fail | exit | 证据 |
|---|---|---|---|---|---|---|
| B01 | `npm run verify` | 82 | 82 | 0 | 0 | `evidence/stage-e/B01-npm-verify.log` |
| B02 | `npm run verify:be001` | 199 | 199 | 0 | 0 | `B02-verify-be001.log` |
| B03 | `npm run verify:be002` | 155 | 155 | 0 | 0 | `B03-verify-be002.log` |
| B04 | `npm run verify:be003` | 40 | 40 | 0 | 0 | `B04-verify-be003.log` |
| B05 | `npm run verify:be004` | 64 | 64 | 0 | 0 | `B05-verify-be004.log` |
| B06 | `npm run verify:be005` | 25 | 25 | 0 | 0 | `B06-verify-be005.log` |
| B07 | `npm run verify:be006` | 45 | 45 | 0 | 0 | `B07-verify-be006.log` |
| B08 | `npm run verify:be007` | 60 | 60 | 0 | 0 | `B08-verify-be007.log` |
| B09 | `npm run verify:be008` | 137 | 137 | 0 | 0 | `B09-verify-be008.log` |
| B10 | `npm run verify:be009` | 246 | 246 | 0 | 0 | `B10-verify-be009.log` |
| B11 | `node --test tests/integration/curve-consistency.test.ts` | 6 | 6 | 0 | 0 | `B11-curve-consistency.log` |
| **合计** | | **1059** | **1059** | **0** | 全 0 | |

与预期逐套件数字完全一致（82/199/155/40/64/25/45/60/137/246/6）。

## 2. 前端 Node（预期 142）

| 步骤 | 命令 | tests | pass | fail | exit | 证据 |
|---|---|---|---|---|---|---|
| N00 | `node tests/frontend/fe-000/run-node-tests.mjs` | 36 | 36 | 0 | 0 | `evidence/stage-e/N00-fe000.log` |
| N01 | `node tests/frontend/fe-001/run-fe001-tests.mjs` | 32 | 32 | 0 | 0 | `N01-fe001.log` |
| N02 | `node tests/frontend/fe-002/run-fe002-tests.mjs` | 19 | 19 | 0 | 0 | `N02-fe002.log` |
| N03 | `node tests/frontend/fe-002-r1/run-fe002-r1-tests.mjs` | 11 | 11 | 0 | 0 | `N03-fe002-r1.log` |
| N04 | `node tests/frontend/fe-002-r2/run-fe002-r2-tests.mjs` | 6 | 6 | 0 | 0 | `N04-fe002-r2.log` |
| N05 | `node tests/frontend/fe-002-r3/run-fe002-r3-tests.mjs` | 5 | 5 | 0 | 0 | `N05-fe002-r3.log` |
| N06 | `node tests/frontend/fe-002-r4/run-fe002-r4-tests.mjs` | 5 | 5 | 0 | 0 | `N06-fe002-r4.log` |
| N07 | `node tests/frontend/fe-002-r5/run-fe002-r5-tests.mjs` | 3 | 3 | 0 | 0 | `N07-fe002-r5.log` |
| N08 | `node tests/frontend/fe-003/run-fe003-tests.mjs` | 6 | 6 | 0 | 0 | `N08-fe003.log` |
| N09 | `node tests/frontend/fe-003-r1/run-fe003-r1-tests.mjs` | 13 | 13 | 0 | 0 | `N09-fe003-r1.log` |
| N10 | `node --test tests/frontend/fe-003-r2/r2-02-provenance.test.mjs` | 6 | 6 | 0 | 0 | `N10-r2-02-provenance.log` |
| **合计** | | **142** | **142** | **0** | 全 0 | |

**执行顺序依赖（重要，非缺陷）**：首轮按"后端 → 前端 Node"顺序执行时，`N01`（fe-001）因 `apps/game-client/assets/scripts/runtime-dist/` 当时是 `verify:be008` 留下的 BE-008 运行时（`sync-be008-runtime.mjs` 会 `rmSync` 并重写该目录）而报 TS2307；`N04/N05/N06`（fe-002-r2/r3/r4）因 `apps/game-client/build/web-mobile` 尚未构建而报 `Precondition missing`。在完成 6 个 Cocos 构建后按 N00→N10 重跑，全部通过（142/142）。该顺序依赖是**既有测试运行器的设计**（fe-001 运行器不自带 sync；fe-002-r2/r3/r4 显式依赖 `build/web-mobile` 产物），非 FE-003 引入，已在 `DEFERRED_ITEMS.md` 记录为环境要求。

## 3. Cocos 构建（6 目标）

| 步骤 | 目标 | 耗时 | exit | 证据 |
|---|---|---|---|---|
| C00 | `web-mobile` | 138.1s | 0 | `C00-build-web-mobile.log` |
| C01 | `wechatgame` | 133.7s | 0 | `C01-build-wechatgame.log` |
| C02 | `web-mobile-fe003-dev` | 81.7s | 0 | `C02-build-fe003-dev.log` |
| C03 | `web-mobile-fe002-dev` | 86.6s | 0 | `C03-build-fe002-dev.log` |
| C04 | `web-mobile-fe001-dev` | 88.3s | 0 | `C04-build-fe001-dev.log` |
| C05 | `web-mobile-s0` | 59.7s | 0 | `C05-build-s0.log` |

## 4. 审计 / 类型 / 缓存门禁

| 步骤 | 命令 | exit | 结果 | 证据 |
|---|---|---|---|---|
| C06 | `npm run typecheck:cocos` | 0 | 严格类型检查通过 | `C06-typecheck-cocos.log` |
| C07 | `audit-build-isolation.mjs --targets=web-mobile,web-mobile-fe002-dev,wechatgame,web-mobile-fe003-dev` | 0 | `OVERALL: PASS`；4 目标 checks 9/9、3/3、10/10、5/5 | `isolation-audit.json` |
| C08 | `verify-wechat-build.mjs apps/game-client/build/wechatgame <out>` | 0 | 10/10 PASS（`appid=touristappid`、`compileType=game`） | `wechat-build-audit.json` |
| C09 | `sync-be009-runtime.mjs --build` | 0 | `CLEAN_SOURCE_BUILD`，160 文件 / 80 `.mjs` | `C09-sync-build.log` |
| C10 | `sync-be009-runtime.mjs --strict-cache` | 0 | 可信缓存校验通过 | `C10-sync-strict-cache.log` |

隔离审计文件数/字节与开发者自述一致：`web-mobile` 25 / 2,646,626、`web-mobile-fe002-dev` 25 / 2,655,775、`wechatgame` 37 / 2,558,567、`web-mobile-fe003-dev` 25 / 2,667,614。

## 5. Chrome / 真实浏览器门禁

| 步骤 | 门禁 | 结果 | 证据 |
|---|---|---|---|
| H00 | FE-003 持久化 25 项 | **25/25 PASS**，`zero_console_or_page_errors` PASS | `H00-fe003-persistence-25.log`、`evidence/redirected-reports/FE-003/evidence/chrome/*` |
| H01 | R2-01 探针库隔离 10 项 | **10/10 PASS** | `H01-r2-01-10.log`、`evidence/stage-e/r2-01-review-green.json` |
| H02 | R1 Chrome 7 项（含 R1_04_1..3 真在途关闭 / 双标签锁移交） | **7/7 PASS**，`errorCount=0` | `H02-r1-7.log`、`evidence/stage-e/r1-chrome/fe003-r1-chrome-report.json` + 3 张截图 |
| H03 | FE-002 Web E2E 14 项 | **14/14 PASS**（14 张截图） | `H03-fe002-14.log`、`evidence/redirected-reports/FE-002/evidence/*` |
| H04 | 真实鼠标操作探针 | PASS，`goldBeforeBuy=350 → goldAfterBuy=340` | `H04-real-mouse.log`、`evidence/redirected-reports/FE-002-R1/evidence/green/ui-player-ops/*` |
| H05 | 损坏标记并发漂移（green） | PASS，`recovered=RUNNING` | `H05-corrupt-drift.log`、`evidence/stage-e/corrupt-drift/green-corrupt-drift-ui.json` |
| H06 | FE-001 Web 11 项 | **11/11 PASS** | `H06-fe001-11.log`、`evidence/stage-e/fe001-web/*` |
| H07 | S0 Web 40 项 | **40/40 PASS** | `H07-s0-40.log`、`evidence/stage-e/s0-web/*` |

Chrome 相关脚本均使用 `fs.mkdtempSync(os.tmpdir(), ...)` 独立 profile；本轮通过 `TMP/TEMP` 指向 `evidence/chrome-temp`，未使用真实浏览器 profile。

## 6. 证据重定向与零污染

- 运行前 `git status --porcelain=v1` 为空；运行后仍为空（`evidence/F-final-cleanliness.log`）。
- 被重定向的文件共 26 个（含 FE-003 六张截图、FE-002 十四张截图、FE-002-R1 鼠标截图与 JSON、拦截日志），全部落在 `evidence/redirected-reports/`。
- 一次例外已被发现并复原：本人在 `evidence/stage-f/probe-smoke` 冒烟运行时，把 `retry-equivalent-handle-review.mjs` **原地**执行，导致 `reports/frontend/FE-002-FINAL/evidence/retry-equivalent-handle-review.json` 被覆盖；随即 `git checkout --` 复原，`git status` 归零，且历史证据的 SHA-256 已按**提交对象**重新校验（不受工作树覆盖影响）。正式 Control A/B 运行改为"复制探针到输出目录后再执行"（`run-r1-06-historical-control.mjs` 的既有方式），未再发生覆盖。

## 7. 未运行 / 未覆盖门禁

- 微信真机与微信开发者工具 L5/L6：**NOT_RUN**（无真机/账号，且属既定平台边界）。
- 真实广告 SDK、ISS-005 正式配置包、IF-012：**OPEN / NOT_RUN**（外部依赖未交付）。
- 微信可靠跨实例存储锁：**BLOCKED**（DEC-03 明确禁止用内存锁替代）。
- 见 `DEFERRED_ITEMS.md`。

## 8. 结论

阶段 E 全部门禁复跑：后端 1059/1059、前端 Node 142/142、6 目标构建 6/6、隔离审计 4/4、微信静态审计 10/10、Chrome 侧 25/10/7/14/鼠标/漂移/11/40 全过、类型与严格缓存门禁 exit 0。**无失败门禁**（首轮 4 次失败均定位为执行顺序前置条件，重跑后通过，已记录）。
