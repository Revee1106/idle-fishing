# FE-003-R2 历史负向门禁恢复与独立对照报告 (`HISTORICAL_NEGATIVE_CONTROL_REPORT.md`)

- **对应要求**：R2-04 / NEW-04（并含 R1-06 独立对照复用全回归）
- **恢复脚本**：[recover-r2-04-candidate.mjs](file:///E:/idle-fishing-frontend/tests/frontend/fe-003-r2/recover-r2-04-candidate.mjs)
- **对照脚本**：[run-r1-06-historical-control.mjs](file:///E:/idle-fishing-frontend/tests/frontend/fe-003-r1/run-r1-06-historical-control.mjs)

## 1. 原始问题与恢复前红测

R1 及本轮初期运行 `tests/frontend/fe-002-r2/run-fe002-r2-tests.mjs` 时，`NEW-06-02` 因宿主机缺失 `E:\idle-fishing-review-output\FE-002-R1\candidate\apps\game-client\build` 导致 `fe-002-r2` 报 `5/6 PASS`、`1/6 FAIL`（前置目录缺失，详见 [r2-04-red-fe002-r2.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/r2-04-red-fe002-r2.log)）。

## 2. 真实历史候选 `1d7e7e8` 恢复过程

1. **前置检查**：确认恢复前 `Test-Path E:\idle-fishing-review-output` 为 `False`，未覆盖任何已有历史归档。
2. **独立克隆与 SHA 验证**：将仓库克隆至 `E:\idle-fishing-review-output\FE-002-R1\candidate` 并检出精确提交 `1d7e7e89145a3798fce03beed9ffad5b39eb9b6c`（`git rev-parse HEAD` 验证完全匹配）。
3. **独立依赖与零外链验证**：在该克隆目录内执行 `npm ci --ignore-scripts --silent`（退出码 `0`），核实 `node_modules/@idle-fishing/*` 全部解析到克隆内部，**0** 个外部 Junction 指向当前 FE-003 工作区。
4. **BE-008 运行时与双端构建**：
   - `node apps/game-client/scripts/sync-be008-runtime.mjs --build` -> 退出码 `0`；BE-008 冻结基线 `90fb179b029bbe3a894118bfe2fd93d53eacec3d`，同步 `146` 文件 / `73` `.mjs`，`combinedManifestSha256 = 18e45170a07527915ed6707895a9c152a44c9e6f8b495bdcfee86e2853e60a0f`。
   - `node apps/game-client/scripts/build-cocos.mjs web-mobile` -> 退出码 `0`（`36` 文件，bundle digest `94113981725315d10bb07e9021151dc2b1e26f450bf0c113b23567690c00b46f`）。
   - `node apps/game-client/scripts/build-cocos.mjs wechatgame` -> 退出码 `0`（`41` 文件，bundle digest `847ae47d965194640010a2e7e13a09e64ca03feb04fbbde1fe73e6be2f836ab4`）。
5. **负向隔离审计真实失败原因核实**（证据：[r2-04-historical-candidate-recovery.json](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/r2-04-historical-candidate-recovery.json) & [r2-04-negative-audit-detail.json](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/r2-04-negative-audit-detail.json)）：
   - 对恢复后的 `buildRoot` 运行 `audit-build-isolation.mjs --targets=web-mobile,wechatgame`，退出码 `1`，`overallStatus = FAIL`。
   - **确认失败由历史候选实际开发/模拟内容泄漏触发**（而非缺文件/缺目录）：
     - `web-mobile` 与 `wechatgame` 均存在 18 个禁止注册模块（`DevConfigFixture.ts`, `DevRuntimePorts.ts`, `Fe002DevBootEntry.ts`, `MockApplicationApi.ts`, `BootEntry.ts`, `FaultInjectingFilePort.ts`, `ExperimentalAdProvider.ts`, `PlatformVerificationSuite.ts` 等）；
     - 均命中禁止标记（`DevMemorySaveRepository`, `DevFakeAdCoordinator`, `__FE002_DEV_HARNESS__`, `__SPIKE_HARNESS__`, `pack.fe002.dev.isolated`, `region.secret`, `species.hidden` 等）及缺失正式持久层符号（`createPersistentGameApplication`, `ThreeSlotSaveRepository`, `WebIndexedDbFilePort` 等）；
     - `web-mobile` 同时检出 7 个 `assets/spike-pack/` 残留资源。

## 3. `fe-002-r2` 与 Control A / B 重新执行结果

恢复后**保留原测试全部断言不改写**，重新运行全套验证（证据：[node-fe-002-r2.log](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/node-fe-002-r2.log) 与 [r1-06-historical-control-report.json](file:///E:/idle-fishing-frontend/reports/frontend/FE-003-R2/evidence/r1-06-historical-control-report.json)）：

| 对照线 | 源码基线 | 运行时基线 | 独立依赖与产物 | `fe-002-r2`（含 `NEW-06-02`） | 全套历史套件 | 7 项原审核探针 | Chrome / 实鼠标 |
|---|---|---|---|---|---|---|---|
| **Control A** | `66b702425a41a7cd64be2f7a09eac131fb845e39` (FE-002) | **BE-008** (`90fb179b`, 146 文件 / 73 `.mjs`) | 独立临时 clone + `npm ci` (`containsBe009=false`) | **`6/6` PASS**（`NEW-06-02` PASS） | `fe-000`..`fe-002-r5` **8/8 套件全 PASS** | **7/7 PASS** | `FE-002` Web `14/14` + 真鼠标 Ops **PASS** |
| **Control B** | `dev/fe-003` (`bca30262` 工作区整改版) | **BE-009** (`03c64fc6`, 160 文件 / 80 `.mjs`) | 独立验证 + `audit-build-isolation` | **`6/6` PASS**（`NEW-06-02` PASS） | `fe-000`..`fe-003-r1` + `r2-02` **11/11 套件全 PASS** | **7/7 PASS** | 含 R2-01 (`10/10`)、R1 (`7/7`)、FE-003 (`25/25`)、真鼠标、漂移等 **PASS** |

- 原 `FE-002`..`FE-003-R1` 历史报告目录中已存在的旧记录（包括 R1 中 `PARTIAL_PRECONDITION_MISSING` 记录）保持 0 改动。
