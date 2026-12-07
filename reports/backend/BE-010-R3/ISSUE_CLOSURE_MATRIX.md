# BE-010-R3 · 关闭矩阵

- P = 实际运行通过；RED = 固定 R2 SHA `cea64a2` 独立 worktree 实际复现；UNCOVERED = 旧测试未覆盖、本轮新增覆盖。

| 编号 | 状态 | 证据 |
|---|---|---|
| NEW-01 HIDE 中间窗口逻辑基座（P1） | **CLOSED / RED→P** | R2 红测：completedAt 偏早 `T+999/T+1000`，expiresAt+1 错误 REWARDED（`red-r2-lifecycle-windows.log`）；修复后 6 项窗口测试（两种入口 × 三个边界）通过 |
| NEW-02 真实 HIDE 通知后回调 | **CLOSED / RED→P** | R2 窗口 completedAt `T+500`（应为 `T+1500`）；本轮 barrier 顺序证据 + 精确 completedAt（lifecycle/direct） |
| NEW-03 真实 SHOW 恢复中回调 | **CLOSED / UNCOVERED→P** | 旧 Case B 在 HIDE 前登记，未覆盖恢复窗口；本轮 barrier 暂停恢复提交，两种入口各一份，completedAt=sessionStart+5000，一次发奖，不追溯离线收益 |
| 受控时间异常（SHOW 恢复） | **CLOSED / P** | 墙钟回拨超容差 → `AD_TIME_UNVERIFIED` |
| 同进程恢复不重映射 | **CLOSED / P** | COMPLETED 写故障 → 恢复后 completedAt 不变、一次发奖、不重播 |
| 重复 HIDE 证据所有权 | **CLOSED / RED→P** | R2 两次 HIDE 后 completedAt `T+1000`（应为 `T+3000`）；修复后通过 |
| 重复 SHOW / 单调重置 / 跨世代 | **CLOSED / P** | `r2-lifecycle` CYCLES/AMBIGUITY 8/8 仍通过；R2 删除/新世代测试仍通过 |
| openOffline 跨 await 采样 | **CLOSED / P** | `startMono/startWall` 改为同一采样对；SHOW/隐藏路径测试通过 |
| 原 92 项 BE-010 回归 | **P** | `verify-be010.log` 105/105（92 原有 + 13 新增） |
| R2 已认可实现（终态/配额/奖励/故障/五类权益/版本/看门狗/删除） | **P（未改动）** | 原测试全部保留并通过 |
| BE-009 / 历史业务 / 曲线 / 探针 / D02 / SAVE-T06 | **P** | `TEST_REPORT.md` |
| typecheck / typecheck:cocos / ESM | **P** | `TEST_REPORT.md` |
| 平台/真机项 | **NOT_RUN-平台** | 按 §8 维持 |
