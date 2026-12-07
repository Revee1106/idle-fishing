# DEFECT_CLOSURE_VERIFICATION（阶段 C：原始问题逐条闭环复核）

判定口径：每条问题需同时满足 (a) **源码依据**（当前候选实现已消除缺陷机理）、(b) **原始证据**（红测确实复现于旧提交）、(c) **独立复核结果**（本人本轮复跑或自建探针）、(d) 明确结论。

- 原始问题编号：R1-01…R1-06（`FE-003-R1`）与 R2-01…R2-04（`FE-003-R2`）
- 红测基线：`5c82bab6b3bcdc4a255bbf61faee8eab1b39c1ea`（R1）、`6126fa4e5e46d48151bc882d400a826d678f4a7c`（R2）
- 原始证据完整性：R1 `evidence-sha256.json`（131 项）与 R2 `evidence-sha256.json`（116 项）均按 **git 提交对象** 逐字节复核，**131/131、116/116 全部一致**（`evidence/A-evidence-sha256-reverify.log`）

总览：

| 编号 | 严重性 | 结论 | 关键独立证据 |
|---|---|---|---|
| R1-01 运行时来源不可证 | P1 | **CLOSED** | `N10-r2-02-provenance.log` 6/6；`isolation-audit.json` PASS |
| R1-02 `read` 混淆缺失/非法 + 探针副作用失真 | P1 | **CLOSED** | `chrome-r1/fe003-r1-chrome-report.json` `R1_02_*` PASS；OBS-03 |
| R1-03 域/路径别名 + WeChat 吞错 | P2 | **CLOSED**（微信限 Node 模拟） | `N09` 13/13；`chrome-r1` `R1_03` PASS |
| R1-04 真实在途关闭/锁移交 | P1 | **CLOSED** | `chrome-r1` `R1_04_1..3` PASS（真实双标签） |
| R1-05 销毁生命周期证据 | P2 | **CLOSED** | `N09` 13/13；OBS-05 18/18 |
| R1-06 历史对照共用依赖 | P2 | **CLOSED** | `HISTORICAL_CONTROL_REPORT.md`（A/B 独立克隆） |
| R2-01/NEW-01 探针库误删业务库 | P1 | **CLOSED** | `H01` 10/10；OBS-01 11/11；OBS-02 15/15 |
| R2-02/NEW-02 自报摘要可绕过 | P2 | **CLOSED** | `N10` 6/6；OBS-04 |
| R2-03/NEW-03 Case 4 仅手工布尔 | 验收缺口 | **CLOSED** | `N09` Case 4B；OBS-05 S2 |
| R2-04/NEW-04 历史负向候选缺产物 | 验收缺口 | **CLOSED**（含可移植性观察） | OBS-06；Control A `fe-002-r2` 6/6 |

---

## R1-01（FE003-PRECHECK-01）实际同步产物未证明来自冻结 BE-009

- **原始缺陷（红测证据）**：`reports/frontend/FE-003-R1/evidence/01-red-baseline-5c82bab6.json`
  - `staleDistAcceptedWithoutBuild`: 不带 `--build` 时接受伪造的 `STALE_BE008_FAKE`（`syncedFileCount=12`、`combinedManifestSha256=af3e93c3…`），并把 stale 文件拷入 `runtime-dist`（`staleFileCopiedToRuntimeDist=true`）；
  - `prepareDeclSkippedSyncWhenFilesExist`: 当 `.d.mts` 已存在时 `prepare-cc-declarations` 直接跳过同步（`provenanceCreated=false`）。
- **源码依据（当前候选）**：
  - `apps/game-client/scripts/be009-frozen-fingerprint.mjs`：独立冻结指纹（160/80/80 + `3353d7f4…` + `cfa162f6…`）+ git 祖先/零差异/无未提交门禁 + 输入摘要；
  - `sync-be009-runtime.mjs`：`--build` 先清 `packages/*/dist` 再重建；默认/strict 模式先校验可信缓存，不合法即重建或 fail-closed；拷贝逐文件 SHA-256 比对；失败清理；
  - `build-cocos.mjs` 每次构建前强制 `sync --build`；
  - `prepare-cc-declarations.mjs` 每次都调用 sync，**无跳过分支**。
- **独立复核**：`N10`（6/6）覆盖"篡改 dist + 重算缓存""联合伪造 cache+provenance+runtime-dist""篡改声明""输入变更""损坏 cache""干净重建"；`isolation-audit.json` 的 provenance 段独立重算并通过；`C09/C10` exit 0。
- **结论：CLOSED**（附 `RUNTIME_PROVENANCE_REVIEW.md` 的 O-1/O-2/O-3 非阻断观察）。

## R1-02（FE003-PRECHECK-02）`read` 混淆缺失与非法值、探针副作用说明失真

