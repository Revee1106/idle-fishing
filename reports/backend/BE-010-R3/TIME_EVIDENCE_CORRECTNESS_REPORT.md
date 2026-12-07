# BE-010-R3 · 时间证据正确性报告（NEW-01）

## 1. 红测（固定 R2 SHA `cea64a2`，独立 worktree）

证据：`evidence/red-r2-lifecycle-windows.log`（worktree HEAD 记录在日志首行）。

真实环境：`ApplicationApi + ThreeSlotSaveRepository + Node FilePort barrier`，受控时钟与生命周期通知。

场景：

- 广告 `createdAt=T`、`expiresAt=T+60000`；
- 启动一个 tick 提交并经 FilePort barrier 阻塞在 IO 边界，已发布 cursor 保持 `T`；
- 时钟推进至 mono/wall `T+59000` 通知 HIDE（HIDE 任务被 FIFO 阻塞）；
- 同窗口接收回调，mono `T+60000`/`T+60001` 等。

R2 实际结果：

| 场景 | R2 映射 | R2 实际终态 | 预期 |
|---|---|---|---|
| 59 999（expiresAt 前 1ms） | `T+999` | REWARDED，completedAt `T+999` | REWARDED，completedAt `T+59999` |
| 60 000（expiresAt） | `T+1000` | REWARDED，completedAt `T+1000` | REWARDED，completedAt `T+60000` |
| 60 001（expiresAt+1） | `T+1001` | **REWARDED（错误发奖）** | FAILED `AD_EXPIRED` |
| NEW-02 窗口（HIDE 后 500ms） | `T+500` | completedAt `T+500` | `T+1500` |
| 重复 HIDE + 回调 | `T+1000` | completedAt `T+1000` | `T+3000` |

日志同时保留：已发布 cursor、通知 mono/wall、接收 mono/wall、映射结果、物理终态与 revision。

## 2. 绿测（当前候选）

`evidence/r3-lifecycle-windows.log`：13/13 通过。

| 场景（两种入口各一份） | 实际 completedAt | 终态 |
|---|---|---|
| 59 999 | `T+59999` | REWARDED，配额 SPEED=1 |
| 60 000 | `T+60000` | REWARDED，配额 SPEED=1 |
| 60 001 | — | FAILED `AD_EXPIRED`，无配额、无 speed |
| SHOW 恢复窗口 | `sessionStart+5000` | REWARDED，报告已结算且不被追溯加速 |

- 接收登记阶段物理 `stateRevision` 与写入次数均未变化。
- 不可验证时间（墙钟回拨超出容差）→ `AD_TIME_UNVERIFIED`。
- 同进程 COMPLETED 写故障后恢复：completedAt 保持 `sessionStart+5000`，平台不重播，奖励一次。

## 3. 一致性核查

- `logical` 只来自锚点世代映射，与 mono/wall 同一采样瞬间；不使用已发布 cursor、不使用处理时刻、不 clamp。
- `openOffline` 的 `startMono/startWall` 来自同一采样对；跨 await 不再重采样。
- 重复 HIDE 不覆盖首个可信样本；重复 SHOW 由既有幂等恢复路径处理（`r2-lifecycle` CYCLES 仍通过）。
- 跨世代收养仅在请求不属于新 epoch 时清理广告状态（R2 已实现）；本轮未破坏。
