# BE-010-R4 — FINAL 独立复审报告（Gemini Neon High 独立质量审核）

- **最终裁决**：**`BE-010_R4_INDEPENDENT_REVIEW_REWORK_REQUIRED`**
- **审核结论**：**不通过，退回整改**
  - 原 R3 三项独立审核缺陷（`BE10-FINAL-QA-01`、`BE10-FINAL-QA-02`、`BE10-FINAL-QA-03`）经独立复跑与补充断言核验均已**关闭（CLOSED）**；
  - `P3` 热切配置观察项经核对冻结设计与全部正式版本迁移用例，确认为非阻断防御守卫（`BE10-OBS-A`）；
  - R4 机械回归全量门禁（140/140 BE-010、246/246 BE-009、807/807 历史回归、6/6 曲线、29/29 R5 矩阵、9/9 D02、2/2 SAVE-T06、Node/Cocos ESM、typecheck）均在独立克隆中实测通过；
  - **但 R4 在解耦 `resetWorldAnchor()` 与 `AdTimeEvidence` 后引入两项新的 P1 阻塞缺陷（`BE10-R4-QA-01`、`BE10-R4-QA-02`）**：在开局首次落盘、`recoverSave`/`onShow` 恢复尾段落盘、最终报告写盘期间再次 `HIDE` 后再 `SHOW`，以及自定义存档端口 `HIDE` 失败后 `SHOW` 路径下，业务世界推进锚点（`anchorLogicalMs`/`anchorMonoMs`）与广告前景时间锚点（`AdTimeEvidence.active`）发生永久时间差失步，直接导致**新发起广告的有效期被压缩甚至在 100ms 内即被误判 `FAILED / AD_EXPIRED`**。
- **固定复审候选**：`1f45ee0294db8131a9160644ef4409f6498b8119`（分支 `dev/be-010`；测试源码提交 `5d380120cdb4b39801c2265f0858feb801f1a508`）
- **独立复审环境**：`E:\idle-fishing-review-be010-gemini-r4`（detached HEAD `1f45ee0294db8131a9160644ef4409f6498b8119`，`git status --short` 为空；R1 对照克隆 `E:\idle-fishing-review-be010-gemini-r1`，`9497629f815998e553db7dd732c15d9e49029db0`）
- **历史审核材料保护**：原 R3 审核克隆 `E:\idle-fishing-review-be010-gemini` 与输出目录 `E:\idle-fishing-review-output\BE-010-FINAL-REVIEW-GEMINI` 均完整保留、未覆盖。
- **审核输出目录**：`E:\idle-fishing-review-output\BE-010-R4-FINAL-REVIEW-GEMINI`

---

## 1. 候选及证据身份验证