- **原始缺陷（红测证据）**：同上 JSON 的 `r1_02_red`
  - `existingNullAndUndefinedReturnedNull`: 库内既有 `null`/`undefined` 被当成"缺失"返回 `null`；
  - `probeAvailabilityCreatedDatabase`: 真实 Chrome 中 `probeAvailability()` 创建了 `idle_fishing_probe_red_5c82`（`createdDbUnexpectedly=true`）。
- **源码依据**：`WebIndexedDbFilePort.read()` 同事务 `count()+get()`，`count===0` 才 `null`，非字符串抛 `READ_TYPE_ERROR`；`probeAvailability()` 默认 `NO_CREATE` 零建库零写；`onblocked`/abort 后迟到 `onsuccess` 立即 `close()`。
- **独立复核**：
  - 真实 Chrome `R1_02_idb_contracts_and_probe`（缺失/空串/非空/替换/非法类型/事务 abort/打开错误/阻塞 + `noCreateDidNotCreateDb=true` + `rwDidNotCreateFormalDb=true`）PASS；
  - `R1_02_formal_maingame_zero_prod_db` PASS（`hasProdDb=false`）；
  - OBS-03 八类条件 15/15（含真实 blocked open、版本不匹配、`databases()` 不可用）。
- **结论：CLOSED**。

## R1-03（FE003-PRECHECK-03）域映射/路径静默归一 + WeChat 吞宽泛 `not found`

- **原始缺陷（红测证据）**：`r1_03_red`
  - 路径静默归一：`'  save_slot_0.json  '` → `save_slot_0.json`、`a//b` → `a/b`、尾斜杠被剥离；
  - Chrome 域泄漏：`list('foo')` 列出 `bar/save_slot_0.json`，`'  foo  '` 被 trim 成 `foo`；
  - WeChat：`'filesystem service not found'`、`'device does not exist'` 均被返回 `null`（当作缺失）。
- **源码依据**：`sanitizeStorageDomain` / `sanitizeRelativeStoragePath` / `sanitizeRelativeListDir` 全部改为拒绝式（无 trim、无折叠、无剥离）；键前缀含域与 `/`；`WeChatFsFilePort.isTrustedTargetMissingError()` 仅接受 `ENOENT` 或 `…:fail … no such file or directory`。
- **独立复核**：`N09` 中 `r1-03` 3/3 PASS（`L4_NODE_SIMULATED`）；真实 Chrome `R1_03_chrome_domain_isolation_and_locks` PASS（`invalidDomainsOk`、`invalidPathsOk`、`invalidDirsOk`、`maxOverlapSame=1`、多实例仅 1 个成功）。
- **结论：CLOSED**（WeChat 侧仅 Node 模拟 + 源码审查；真机 L5/L6 NOT_RUN）。

## R1-04（P13-4/5 真实在途关闭）原用例未真正覆盖在途关闭

- **原始缺陷**：原用例只注入失败后再另持锁关页，未在真实事务窗口关闭页面。
- **源码依据**：真实 `WebIndexedDbFilePort` + 真实 `navigator.locks`（`createWebSaveDomainLock`）+ 真实 `ThreeSlotSaveRepository`；锁名按域参数化；`lock===null` fail-closed。
- **独立复核**：`chrome-r1` `R1_04_1`（`PAUSE_BEFORE write save_slot_1.json`）、`R1_04_2`（`PAUSE_BEFORE write save_history_meta.json`）、`R1_04_3`（`PAUSE_BEFORE remove save_tx_state.json`）全部 PASS：A 持锁、B pending；A 关闭后 B 接手并 `RECOVERED_VALID`；`gold` 变化恰为 1 次扣款（300→290 / 290→280），`save_tx_state.json` 恢复后消失；`errorCount=0`。
- **结论：CLOSED**（详见 `PERSISTENCE_AND_LOCK_REVIEW.md`）。

## R1-05（销毁生命周期证据）仅覆盖基础 P15 与 `RecoveryOwner`

- **源码依据**：`FormalAppController.destroy()` 清空 `activeOp`/订阅/retry 会话并投影 `destroyed`；所有异步入口在 await 前后校验 `destroyed`/owner token；`FormalGameBootEntry` 把 `recoveryOwner` 绑定到 `destroyedFlag || controller.isDestroyed()`。
- **独立复核**：`N09` 13/13（含 8 个时序 + Case 4B）；OBS-05 18/18（S1–S6，含物理存档与第三实例读盘校验）。
- **结论：CLOSED**。

## R1-06（FE003-OBS-03）历史对照共用 node_modules Junction

