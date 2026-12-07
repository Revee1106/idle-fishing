# HISTORICAL_CONTROL_REPORT（阶段 F：历史对照 A / B + 原 7 项探针 + 负向候选）

- 候选：`20f2e3746c14973dadb683ce8ee088670b2f3055`
- 方法：运行候选自带的 `tests/frontend/fe-003-r1/run-r1-06-historical-control.mjs`（本人独立执行、独立输出目录），并**独立复核**其产物数值与探针 JSON；负向候选由本人自建探针 `probes/obs06-historical-negative-candidate.mjs` 只读验证。
- 结论：**PASS**（A/B 双对照与 7 探针全部通过；负向候选门禁真实由禁止内容触发）

## 1. Control A：FE-002 冻结代码 `66b70242` + BE-008 `90fb179b`

隔离方式（脚本 + 本人核对）：`git clone <review-clone>` → `checkout 66b70242` → 独立 `npm ci --ignore-scripts`（**不含**父仓库 workspace Junction）→ 断言 `node_modules/@idle-fishing/contracts` 的 `realpath` 落在临时克隆内部 → 断言 `HEAD === 66b70242` → 断言 BE-008 是祖先且 **BE-009 不是**祖先（`containsBe009=false`）。

| 项目 | 实测 | 预期 | 判定 |
|---|---|---|---|
| 代码 SHA | `66b702425a41a7cd64be2f7a09eac131fb845e39` | 同 | PASS |
| BE-008 基线 | `90fb179b029bbe3a894118bfe2fd93d53eacec3d` | 同 | PASS |
| 运行时文件数 | 146 | 146 | PASS |
| `.mjs` 模块数 | 73 | 73 | PASS |
| `combinedManifestSha256` | `18e45170a07527915ed6707895a9c152a44c9e6f8b495bdcfee86e2853e60a0f` | 同 | PASS |
| `contractsDistIndexDtsSha256` | `5eca8b90997a20138ff7691839082e22d5af0f8620ec79817ddf1f2117a59ba5` | 同 | PASS |
| Node 套件 | fe-000/fe-001/fe-002/fe-002-r1/fe-002-r2/fe-002-r3/fe-002-r4/fe-002-r5 全部 PASS | 8/8 | PASS |
| Chrome `web-mobile` + `web-mobile-fe002-dev` 构建 | 均 exit 0 | 2/2 | PASS |
| `verify-fe002-web.mjs` | PASS（14/14） | PASS | PASS |
| `probe-real-ui-player-ops.mjs` | PASS | PASS | PASS |

证据：`evidence/stage-f/control-A-be008/`（`01-sync-be008.log`、`02-build-web-mobile.log`、`03-build-fe002-dev.log`、`04-verify-fe002-web.log`、`05-probe-real-ui-player-ops.log`、`node-fe-*.log`、`fe002-runtime-provenance.json`、`probes/*`）、`evidence/stage-f/r1-06-historical-control-report.json`。

> 与 R1 的差异：R1 记录中 Control A 的 `fe-002-r2` 为 5/6（宿主缺少 `E:\idle-fishing-review-output\FE-002-R1\candidate\apps\game-client\build`）。本轮该归档存在（36 个 `web-mobile` 文件 / 41 个 `wechatgame` 文件），因此 Control A 的 `fe-002-r2` 为 **6/6 PASS**。这是环境恢复后的结果，而不是候选代码变化。

## 2. Control B：FE-003 `20f2e374` + BE-009 `03c64fc6`

| 项目 | 实测 | 预期 | 判定 |
|---|---|---|---|
| 代码 SHA | `20f2e3746c14973dadb683ce8ee088670b2f3055` | 同 | PASS |
| BE-009 基线 | `03c64fc6e1057c9cee8c813450d1b43b447384f4` | 同 | PASS |
| 运行时文件数 / `.mjs` | 160 / 80 | 160 / 80 | PASS |
| `combinedManifestSha256` | `3353d7f4859fb780b06ecfa5082b434722ce42558b71e53ea7e2f4675173e0c9` | 同 | PASS |
| `contractsDistIndexDtsSha256` | `cfa162f62ee73fe429cb97a256ccf1b9c38a73dc08140822ef54c39abc928781` | 同 | PASS |
| `resolvedContractsPath` | 落在 review clone 的 `packages/contracts` | 同 | PASS |
| 原 7 探针 | 7/7 PASS | 7/7 | PASS |

证据：`evidence/stage-f/control-B-be009/probes/*`。

## 3. 原 `FE-002-FINAL` 7 项审查探针（A 与 B 分别统计，未混合）

探针脚本从 `reports/frontend/FE-002-FINAL/evidence/` **原样复制**到输出目录后执行（未修改断言），环境变量 `REVIEW_REPO`/`AUDIT_DIR` 分别指向各自仓库与输出目录。

| 探针（原编号） | 行数/场景 | Control A（BE-008） | Control B（BE-009） |
|---|---|---|---|
| `retry-equivalent-handle-review.mjs`（**探针 32**，等价重试句柄） | 5 | PASS（exit 0） | PASS（exit 0） |
| `retry-rounds-review.mjs`（**探针 33**，多轮重试 20/100 轮） | 7（20 轮 ×3 变体、100 轮 ×3 变体、25 个不同信封） | PASS | PASS |
| `replay-probe-review.mjs`（P1-02 重放） | **9 项重放场景** | PASS（9/9 `completed=true`） | PASS（9/9） |
| `r5-extra-review.mjs`（别名/GC） | 9（含 20/100 轮 GC） | PASS | PASS |
| `retry-extra-review.mjs`（**1200 / 3000 边界**） | 2 | PASS（1200：passed 30 / failed 1170 / `max=1`；3000：passed 30 / failed 2970 / `max=1`） | 同 |
| `retry-boundaries-review.mjs`（边界语义） | 6 | PASS（`maxRetained=1`、`INVALID_ARGUMENT` 拒绝裸/克隆句柄、`STALE_COMMAND` 世代失效等） | 同 |
| `retry-replace-gate-review.mjs`（替换门禁） | 1 组多字段对象 | PASS | PASS |

