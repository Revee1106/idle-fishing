# FE-002 最终问题关闭矩阵与观察处置

- 最终裁决：**`FE-002_FINAL_PASS`**
- 正式冻结代码 SHA：`66b702425a41a7cd64be2f7a09eac131fb845e39`
- 审核方原始矩阵：[`independent-review/ISSUE_CLOSURE_MATRIX.md`](independent-review/ISSUE_CLOSURE_MATRIX.md)

---

## 1. 正式关闭问题（CLOSED）

| 问题 ID | 原严重度 / 来源 | 最终状态 | 验证依据与说明 |
| --- | --- | --- | --- |
| 原三个 P1：`ORIG-01`（`FE002-R1-01`） | P1（正式包开发/Mock/S0 隔离） | **CLOSED** | R5 真实构建 `web-mobile` / `web-mobile-fe002-dev` 及正式包隔离审计 `OVERALL: PASS`（[`evidence/42-isolation-positive.log`](evidence/42-isolation-positive.log)） |
| 原三个 P1：`ORIG-02`（`FE002-R1-02`） | P1（跨世代旧信封重放与重试源绑定） | **CLOSED** | 原真实应用重放探针 `9/9`（[`evidence/37-replay-probe.log`](evidence/37-replay-probe.log)）与 `FE-002-R1` `11/11`（[`evidence/13-fe002-r1-node.log`](evidence/13-fe002-r1-node.log)） |
| 原三个 P1：`ORIG-08`（`FE002-R1-03`） | P1（`CONCURRENT_RECOVERY_STATE_CHANGED` 损坏漂移二次确认 UI） | **CLOSED** | P1-03 UI 回归 `5/5`（[`evidence/44-ui-p1-03.log`](evidence/44-ui-p1-03.log)）与 `FE-002-R1` `11/11` |
| `NEW-01` | P1（clean checkout 缺失 `runtime-dist.meta` 与可复现构建） | **CLOSED** | `07-sync.log`、`40-build-dev.log`、`41-build-web.log`、`14b/15b/16b` 全部通过 |
| `NEW-02` | P2（clean checkout `typecheck` 缺少 Cocos 3.8.8 声明与 BE-008 构建产物） | **CLOSED** | `08-typecheck.log` exit 0 |
| `NEW-03` | P2 / P1（重试上下文有界性、历史回执保留未决及等价句柄同源性） | **CLOSED** | R2/R3/R4 逐步收口，R5 以 `FE002-R4-F01` 关闭完成最终闭环 |
| `NEW-04` | P2（`fe-000` / `fe-001` 回归测试在正式 `web-mobile` 上超时） | **CLOSED** | `FE-000` `36/36`（[`10-fe000-node.log`](evidence/10-fe000-node.log)）、`FE-001` `32/32`（[`11-fe001-node.log`](evidence/11-fe001-node.log)） |
| `NEW-06` | P3 / P2（隔离审计漏检与构建故障残留清理） | **CLOSED** | 隔离审计 `OVERALL: PASS`，R3/R4 套件 `5/5`、`5/5`（[`15b`](evidence/15b-fe002-r3-node-after-build.log)、[`16b`](evidence/16b-fe002-r4-node-after-build.log)） |
| `FE002-R4-F01`（R5 唯一整改项，隶属 `NEW-03`） | P1（等价重试句柄 `H2..HN` 误判 `RETRY_ENVELOPE_MODIFIED`） | **CLOSED** | `FormalAppController.ts` 改为 WeakMap 值 `{ record, kind: 'HANDLE' | 'ENVELOPE' }` 并按 `kind` 校验 canonical JSON；R4 红证 `30/31` exit 1；R5 探针 32 `5/5`、探针 33 `7/7`、L1～L7 `9/9`、R5 套件 `3/3` 全通过 |

---

## 2. 保持延期与待后续任务事项（DEFERRED / OPEN）

以下事项**不得写成已解决**，全部保持原设计及历史批准状态（详见 [`DEFERRED_ITEMS.md`](DEFERRED_ITEMS.md)）：

| 编号 / 事项 | 当前状态 | 说明 |
| --- | --- | --- |
| `NEW-05` | **DEFERRED** | 正式 `wechatgame` 构建仍包含不可达的历史遗留 `spike-pack` 子包；留待 `IF-012` 发行前清理 |
| `ORIG-03`～`ORIG-07` | **DEFERRED** | FE-002 首审历史登记的 5 项 P2（对应 `FE-002-R1/ISSUE_REPORT.md` §2 登记的连续扩槽、确认层穿透、监听异常通道锁、早期命名差异、空仓提示），保持未改与延期 |
| `ISS-005` | **OPEN** | 正式数值与发行内容包尚未在 `config/rules/` 与 `config/content/` 交付；正式入口保持 `PRODUCTION_UNBOUND` 阻断 |
| `IF-012` 相关后续事项 | **DEFERRED / NOT_RUN** | Cocos P0 正式表现层后续美术/性能/发行验收及微信开发者工具/真机运行态验收 |

---

## 3. 六项 Info 观察处置（OBS-01 ～ OBS-06）