- **原始缺陷**：原独立核查目录未脱离 BE-009 workspace Junction，Control A 实际可能用到 BE-009 依赖。
- **源码依据/机制**：`run-r1-06-historical-control.mjs` 在临时目录 `git clone` + `checkout 66b70242` + 独立 `npm ci`，并断言 `node_modules/@idle-fishing/contracts` 的 realpath 落在临时克隆内、`containsBe009=false`。
- **独立复核**：本轮独立执行该脚本：A 侧 8 个 Node 套件 + 2 个 Cocos 构建 + Chrome 14 + 真鼠标 + 7 探针全过，且 146/73/`18e45170…`/`5eca8b90…` 与冻结常量逐字节吻合；B 侧 7 探针全过。
- **结论：CLOSED**。

## R2-01 / NEW-01（P1）探针库可打开/写入/删除业务库

- **原始缺陷（红测证据）**：`reports/frontend/FE-003-R2/evidence/r2-01-red-chrome.json`（`6126fa4` 上 3/10）：仅两项黑名单过滤，可打开/写入/异步删除 `idle_fishing_fs_v1`、`idle_fishing_fe003_dev_v1`；`createdDatabase` 恒 `false`；blocked/error 时仍报 `available:true`。
- **源码依据**：严格探针命名白名单 + 拒绝既有目标 + `oldVersion===0` 判归属 + 真实 `deleteDatabase` 等待完成 + 如实副作用字段（详见 `FILE_PORT_AND_STORAGE_REVIEW.md` §4）。
- **独立复核**：
  - `H01` 10/10（含 S0/dev/prod/own/既有前缀库拒绝、并发隔离、正常探针、blocked/error 不伪报、NO_CREATE 零副作用、业务库 100% 保留）；
  - 自建 OBS-01 11/11（真实阻塞 + 迟到完成不改结果 + 注入对照）；
  - 自建 OBS-02 15/15（双真实标签页同名并发/清理在途）；
  - 自建 OBS-03 15/15（NO_CREATE 八类条件）。
- **结论：CLOSED**。

## R2-02 / NEW-02（P2）缓存与 provenance 可被同步篡改绕过

- **原始缺陷（红测证据）**：`r2-02-red-provenance.log`（`6126fa4` 上 2/6）。
- **源码依据**：`be009-frozen-fingerprint.mjs` 独立指纹 + `sync`/`audit` 双方独立重算（详见 `RUNTIME_PROVENANCE_REVIEW.md` §2）。
- **独立复核**：`N10` 6/6；`isolation-audit.json` provenance 段 PASS；OBS-04 中"错误源码 → fail-closed 且清理"通过。
- **结论：CLOSED**（附 O-1/O-2/O-3 观察）。

## R2-03 / NEW-03（验收缺口）Case 4 仅手工置 `destroyed=true`

- **源码依据**：`r1-05-destroy-lifecycle.test.ts` 保留原 Case 4 并新增 Case 4B，使用真实 `assembleProductionApplication` + `recoveryOwner: {isDestroyed: () => bundle.controller.isDestroyed()}`，在 scan 第 6 次读后、首次 mutation 前调用真实 `ctrl.destroy()`。
- **独立复核**：`N09` 13/13；OBS-05 S2 独立复现同一语义（真实装配、真实 destroy、0 写/删、快照一致、0 通知、同域接管）。
- **结论：CLOSED**。

## R2-04 / NEW-04（验收缺口）历史负向候选缺产物导致 5/6

- **原始缺陷**：宿主缺少 `E:\idle-fishing-review-output\FE-002-R1\candidate\apps\game-client\build`，`NEW-06-02` 报 `Precondition missing`（`r2-04-red-fe002-r2.log`）。
- **当前状态（独立复核）**：归档存在（HEAD `1d7e7e89…`，`web-mobile` 36 / `wechatgame` 41 文件）；`N04`（fe-002-r2）本轮 **6/6 PASS**；自建 OBS-06 10/10 证明确实是"禁止模块/标记/缺正式符号/S0 资产"导致 FAIL（不是缺目录/缺依赖/provenance）。
- **未做**：按审核要求**未**对既有归档执行 `recover-r2-04-candidate.mjs`；因此不声称"恢复流程可重建该归档"。
- **结论：CLOSED**（附可移植性观察：该测试硬编码宿主绝对路径）。

## 附：原始证据完整性

| 证据集 | 清单 | 复核方式 | 结果 |
|---|---|---|---|
| `FE-003-R2/evidence` | 116 项 + `evidence-sha256.json` | `git show HEAD:<path>` 逐文件 SHA-256 + 字节数 | **116/116 一致**，总字节 2,427,372 一致 |
| `FE-003-R1/evidence` | 131 项 | 同上（含 `embedded` 前缀 `rel` 字段） | **131/131 一致** |
| `FE-002-FINAL/SHA256SUMS.txt` | 111 项 | 同上 | **111/111 一致** |
| 历史报告是否被改写 | `git diff --diff-filter=MDR 66b70242..HEAD -- reports` | 空 | 未被改写 |

（工作树层面因 `core.autocrlf=true` 存在 CRLF 差异，故一律以提交对象为准；这一点本身就是"不覆盖历史证据"的证明。）
