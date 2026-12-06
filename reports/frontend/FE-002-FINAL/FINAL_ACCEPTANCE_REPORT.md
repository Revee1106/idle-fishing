# FE-002 最终验收报告（Final Acceptance Report）

- 最终裁决：**`FE-002_FINAL_PASS`**
- 独立审核结论：**`FE-002_R5_REVIEW_PASS`**（Claude Opus 5.5）
- 正式冻结代码 SHA：`66b702425a41a7cd64be2f7a09eac131fb845e39`
- R5 代码与测试提交：`86647d2b26385b28d157f30f60788d7264270f08`
- BE-008 冻结运行时基线：`90fb179b029bbe3a894118bfe2fd93d53eacec3d`
- 独立审核证据目录：`independent-review/` 与 `evidence/`

---

## 1. 14 项冻结条件最终核对

依据 [`independent-review/REVIEW_REPORT.md`](independent-review/REVIEW_REPORT.md) §4，14 项通过条件全部满足：

1. 固定 SHA，候选 `66b70242` 内仅改动 `FormalAppController.ts`、`tests/frontend/fe-002-r5/` 及 `reports/frontend/FE-002-R5/`，历史测试/后端/契约/正式配置零改动。
2. `retryContexts` WeakMap 每个 set/get/rebind 均严格携带并核验 `RetryContextKind`（`'HANDLE' | 'ENVELOPE'`）。
3. 篡改检查保留，按 `kind` 比较 `canonicalHandleJson` / `canonicalSnapshotJson`；外部克隆、展开对象与未登记对象均被拒绝（`UNTRUSTED_OR_UNKNOWN_RETRY_CONTEXT`）。
4. `controller`、`app`、`session`、`generation`、`epoch`、`storageDomain`、`revoke` 与 `destroy` 语义完整保留。
5. 未引入新的无界强引用集合。
6. 探针 32（`5/5`）与探针 33（`7/7`）在 R5 全绿，且 R4 红色对照缺陷已独立复现。
7. 场景 A/B 均收口至 `gold=290`、`bait=1`、`revision=1`、`nextSeq=2`，实际仅扣费一次，pending 释放为 `null`。
8. 20 轮与 100 轮等价命令通过 `retryPendingCommand`、最后一个句柄、最后一个信封三种提交方式均通过并全部重放成功。
9. 内存严格有界（权威未决记录最大数量为 `1`），并具有 `--expose-gc` + `WeakRef` 实测回收证据。
10. 生命周期场景 L1～L7 全部通过，所有拒绝场景均为 `0` dispatch。
11. Node 全量套件 `117/117` 通过（114 项历史测试未改动），原 9 项真实应用重放探针 `9/9` 通过。
12. `typecheck` 通过，Cocos Creator 3.8.8 正式 Web 与开发 Web 真实构建通过，正式包隔离审计 `OVERALL: PASS`。
13. Chrome E2E `14/14` 通过（0 console/page error），真实鼠标玩家操作 `5/5` 通过，正式入口保持 `PRODUCTION_UNBOUND`。
14. BE-008 运行时指纹一致（146 文件 / 73 `.mjs` / `18e45170…0a0f`），无 BE-009/BE-010 运行时代码混入，已关闭与延期项保持原状。

---

## 2. 实际独立验证结果全量归档

以下数据全部取自独立审核方（Claude Opus 5.5）实际运行日志与报告，**不重复累加已包含在全量套件中的专项用例**。

### 2.1 Node 自动化测试套件（合计 117 / 117）

| 套件 | 通过 / 总数 | 独立审核证据 |
| --- | :---: | --- |
| `FE-000` | `36 / 36` | [`evidence/10-fe000-node.log`](evidence/10-fe000-node.log) |
| `FE-001` | `32 / 32` | [`evidence/11-fe001-node.log`](evidence/11-fe001-node.log) |
| `FE-002` | `19 / 19` | [`evidence/12-fe002-node.log`](evidence/12-fe002-node.log) |
| `FE-002-R1` | `11 / 11` | [`evidence/13-fe002-r1-node.log`](evidence/13-fe002-r1-node.log) |
| `FE-002-R2` | `6 / 6` | [`evidence/14b-fe002-r2-node-after-build.log`](evidence/14b-fe002-r2-node-after-build.log) |
| `FE-002-R3` | `5 / 5` | [`evidence/15b-fe002-r3-node-after-build.log`](evidence/15b-fe002-r3-node-after-build.log) |
| `FE-002-R4` | `5 / 5` | [`evidence/16b-fe002-r4-node-after-build.log`](evidence/16b-fe002-r4-node-after-build.log) |
| `FE-002-R5` | `3 / 3` | [`evidence/17-fe002-r5-node.log`](evidence/17-fe002-r5-node.log) |
| **Node 合计** | **`117 / 117`** | — |

> 注：审核链首次在构建前运行 R2/R3/R4 套件因缺少 `build/web-mobile` 前置产物失败，构建后补跑均全绿；首次失败日志原样保留在 [`evidence/14-fe002-r2-node.log`](evidence/14-fe002-r2-node.log)、[`evidence/15-fe002-r3-node.log`](evidence/15-fe002-r3-node.log)、[`evidence/16-fe002-r4-node.log`](evidence/16-fe002-r4-node.log)（见 OBS-01）。

### 2.2 独立探针与 R4 红色对照（单独计数，不并入 117）