独立审核报告提出六项 Info 级非缺陷观察。经核实，**全部为非阻塞观察，不构成 FE-002-R6 开发授权，本轮不修改生产代码、历史测试、构建脚本或文案**。

| 编号 | 审核源 ID | 主题 | 处置结论 | 归档依据 |
| --- | --- | --- | --- | --- |
| **OBS-01** | `R5RV-O1` | 测试执行顺序（R2/R3/R4 依赖 `build/web-mobile`） | 归档正确执行顺序（先构建 `web-mobile`，再跑 R2/R3/R4 套件）；原样保留审核方首次构建前执行失败日志，**不修改历史测试，不调整构建系统** | 失败日志：[`14-fe002-r2-node.log`](evidence/14-fe002-r2-node.log)、[`15-fe002-r3-node.log`](evidence/15-fe002-r3-node.log)、[`16-fe002-r4-node.log`](evidence/16-fe002-r4-node.log)；构建后通过：[`14b`](evidence/14b-fe002-r2-node-after-build.log)、[`15b`](evidence/15b-fe002-r3-node-after-build.log)、[`16b`](evidence/16b-fe002-r4-node-after-build.log) |
| **OBS-02** | `R5RV-O2` | Cocos 产物字节数差异 | 接受正常 Cocos 构建非逐字节复现的既有边界；保留开发方实测（`web-mobile-fe002-dev`: `2571769` B, SHA-256 `5e30ff39…`；`web-mobile`: `2541109` B, SHA-256 `7aaccefa…`）与独立审核方实测（`web-mobile-fe002-dev`: `2571776` B, digest `fd919954…adcffb`；`web-mobile`: `2541106` B, digest `8752cb1b…ce9b07`），不要求整个构建包哈希一致；BE-008 冻结运行时指纹（146 文件 / 73 `.mjs` / `18e45170…0a0f`）保持严格一致 | 开发报告：`reports/frontend/FE-002-R5/TEST_REPORT.md`；审核日志：[`40-build-dev.log`](evidence/40-build-dev.log)、[`41-build-web.log`](evidence/41-build-web.log)、[`07-sync.log`](evidence/07-sync.log) |
| **OBS-03** | `R5RV-O3` | L4 探针断言修正 | 归档审核方首次断言、实际返回与修正重跑证据：在 `destroy()` 后调用 `H/E` 返回 `NOT_RUNNING/SHELL_DESTROYED`（8/8），调用 `retryPendingCommand()` 因 `destroy()` 调用 `revokeAllRetryContexts()` 清空未决记录而返回 `INVALID_ARGUMENT/NO_PENDING_RETRY_COMMAND`（dispatch=0，经济不变）。原探针假设全部返回 `NOT_RUNNING/SHELL_DESTROYED`；审核方修正断言后重跑 `9/9` 通过。认定为审核探针断言问题，**非生产缺陷，不修改任何生产接口或正式错误码** | 首次失败：[`38-r5-extra-probe-run1-strict-assert.log`](evidence/38-r5-extra-probe-run1-strict-assert.log)；修正后脚本与重跑：[`r5-extra-review.mjs`](evidence/r5-extra-review.mjs)、[`38b-r5-extra-probe.log`](evidence/38b-r5-extra-probe.log)、[`r5-extra-review.json`](evidence/r5-extra-review.json) |
| **OBS-04** | `R5RV-O4` | GC 断言阈值 | 保留现有冻结测试 `fe002-r5-tests.mjs`（≥80% 阈值）不收紧或修改；记录独立审核实测别名键回收 `18/19`（20 轮）、`98/99`（100 轮），剩余 1 个由 `lastCommand.retryHandle` 与 `lastCommand.envelope` 合法强引用 | [`r5-extra-review.json`](evidence/r5-extra-review.json)、[`independent-review/TEST_VERIFICATION.md`](independent-review/TEST_VERIFICATION.md) §4 |
| **OBS-05** | `R5RV-O5` | 客户端文件出现 `BE-009` / `BE-010` 提示文字 | 确认 7 处匹配均为 R4 已有门禁阻断提示、UI 说明或注释文本（R5 未修改这些文件），不构成 BE-009 / BE-010 运行时代码混入；**本轮不修改文案** | [`independent-review/REVIEW_REPORT.md`](independent-review/REVIEW_REPORT.md) §1、[`independent-review/ISSUE_CLOSURE_MATRIX.md`](independent-review/ISSUE_CLOSURE_MATRIX.md) §3 |
| **OBS-06** | `R5RV-E1` | 构建环境变量 `ELECTRON_RUN_AS_NODE=1` | 登记宿主环境变量 `ELECTRON_RUN_AS_NODE=1` 对 Cocos Creator CLI `--project` 参数的已知影响（导致 exit 9）；审核链路脚本 [`run-chain.ps1`](evidence/run-chain.ps1) 开始时已显式清除该变量；**不修改构建脚本** | [`evidence/chain-summary.txt`](evidence/chain-summary.txt)、[`evidence/00a-env.log`](evidence/00a-env.log) |
