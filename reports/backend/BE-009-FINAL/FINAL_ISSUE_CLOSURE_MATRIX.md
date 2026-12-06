# BE-009 最终关闭矩阵

- 正式冻结代码 SHA：`03c64fc6e1057c9cee8c813450d1b43b447384f4`
- 独立审核状态：`BE-009_R6_REVIEW_PASS`
- 最终裁决：`BE-009_FINAL_PASS`

## 1. R6 授权整改关闭

| 审核项 | 问题摘要 | 处置与实测 | 状态 |
|---|---|---|---|
| **R5-QA-01 / R6-01（P1）** | D04 兼容接受尚未分配的流水身份（`gold:id == nextObjectSeq`），后续购饵 ID 重复失败 | 新增 `validateObjectIdentity` / `validateSaveStateWithIdentity` 并接入全部采纳入口；`D04_UNALLOCATED_GOLD_ID` 冻结为 `CORRUPT`（rev1、文件不变）；真实 R1 五文件逐字节一致，兼容 rev13→14 后续购饵/钓鱼正常；`r6-object-identity.test.ts` 9/9 | **CLOSED** |
| **R5-QA-02 / R6-02（P1）** | D04 兼容恢复用宽泛 `ledgerCompat` 跳过流水校验，pending 中额外删除并推进历史 | 移除 `ledgerCompat`；普通 pending 回归完整 `validateSaveTransition`；兼容检查点由 `authorizedCompatCheckpoint` 基于前槽原始物理 payload 重算并逐字段相等；不可验证目标槽冻结；`D04_PENDING_EXACT` 恢复 rev3、`D04_PENDING_EXTRA_DROP` 拒绝且文件不变；`r6-compat-authorization.test.ts` 13/13 | **CLOSED** |
| **R5-QA-03 / R6-03（P2）** | 普通提交忽略无法归属的新坦克身份并折算为已裁剪金币 | 源码确认 `nextObjectSeq` 仅 4 处分配；`checkLedgerTransition` 强制身份/区间/无冲突/既有连续性（`S = N + T + O`）；`MALFORMED_NEW_TANK` 以 `tanks.identity` 拒绝（rev1、文件不变）；`r6-allocation-attribution.test.ts` 14/14 | **CLOSED** |
| 必要直接关联回归 | 专项、历史业务、曲线、独立边界、真实 R1、D02、SAVE-T06、ESM | BE-009 246/246、R5 探针 6/6、保留矩阵 29/29、历史业务 807/807、曲线 6/6、R4 9/9、R3 3/3、R2 16/16、容量 2 2/2、真实 R1 1/1、自动出售与级联 2/2、SAVE-T06 2/2、D02 9/9（原 19 项 18/19，仅 R-A10 按既定 D02 差异）、Node/Cocos ESM 与类型检查通过 | **CLOSED** |

## 2. 非阻塞观察（均不阻塞冻结）

| 编号 | 分类 | 摘要 | 处置 |
|---|---|---|---|
| OBS-01 | P3 归档文档 | `recoverScan` 的 legacy 目标槽冻结保护未在 SPEC §9 入口表单列 | 已在 `FROZEN_BASELINE.md` §3 补充冻结规则说明；不改写原规范与证据 |
| OBS-02 | 未来事项 / 理论风险 | `authorizedCompatCheckpoint` 直接解析 `previous.raw`，未过 Schema 迁移管线；`schemaVersion ≥ 2` 且旧代槽同时触发迁移与 D04 时不可达 | 登记于 `DEFERRED_ITEMS.md`，未来新增迁移链时纳入评审 |
| OBS-03 | P3 既有诊断语义 | `PENDING_VERSION_OVERTRIM` 由 `recover` 外层映射为 `IO_UNAVAILABLE`（R5 起既有，非 R6 引入）；事务安全拒绝、`sameFiles=true`、revision 不变 | 登记于 `DEFERRED_ITEMS.md`，留待诊断体系统一处理 |
| OBS-04 | 一般维护性 | `const reports = after.reports` 轻微冗余 | 保留现有行为，不重构 |
| OBS-05 | 已批准设计边界 | 导出 `validateSaveState` 保持无身份签名；所有实际采纳入口使用 `validateSaveStateWithIdentity` | 接受分层；未来新增实际持久化采纳入口必须执行完整对象身份校验（登记于 `DEFERRED_ITEMS.md` 与 `BE-010_HANDOFF.md`） |

## 3. 既有边界与延期事项（保持原状态）

| 事项 | 当前状态 | 说明 |
|---|---|---|
| C04（无权威身份的极端损坏） | `ACCEPTED_BOUNDARY` | 本轮未重开 |
| H04、H05 | 延期至 `BE-010` | 本轮未重开；详见 `BE-010_HANDOFF.md` |
| H06、ISS-006 / 007 / 008 / 009 | 保持原有状态 | 本轮未重开 |
| 真实微信运行时 / 真机 / 广告 SDK / 跨进程平台锁 / 多标签页 | `NOT_RUN`（平台门禁） | Cocos ESM 仅在 Node 中完成消费验证 |

## 4. 结论

无未关闭的 P0 / P1 / 必修问题；R6-01、R6-02、R6-03 全部 `CLOSED`；五项非阻塞观察均按授权处置。
BE-009 满足冻结条件，最终裁决 `BE-009_FINAL_PASS`，归档执行状态 `FREEZE_ARCHIVED`。
