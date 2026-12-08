# BE-010-R4 · 独立组合探针报告

- **探针文件**：[probe-r4-independent.test.mjs](probes/probe-r4-independent.test.mjs)
- **执行命令**：`node --test "E:\idle-fishing-review-output\BE-010-R4-FINAL-REVIEW-GEMINI\probes\probe-r4-independent.test.mjs"`
- **退出码**：`1`（**5/11 PASS，6/11 FAIL**）
- **原始日志**：[probe-r4-independent.test.log](evidence/probe-r4-independent.test.log)

所有探针均基于真实 `ApplicationApi`、`ThreeSlotSaveRepository`、Node 临时目录物理 `FilePort`、受控时钟及确定性写盘 barrier（仅 `IND-A3` 按目标针对自定义 `SaveRepository` 端口使用 `appHarness`）。

---

## 1. 独立探针逐项实测汇总

| 用例编号 | 覆盖维度 | 实测结果 | 关键观测数据 / 物理结果 |
|---|---|---|---|
| `IND-QA03` | QA-03 双入口显式强断言等价（7 场景：`sleep-mono` / `valid-bg` / `exp-minus-1` / `exp-exact` / `exp-plus-1` / `bad-wall` / `mono-reset`） | **PASS** | `direct` 与 `provider` 在全部 7 场景产生逐字段一致的物理终态（`AD_TIME_UNVERIFIED` / `AD_EXPIRED` / 精确 `completedAt` `REWARDED`） |
| `IND-A1` | 新时间基座建立：冷启动首单 + 同进程故障恢复中时钟推进 3s + 恢复后下一单 + 自定义端口对齐首单 | **FAIL（`BE10-R4-QA-01`）** | `recoverSave` 最终报告提交期间时钟推进 3,000ms，恢复后发起第 2 单 `createdAt = 1700000021500`，而真实时钟与 `AdTimeEvidence` 为 `1700000024500`（失步 3,000ms） |
| `IND-A2` | 普通 `onShow()` 最终报告提交期间推进 65s → 发起全新广告（100ms 完成） | **FAIL（`BE10-R4-QA-01`）** | `adCreatedAt = 1700000002000, adExpiresAt = 1700000062000, nowWall = 1700000067100` → **`FAILED / AD_EXPIRED`** |
| `IND-A3` | 自定义存档端口 `HIDE` 遇 `CLOCK_ERROR` 失败 → 65s 后 `SHOW` → 发起全新广告（100ms 完成） | **FAIL（`BE10-R4-QA-01`）** | `adCreatedAt = 1700000000000, adExpiresAt = 1700000060000, nowWall = 1700000065100` → **`FAILED / AD_EXPIRED`** |
| `IND-A4` | `createGameRecord`（`initialize()`）首次存盘期间推进 65s → 发起首单广告（100ms 完成） | **FAIL（`BE10-R4-QA-01`）** | `status = FAILED, failureCode = AD_EXPIRED`（`nowWall = 1700000065100`） |
| `IND-B1 direct` | `direct` 入口：`final` 报告提交期间再次 `HIDE` → 后台驻留 65s → `SHOW` → 新发起广告（100ms 完成） | **FAIL（`BE10-R4-QA-02`）** | `adCreatedAt = 1700000002000, adExpiresAt = 1700000062000, nowWall = 1700000067600, cursorMs = 1700000002000` → **`FAILED / AD_EXPIRED`** |
| `IND-B1 provider` | `provider` 入口：`final` 报告提交期间再次 `HIDE` → 后台驻留 65s → `SHOW` → 新发起广告（100ms 完成） | **FAIL（`BE10-R4-QA-02`）** | `adCreatedAt = 1700000002000, adExpiresAt = 1700000062000, nowWall = 1700000067600, cursorMs = 1700000002000` → **`FAILED / AD_EXPIRED`** |
| `IND-B2` | 重复 `HIDE`（间隔 3s）→ `SHOW` 推进离线期间再次 `HIDE` → 恢复中遇 `CLOCK_ERROR` → 时钟恢复后 `SHOW` | **PASS** | 保留首条 `offline.id` 与有效 `away` 证据；异常 `SHOW` 返回 `CLOCK_ERROR`；正常 `SHOW` 后精确 `REWARDED` |
| `IND-C1` | 前台单调时钟重置失效旧锚点 → 新单受拒 → `HIDE -> SHOW` 追赶并重建锚点后新单成功 | **PASS** | 重置后未补算前新单拒判 `AD_TIME_UNVERIFIED`；`HIDE -> SHOW` 越过旧重叠区间后新单精确 `REWARDED` |
| `IND-C2` | `NaN` / 负值时钟采样与墙钟回拨期登记的不可信回调，即使后续时钟恢复 + `HIDE -> SHOW` 仍保持 `AD_TIME_UNVERIFIED` | **PASS** | 两项均落盘 `FAILED / AD_TIME_UNVERIFIED`，不可信映射未被重新解释 |
| `IND-D1` | 已登记可信回调遇 `COMPLETED` 写入故障冻结 → 70s 后（超出原有效期）`recoverSave` → 后续再发起新广告 | **PASS** | 原请求保持登记映射精确 `REWARDED`；后续新广告正常发奖 |

---

## 2. 结论归属

- `IND-B2`、`IND-C1`、`IND-C2`、`IND-D1`、`IND-QA03` 的通过证实 `AdTimeEvidence` 本身在事件版本仲裁、已登记映射不可变性、不可信证据隔离、前景单调重置清理与跨入口对称性方面设计成立。
- `IND-A1`、`IND-A2`、`IND-A3`、`IND-A4` 与 `IND-B1`（双入口）的稳定失败证实 **`GameApplication` 在世界推进锚点与 `AdTimeEvidence` 对齐及交错 `HIDE` 尾段边界存在两项 P1 缺陷**（`BE10-R4-QA-01` 与 `BE10-R4-QA-02`），均可在不修改公共契约或冻结规则的前提下于 `packages/game-application/src/application.ts` 内闭环修复。
