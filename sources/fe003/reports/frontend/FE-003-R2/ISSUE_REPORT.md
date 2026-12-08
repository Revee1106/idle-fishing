# FE-003-R2 问题报告 (`ISSUE_REPORT.md`)

## 1. 本轮已关闭问题

| 编号 | 级别 | 状态 | 说明 |
|---|---|---|---|
| **R2-01 / NEW-01** | P1 | **CLOSED** | `WebIndexedDbFilePort.probeAvailability()` 已收口为默认 `NO_CREATE` 零副作用、`VERIFY_READ_WRITE` 内部唯一隔离临时库或严格前缀白名单、预存在库双重拒绝、`deleteDatabase` 真实等待完成及准确上报清理结果（Chrome 10/10 PASS） |
| **R2-02 / NEW-02** | P2 | **CLOSED** | 新增独立 `be009-frozen-fingerprint.mjs` 固化冻结 BE-009 指纹，升级 `sync-be009-runtime.mjs` 与 `audit-build-isolation.mjs` 从磁盘独立重算输入、`packages/*/dist`、`runtime-dist`、契约声明及工具链元数据，闭环拒绝自报伪造（6/6 PASS） |
| **R2-03 / NEW-03** | 验收缺口 | **CLOSED** | `r1-05-destroy-lifecycle.test.ts` 新增 **Case 4B**，使用 `assembleProductionApplication` 与正式一致 `RecoveryOwner`，在扫描完成且首次持久化写前真实调用 `ctrl.destroy()`，验证零磁盘写入、零通知与同域新实例接管（13/13 PASS） |
| **R2-04 / NEW-04** | 验收缺口 | **CLOSED** | 独立克隆并构建历史候选 `1d7e7e89145a3798fce03beed9ffad5b39eb9b6c` 至 `E:\idle-fishing-review-output\FE-002-R1\candidate`，验证真实 dev 泄漏触发隔离审计 FAIL，`fe-002-r2` Control A/B 均恢复为 6/6 PASS |

## 2. 按任务要求继续保留的开放项与边界

| 编号 / 范围 | 当前状态 | 说明 |
|---|---|---|
| **ISS-005**（正式 `config/rules` 与 `config/content`） | **OPEN** | 正式入口 `MainGame.scene` 保持 `PRODUCTION_UNBOUND` 且零建库、零写存档；禁止提前接入未冻结 BE-010 |
| **微信 L5 / L6 真机与开发者工具验证** | **NOT_RUN** | 仅完成 `WeChatFsFilePort` 严格 Node 模拟测试（`L4_NODE_SIMULATED`）与微信小游戏构建包静态结构审计（37 文件 / 10/10 PASS） |
| **微信跨实例可靠存储锁（`FE-003-WX-SPIKE`）** | **BLOCKED** | 正式装配仍保持 `lock: null`，禁用内存锁替代 |
| **真实广告 SDK 与 `IF-012` 联调** | **NOT_RUN** | 不在本轮 FE-003-R2 范围 |
| **正式入口未使用 `probeAvailability()`** | **IN_SCOPE_FACTS** | 如实记录 `FormalGameBootEntry.ts` 当前未调用 `probeAvailability()`；即使未来调用，其默认 `NO_CREATE` 亦零建库零写入 |