补充（`probe-p1-02-review.json` 的 `retry-record-growth` 行，A/B 一致）：1200 条命令后 `recordsRetained=1`、`heapDeltaBytes≈2.50MB`、`lastRetryOk=INSUFFICIENT_GOLD` ⇒ 保留记录为 O(1)，无随命令数增长。

## 4. 负向候选 `1d7e7e89`（只读验证，未重建）

- 归档位置：`E:\idle-fishing-review-output\FE-002-R1\candidate`（该目录**未被本审核写入**；`git -C <archive> rev-parse HEAD` = `1d7e7e89145a3798fce03beed9ffad5b39eb9b6c`，其后工作树有若干未跟踪的 docs 文件，与本次审核无关）。
- 依赖关系：`1d7e7e89` 是候选 HEAD 的**祖先**（2026-12-04，`docs(fe-002): add PROGRESS.md ... READY_FOR_REVIEW`），与 HEAD 不同。
- 该归档的正式构建产物存在：`web-mobile` 36 文件、`wechatgame` 41 文件（与开发者自述一致）。
- 用**当前** `audit-build-isolation.mjs` 以 `--build-root=<archive>/apps/game-client/build --targets=web-mobile,wechatgame` 只读审计：**exit 1 / overallStatus=FAIL**。
- 失败原因（逐项核对，确认是**真实禁止内容泄漏**，不是缺目录/缺依赖/provenance 问题）：

| 检查 | web-mobile | wechatgame |
|---|---|---|
| `build_dir_exists` | PASS（目录存在） | PASS |
| `formal_zero_dev_modules_registered` | **FAIL**：`DevConfigFixture.ts`、`DevRuntimePorts.ts`、`Fe002DevBootEntry.ts`… 被 `chunks:///_virtual/*` 注册 | **FAIL**（同） |
| `formal_zero_dev_markers_in_artifacts` | **FAIL**：`DevConfigFixture`、`DevRuntimePorts`、`DevMemorySaveRepository`… 出现在 `assets/main/index.js` | **FAIL**（同） |
| `formal_required_production_symbols_present` | **FAIL**：缺 `createPersistentGameApplication`、`ThreeSlotSaveRepository`、`createWebSaveDomainLock`、`WebIndexedDbFilePort`、`WeChatFsFilePort`、`RuntimeIdentityProvider` | **FAIL**（同） |
| `formal_web_zero_spike_assets` | **FAIL**：`assets/spike-pack/...` 出现在正式 web 包 | （不适用） |
| `fe003_be009_runtime_provenance_verified` | 未执行（`--build-root` 非默认，按设计跳过） | 未执行 |

- 结论：负向门禁**仍然失败**，且失败由"正式包内含 dev 模块/标记/缺正式符号/S0 资产"触发；`failure_is_not_missing_directory`、`failure_is_not_provenance_or_cache_based` 两项断言均通过。
- **未执行** `tests/frontend/fe-003-r2/recover-r2-04-candidate.mjs`（按审核要求：不对既有归档运行恢复脚本；需要验证恢复流程时应使用独立目录与独立依赖）。因此本报告**不声称**验证了"恢复脚本能重新生成该归档"，只验证"该归档存在且其负向门禁失败原因真实"。

证据：`evidence/obs06/obs06-historical-negative-candidate.json`、`evidence/obs06/obs06-run.log`。

## 5. 与开发者自述的一致性核对

| 自述 | 独立复核 |
|---|---|
| Control A 146 文件 / 73 `.mjs` / `18e45170…` / `5eca8b90…` | 一致 |
| Control B 160 / 80 / `3353d7f4…` / `cfa162f6…` | 一致 |
| A 的 8 个 Node 套件 + Chrome 14 + 真鼠标 + 7 探针全过 | 一致（本轮 A 的 `fe-002-r2` 亦 6/6） |
| B 的 7 探针全过 | 一致 |
| 负向候选 36/41 产物、FAIL 由模块与标记触发 | 一致（并补充了"缺正式符号"与"web 包含 spike-pack"两项失败原因） |

## 6. 观察项（非阻断）

- **O-1（Control A 依赖宿主归档）**：`fe-002-r2` 的 `NEW-06-02` 硬编码绝对路径 `E:\idle-fishing-review-output\FE-002-R1\candidate\...`。宿主无该归档时该套件必然 5/6（R1 记录即如此）。这是**测试可移植性**问题，不影响候选代码正确性，但会让"全量回归 142/142"依赖宿主状态。
- **O-2（`--build-root` 时跳过 provenance）**：负向候选审计不校验 provenance（按设计），因此其 FAIL 完全来自内容检查；这对"负向对照"是合适的，但不能用于证明历史产物来源可信。

## 7. 结论

Control A / Control B 在完全隔离的环境下分别复现，数值与冻结常量逐字节吻合；7 项原始探针（含探针 32/33、9 项重放、20/100 轮、1200/3000 边界）在 A、B 两侧全部通过且分别统计；历史负向候选的门禁失败由真实禁止内容触发。**判定：PASS**，附 2 项非阻断观察。