| 探针 | R4 `93f2ed5e` 红色对照（如实保留） | R5 `66b70242` 绿色验收 | 证据 |
| --- | --- | --- | --- |
| 原独立探针 32（等价重试句柄） | **exit 1**：A/B/C 均在 `H2` 返回 `INVALID_ARGUMENT/RETRY_ENVELOPE_MODIFIED`（dispatch=0），D/E 通过 | **exit 0：5 / 5** | [`evidence/30-red-r4-probe32.log`](evidence/30-red-r4-probe32.log)、[`evidence/32-retry-equivalent-handle.log`](evidence/32-retry-equivalent-handle.log) |
| 原独立探针 33（多轮重试） | **exit 1**：20 轮 `OK:1, RETRY_ENVELOPE_MODIFIED:19`；100 轮 `OK:1, RETRY_ENVELOPE_MODIFIED:99`；`lastHandle` 两行失败 | **exit 0：7 / 7** | [`evidence/31-red-r4-probe33.log`](evidence/31-red-r4-probe33.log)、[`evidence/33-retry-rounds.log`](evidence/33-retry-rounds.log) |
| 原真实应用重放探针 | — | **exit 0：9 / 9** | [`evidence/37-replay-probe.log`](evidence/37-replay-probe.log) |

### 2.3 等价句柄、扣费一致性、生命周期与 GC 实测明细

- **多轮与三种提交方式**：20/20、100/100 合法等价句柄（`H1..HN`）及对应信封（`E1..EN`）均可重放；`retryPendingCommand`、最后一个句柄（`H20`/`H100`）、最后一个信封（`E20`/`E100`）三种最终提交方式全部通过，`rejectedHandleRounds = []`。
- **单次扣费与状态不变量**：每组实际仅扣费一次；标准购饵场景（初始 `gold=300`）最终为 `gold=290`、`bait=1`、`revision=1`、`nextSeq=2`；权威未决记录最大数量（`retainedMax`）为 `1`。
- **生命周期场景 L1～L7**：审核方补充探针 `9 / 9` 通过（[`evidence/38b-r5-extra-probe.log`](evidence/38b-r5-extra-probe.log)、[`evidence/r5-extra-review.json`](evidence/r5-extra-review.json)），所有拒绝场景均为 `0` dispatch（L4 探针断言自我修正记录见 OBS-03）。
- **内存与 GC（`node --expose-gc` + `WeakRef`）**：
  - 20 轮等价对象（19 个别名键）：回收 `18 / 19` 个句柄、`18 / 19` 个信封（剩余 1 个由 `lastCommand` 合法持有）。
  - 100 轮等价对象（99 个别名键）：回收 `98 / 99` 个句柄、`98 / 99` 个信封（剩余 1 个由 `lastCommand` 合法持有）。
  - 1200 / 3000 次普通命令：WeakRef 分别回收 `48 / 48`、`118 / 118`（[`evidence/36-retry-extra-gc.log`](evidence/36-retry-extra-gc.log)、[`evidence/retry-extra.json`](evidence/retry-extra.json)）。

### 2.4 类型检查、真实构建、隔离审计与浏览器验证

| 验证项 | 实测结果 | 证据 |
| --- | --- | --- |
| `typecheck`（含 Cocos 3.8.8 声明） | **exit 0** | [`evidence/08-typecheck.log`](evidence/08-typecheck.log) |
| Cocos Creator 3.8.8 正式 Web 构建（`web-mobile`） | **exit 0**（`MainGame.scene`，25 文件，2541106 B） | [`evidence/41-build-web.log`](evidence/41-build-web.log) |
| Cocos Creator 3.8.8 开发 Web 构建（`web-mobile-fe002-dev`） | **exit 0**（`Fe002Dev.scene`，25 文件，2571776 B） | [`evidence/40-build-dev.log`](evidence/40-build-dev.log) |
| 正式包隔离审计 | **OVERALL: PASS** | [`evidence/42-isolation-positive.log`](evidence/42-isolation-positive.log)、[`evidence/isolation-positive.json`](evidence/isolation-positive.json) |
| Chrome E2E | **14 / 14 PASS**（14 截图，0 console/page error） | [`evidence/43-chrome-fe002.log`](evidence/43-chrome-fe002.log)、[`evidence/chrome14/`](evidence/chrome14/) |
| 真实鼠标玩家操作 | **5 / 5 PASS**（正式入口 `PRODUCTION_UNBOUND`、起钓/停钓、购饵 `300 -> 290` 且 `bait=1`、扩槽、弹窗导航） | [`evidence/45-ui-player-ops.log`](evidence/45-ui-player-ops.log)、[`evidence/ui-player-ops-review/`](evidence/ui-player-ops-review/) |
| P1-03 Corrupt Drift UI 回归 | **5 / 5 PASS** | [`evidence/44-ui-p1-03.log`](evidence/44-ui-p1-03.log)、[`evidence/ui-p1-03-review/`](evidence/ui-p1-03-review/) |
| 正式入口绑定状态 | **保持 `PRODUCTION_UNBOUND`** | [`evidence/chrome14/web-prod-blocked.png`](evidence/chrome14/web-prod-blocked.png) |

### 2.5 总结论

- R5 范围内未发现新增实际缺陷，无未验证风险。
- 本次冻结仅代表 FE-002 在当前已批准范围（BE-008 运行时、Web 构建与 Chrome 回归、正式隔离阻断）通过，不表示 BE-009 持久化接入、BE-010 广告接入、微信小游戏运行态或真机发行验收已完成。
