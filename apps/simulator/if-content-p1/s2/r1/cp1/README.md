# IF-CONTENT-P1-SIM · S2A-R1 CP1 工具入口（REF/OBS 双域 + C06）· P1-R2 v3

本目录为 CP1 专用工具。依据 TASK-S2A-R1-CP1.md、已批准规格 @ee17b596、P1-R1 任务书 v1.0 与 TASK-S2A-R1-CP1-P1-R2.md v1.0（AUTH-01 @5ad31df）。本工具仅用于 R1-01/A05.b、R1-02/A03 的有限补测；不替代原 S2A 清单，不启动 S2B。**清单与工具自身不放行任何运行**：真实启动需要 `evidence/s2-a-r1/cp1/releases/<run-id>.json` 放行记录（主控归档），本轮仓库内不存在此类记录。

## 结构（R2 变更）

- `pair.ts`：REF/OBS 双域运行器。engineCallId 在调用**前**分配（观察回调与检查点同号）；唯一比较器 `compareCallRecords` 区分字段缺键/显式 undefined/null，核 permit/command/target/context/attemptId、resolver 指纹、完整 Result 与 RNG、调用后输入不变性；分页视图按游标覆盖后续页；REF 每次顶层 advance 保留原始现金窗口并区分可恢复/失效，与 OBS 同调用逐条同序比。
- `trace.ts`：流式 JSONL 写入器（共享字节池，写前扣减）；`AuditAccumulator` + 有界磁盘读取（`auditDomainFromFile`），要求 epoch/commitId、物理 revision 链、确认区间逐笔闭合、取消与结算分列、空流/错域/缺身份/截断末区间均拒绝。
- `replay.ts`：逐结算独立纯重放。每笔结算使用**其自身**在真实结算边界采集的不可变输入快照（非上一笔输出链）；结算必须归属真实检查点 ID（孤立/错配拒绝）、attempt 唯一、完整 Result/状态哈希一致，计数与审计结算行数对齐。
- `shadow.ts`：仅 E04 首 >50 切片；恰达调用上限后不再调用；同刻合法进展、越界、无进展与 matched=false 硬失败。
- `c06.ts`：probe 单次并持久化；probe/overload/legal 共享累计词数与搜索墙钟池（`SearchBudget`），personal-event、滑窗、重建与失败均计量；窗口逐词连续滑窗 0..9999；offset0 流保持缺省。
- `run.ts`：`verifyRelease` 放行门禁（stage/runKey/manifestSha256/codeFingerprint/授权提交与事件/有效期/前序完成，任一不满足在预占、建目录、spawn 前拒绝）；写路径逐层 realpath 校验（junction/symlink 重定向拒绝）；监督驱动记账（#start 最坏预占 + #final 实测校正，日志/摘要/索引/磁盘证据统一计量，失败窗口可追账）；审计/重放/现金/影子全部完成后才收口磁盘域；`budget` 输出含未决上界预留。
- `manifest.ts`：注册清单 v3，唯一可启动清单 `manifest.p1-r2.json`（SHA-256 见证据）；历史 `manifest.json` 保持原字节（`ba66ddb2…`，blob `5821aa87…`）仅供核对，不可启动；旧键 `cp1-e01` 永拒，E01 唯一键 `cp1-e01-attempt2` 未放行。

## 命令

```powershell
node apps/simulator/if-content-p1/s2/r1/cp1/run.ts registration
node apps/simulator/if-content-p1/s2/r1/cp1/run.ts validate --manifest apps/simulator/if-content-p1/s2/r1/cp1/manifest.p1-r2.json
node apps/simulator/if-content-p1/s2/r1/cp1/run.ts supervise --case E01 --run-id cp1-e01-attempt2
node apps/simulator/if-content-p1/s2/r1/cp1/run.ts run --manifest apps/simulator/if-content-p1/s2/r1/cp1/manifest.p1-r2.json --case E01 --run-id cp1-e01-attempt2 --claim-token <token>
node apps/simulator/if-content-p1/s2/r1/cp1/run.ts budget
```

- 无放行记录时 `supervise` 与 `run` 在零预占、零目录、零 spawn 状态下拒绝（当前仓库状态即如此）；`run` 还要求 supervisor 写入的 `reserved.json` 与 `--claim-token` 单次领取。
- 记账：`supervise` 在 spawn 前追加 `#start` 最坏预占，结束后追加 `#final` 校正（实际来自 summary/costs.json，失败无证则保留最坏值）；账本只追加。
- 证据：`evidence/s2-a-r1/cp1/runs/<run-id>/`；预算账本 `evidence/s2-a-r1/cp1/budget-ledger.jsonl`。
- 2 GiB 为 RSS 采样停止阈值，不是 OS 硬限制；批次级硬闸留 CP3。
