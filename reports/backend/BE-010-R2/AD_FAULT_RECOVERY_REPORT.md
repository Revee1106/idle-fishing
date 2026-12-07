# BE-010-R2 · 广告写入故障与恢复报告（R2-02）

## 1. 原候选证据生命周期红测

`evidence/red-original.log`（worktree `3f3a2b1`）：

- 真实 FilePort 注入 `COMPLETED` 候选写失败 → `FROZEN/SAVE_UNCERTAIN`；
- 同进程 `recoverSave` 采纳物理 `SHOWING`，可信接收证据已丢失，请求被合法终止为 `FAILED/AD_ABANDONED`，`gold` 保持 100，无奖励。
- 这与 R1 报告的缺陷来源一致（`adResultTask` 开头即清 `pendingAdReceipt`）。

## 2. 本轮故障矩阵（`tests/backend/be-010/r2-faults.test.ts`）

基础设施：BE-009 Node FilePort 适配器 + 受控包装（按写前/写后/历史/事务清标注入真实故障），真实 `createPersistentGameApplication`，GOLD 锁定值 1（种子报告 `claimExpiresAt` 合法）。

适用故障逐一验证（9 项）：

| 故障 | 冻结原因 | 故障前物理态 | 同进程恢复 |
|---|---|---|---|
| 普通推进（marker 失败） | `IO_UNAVAILABLE` | 前一确认版本 | 恢复后命令重试成功 |
| COMPLETED marker 失败 | `IO_UNAVAILABLE` | SHOWING | 恢复 + 收尾发奖一次 |
| COMPLETED 写槽前失败 | `SAVE_UNCERTAIN` | SHOWING | 恢复 + 收尾发奖一次 |
| COMPLETED 写槽后不确定 | `SAVE_UNCERTAIN` | COMPLETED | 采纳 COMPLETED，发奖一次 |
| COMPLETED 历史写/清标失败 | `SAVE_UNCERTAIN` | COMPLETED | 采纳 COMPLETED，发奖一次 |
| REWARDED 写槽前失败 | `SAVE_UNCERTAIN` | COMPLETED | 恢复后补发一次 |
| REWARDED 写槽后不确定 | `SAVE_UNCERTAIN` | REWARDED | 采纳 REWARDED，不重复发放 |
| REWARDED 历史写/清标失败 | `SAVE_UNCERTAIN` | REWARDED | 采纳 REWARDED，不重复发放 |

每个用例同时核查：物理前态、真实返回、证据保留、`recoverSave` 采纳状态、必要广告事务完成、奖励严格一次（gold 101、唯一 AD 流水）、平台不重播（`show` 次数 1）、普通业务继续、再次冷启动幂等（gold 101）。

## 3. 冷启动区分（同文件）

- **已确认 COMPLETED 持久化**：冷启动无内存证据，但在合法恢复未决事务后仍发放一次（`R2-02 COLD: a physically confirmed COMPLETED is paid...`）。
- **未写入的 COMPLETED 候选**：冷启动内存证据确定丢失，恢复采纳 SHOWING 并按正式规则 `FAILED/AD_ABANDONED` 终止，不发放、不重播（`R2-02 COLD: an unwritten COMPLETED candidate...`）。

## 4. R1 候选对照

在 `1773b9a` worktree 运行同一矩阵（`evidence/red-r1-fault-downstream.log`）：恢复本身成功，但恢复后的普通命令再次被 `ads.quota` 拒绝——这是 R2-01 缺陷的下游表现，而非三槽协议问题；本轮修复后 9/9 全绿。

## 5. 结论

不修改 BE-009 三槽协议与恢复边界；证据生命周期、同进程/冷启动区分、`COMPLETED` 必付与 `REWARDED` 不重复均以真实物理故障取得运行证据。