| 核验项 | 实测结果 | 依据 |
|---|---|---|
| 远端 `origin/dev/be-010` 与 `HEAD` | 一致：`1f45ee0294db8131a9160644ef4409f6498b8119` | [environment.log](evidence/environment.log) |
| 提交链祖先关系（5 步） | `e283ad8 -> dae9f8b -> 314ea1f -> 868321a -> 5d380120 -> 1f45ee02` 全部 `is-ancestor` 退出码 `0` | 独立 Git 核验 |
| 任务书提交 `dae9f8b` 范围 | 仅新增 `reports/backend/BE-010-R4/TASK.md` | `git diff --name-status e283ad8 dae9f8b` |
| R3 → `5d380120` 生产源码修改 | 仅限 `packages/game-application/src/ad-time.ts`、`packages/game-application/src/application.ts` | `git diff --name-status e283ad8 5d380120 -- packages/` |
| `5d380120` → `1f45ee02` 范围 | 仅增加 `reports/backend/BE-010-R4/` 报告及证据文件 | `git diff --name-status 5d380120 1f45ee02` |
| 公共契约一致性 | `docs/interfaces/contracts.ts` 与 `packages/contracts/src/index.ts` SHA-256 均为 `D2A4BC0B2B6DF50DA921C9519D73B97B618B8E3A0A7E6DD7250138A5B006461D` | SHA-256 核对 |
| `reports/backend/BE-010-R4/evidence/SHA256SUMS.txt` | **88/88 逐文件校验全部匹配（FAIL=0）** | 独立校验 |
| 原 Gemini 探针归档一致性 | `evidence/original-probes/` 4 个脚本与 `E:\idle-fishing-review-output\BE-010-FINAL-REVIEW-GEMINI\probes\` SHA-256 逐字节一致 | SHA-256 核对 |
| 路径适配与红绿统计 | 仅替换静态导入路径前缀（逆向替换全文相等）；红测对照 `r4-time-evidence` 19/35（exit 1），绿测 35/35（exit 0）一致 | [run-gates.ps1](file:///E:/idle-fishing-review-be010-gemini-r4/reports/backend/BE-010-R4/evidence/run-gates.ps1) |

---

## 2. 原 R3 三项缺陷复审结论

详见 [ISSUE_CLOSURE_MATRIX.md](ISSUE_CLOSURE_MATRIX.md)：

1. **`BE10-FINAL-QA-01`（P1）→ CLOSED**：原 `probe-synthetic-recovery-window.test.mjs` **5/5 PASS（exit 0）**（[probe-synthetic-recovery-window.test.log](evidence/probe-synthetic-recovery-window.test.log)）。`P1A`（`openOffline` 写盘窗口 `expiresAt-1/0/+1`）、`P1B`（`advanceOffline` 后最终报告落盘窗口 `expiresAt+1`）、`P1C`（真实 `HIDE` 后 `onShow` 冻结再 `recoverSave` 的 `expiresAt+1`）均精确定位至 `T+59999`、`T+60000` 与 `AD_EXPIRED`。`adoptLoaded` 不再以历史游标重建广告时间锚点，合成离线不再污染 `AdTimeEvidence`。
2. **`BE10-FINAL-QA-02`（P2）→ CLOSED**：原 `probe-anchor-gaps.test.mjs` 中 `P2` **PASS**（[probe-anchor-gaps.test.log](evidence/probe-anchor-gaps.test.log)）。`HIDE` 遇 `CLOCK_ERROR` 失败保持 `RUNNING` 无 `offline` 后，`SHOW` 经由 `AdTimeEvidence.resume` 从 `suspended` 重新验证并开放前台锚点，合法前台回调正常 `REWARDED`；`r4-time-evidence.test.ts` 同步确认持续异常时钟拒绝建锚且重复 `SHOW` 保留既有有效锚点。
3. **`BE10-FINAL-QA-03`（P2）→ CLOSED**：原 `probe-direct-hide-asymmetry.test.mjs`（[probe-direct-hide-asymmetry.test.log](evidence/probe-direct-hide-asymmetry.test.log)）中 `lifecycle` 与 `direct` 两入口在后台休眠 120s（`mono +200`、仅单调时钟）均输出 `FAILED / AD_TIME_UNVERIFIED`；独立探针 `IND-QA03` 补充显式强断言覆盖 7 组等价边界（[probe-r4-independent.test.log](evidence/probe-r4-independent.test.log)），两入口物理终态与 `completedAt`/`failureCode` 完全一致。

---

## 3. 新发现阻塞缺陷摘要（Blocking）

详见 [ISSUE_LIST.md](ISSUE_LIST.md) 与 [INDEPENDENT_PROBE_REPORT.md](INDEPENDENT_PROBE_REPORT.md)：

1. **`BE10-R4-QA-01`（P1 · 阻塞）· `resetWorldAnchor()` 与 `AdTimeEvidence.active` 在异步建档/恢复及自定义存档端口 `SHOW` 路径失步**
   - 涉及 `createGameRecord`（`application.ts:630-631`）、`restoreForeground`（`application.ts:1515-1516`）与自定义存档端口 `showTask`（`application.ts:1374-1375, 1392-1393`）。
   - `AdTimeEvidence.resume()` 将 `initialMono`/`adBasis.mono`/`suspended` 投影至当前 `mono`，而 `resetWorldAnchor()` 却将尚未同步的 `state.cursorMs` 重新锚定到新的 `mono_now`，导致世界逻辑时间与广告时间基座相差真实 IO/间隔时长 `Δ`。
   - 独立实测：`IND-A1`（`recoverSave` 最终报告提交推进 3s 后，新广告 `createdAt = 1700000021500` 滞后真实时间 `1700000024500` 达 3,000ms）；`IND-A2`（普通 `onShow` 最终报告提交推进 65s）、`IND-A4`（新开局首次写盘推进 65s）、`IND-A3`（自定义端口失败 `HIDE` 65s 后 `SHOW`）中，**全新发起仅 100ms 即完成的合法广告全部被误判 `FAILED / AD_EXPIRED`**。
2. **`BE10-R4-QA-02`（P1 · 阻塞）· 最终报告/收尾写盘期间触发 `HIDE` 后以无 `offline` 进入 `BACKGROUND`，下次 `SHOW` 跳过世界补算并引发后续新广告立即 `AD_EXPIRED`**
   - 涉及 `onHide`（`application.ts:1287-1292`）、`restoreForeground` 尾段（`application.ts:1504-1516`）及 `!this.state!.offline` 分支（`application.ts:1445-1455`）。
   - 当 `HIDE` 落入 `final` 删除 `state.offline` 之后的 `commitCandidate(final)` / `concludeAdsOnRecovery` / `upgradeSaveConfiguration` 期间，`onHide` 因 `OFFLINE_SETTLING` 跳过建档，最终 `restoreForeground` 以 `runStateValue = 'BACKGROUND'`、`state.offline = undefined` 结束。下次 `SHOW` 命中 `!this.state!.offline` 分支，不补算世界游标而调用 `resetWorldAnchor(mono)` 绑定旧 `cursorMs`，同时 `resumeAdTime(notification, undefined)` 将 `AdTimeEvidence.active` 投影至当前 `wall`。
   - 独立实测 `IND-B1`（`direct` 与 `provider` 双入口）：该路径后驻留后台 65s 再 `SHOW`，随后发起全新广告（`createdAt = 1700000002000, expiresAt = 1700000062000`），100ms 后于 `1700000067600` 完成，**双入口均直接误判 `FAILED / AD_EXPIRED`**。

---

## 4. `P3` 迁移观察项裁决

详见 [P3_MIGRATION_DISPOSITION.md](P3_MIGRATION_DISPOSITION.md)：
- **裁决**：保留为非阻断防御守卫观察项（`BE10-OBS-A`），不计为 PASS，不修改原探针，亦不构成 R4 退回原因。
- **依据**：`FINAL_DESIGN_SPEC.md` §2.6 与 `docs/interfaces/19-平台适配存档广告与版本接口.md` §9 规定正式配置升级发生于启动/恢复序列且遵循“旧配置恢复/广告收尾 → 新配置迁移”；`P3` 通过测试专用 `versionResolver.setCurrent()` 在同进程活体未结算 `SHOWING` 广告期间热切配置，与 `D-03`（保留活体 `SHOWING` 不误杀）及 `save-migration.ts:111` `activeAdPending` 冻结守卫（`MIGRATION_FAILED`）本身语义自洽。正式版本切换 `r2-version.test.ts` 5/5 全部通过。

---

## 5. 全量机械回归与平台边界

详见 [TEST_VERIFICATION.md](TEST_VERIFICATION.md) 与 [DEFERRED_ITEMS.md](DEFERRED_ITEMS.md)：
- **官方门禁与历史回归**：`verify:be010`（140/140 + Node/Cocos ESM）、`r4-time-evidence`（35/35）、`verify:be009`（246/246 + ESM）、`verify + verify:be001～be008`（807/807）、`curve-consistency`（6/6）、`r5-retention-matrix`（29/29）、`d02`（9/9）、`save-t06`（2/2）、`typecheck` / `typecheck:cocos` 全部退出码 0；
- **独立与历史探针**：`P1A/B/C`（5/5）、`P2`（1/1，`P3` 按 `BE10-OBS-A` 退出 1）、`P5A`（1/1）、`P4A/B/C`（3/3）、9 组历史探针 8 组全绿 + `18/19`（仅已知 `R-A10`）；新增独立组合探针 `probe-r4-independent.test.mjs` **5/11 PASS、6/11 FAIL（精确暴露 `BE10-R4-QA-01` 与 `BE10-R4-QA-02`）**；
- **平台延期项**：继续保持 `NOT_RUN`（真实微信广告 SDK、真实时间采样、真机文件系统、Android/iOS、24h 性能、平台数据清除、发行专项；ISS-005、微信可靠存储锁及 IF-012 状态不变）。

---

## 6. 最终停止点

本轮未修改任何生产源码、测试断言、冻结设计、公共契约、正式配置或历史审核材料。请开发方针对 `BE10-R4-QA-01` 与 `BE10-R4-QA-02`（均属 `packages/game-application/src/application.ts` 内部实现问题，无需变更公共契约与冻结规则）完成整改后重新提交复审。
