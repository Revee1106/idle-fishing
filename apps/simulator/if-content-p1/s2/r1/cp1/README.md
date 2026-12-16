# IF-CONTENT-P1-SIM · S2A-R1 CP1 工具入口（REF/OBS 双域 + C06）· P1-R1 v2

本目录为 CP1 专用工具，依据 TASK-S2A-R1-CP1.md、已批准 S2A_R1_CP1_SPEC_PROPOSAL.md v0.1（@ee17b596）与 TASK-S2A-R1-CP1-P1-R1.md v1.0（AUTH-01 @17cf3de）。仅用于 R1-01/A05.b、R1-02/A03 的有限补测；不替代或重新注册原 S2A 清单，不启动 S2B。**v2 清单自身不授予执行权**：任何真实运行还需要主控放行事件与 `supervise` 预占。

## 结构

- `pair.ts`：REF（未包装 `createProductionFishingEngine`）与 OBS（实际交付 `monitor.engine`）双域运行器。每次引擎调用前快照输入状态并在调用后验证输入未被变异；`compareCallRecords` 是唯一比较器，逐字段核 permit/command/target/context/attemptId、版本解析器指纹、完整 Result（含 RNG、回执、mustCommit、baitOverflow）与读视图（含分页鱼/报告/图鉴）。调用批次按步丢弃，内存只保留单步。
- `trace.ts`：流式 JSONL 证据写入器（不保留全量行内存）与独立只读审计。身份键 = runId + side + domainKey + epoch；逐笔现金闭合、终态/attempt 唯一（同刻不同 attempt 合法）、确认区间对物理 revision 链逐笔闭合、FAILED/CONFLICT 不计收益、UNCERTAIN 冻结域、尾部未决显式报告 `complete:false`。
- `replay.ts`：逐真实结算独立纯重放。读取磁盘 trace 中的 advance 检查点与结算行，用未包装生产引擎对 `production.settleAttempt(copy(input), id, resolver)` 比对 settlement/mustCommit/baitOverflow 与前后状态哈希；不进入应用、仓库或时钟。
- `shadow.ts`：仅 E04 首个 >50 终态切片的影子校验。使用原始 production.advanceUntil + maxNodes=1 微步推进，禁止越过原切片 cursor、无进展且必须同刻合法推进，全量现金（含非结算补货）与终态同序比对；`matched=false` 是硬失败。
- `cases.ts`：E01–E06 固定动作脚本（原 C02–C05 已登记动作，seed89）。
- `c06.ts`：C06 probe 只运行一次并持久化完整 start/bite 状态、cast/context、分布与哈希；overload/legal 仅从 `probe.json` 只读重建（零推进）。流搜索为逐词连续滑窗（偏移 0..9999 最早命中），个体/捕获谓词完全走官方 individual/capture；端点 grade 用官方枚举 GIVEN 顺序、颜色 BY_ID 顺序并量化 U53。
- `run.ts`：CLI、路径安全（固定标记定位仓库根 + realpath/Git/包身份交叉校验 + 证据树与临时域越界/链接拒绝）、注册清单校验、原子预占与单次领取（`reserved.json` + `claimed.json` wx；写前校验、worker 绑定 token、直接 run 拒绝）、预算投影（域/虚拟/终态/墙钟/证据全项）、外层超时监督（无额外宽限，仅本任务 PID 树 taskkill /T /F）、失败保守入账。
- `manifest.ts`：注册清单 v2（realDomains 17、唯一新增运行键 `cp1-e01-attempt2`、旧键 `cp1-e01` 永久拒绝、历史失败绑定、逐单元精确 argv 模板与放行条件字段；codeFingerprint 覆盖 `domain.ts`、`observation.ts` 与本目录全部源码）。

## 命令

```powershell
node apps/simulator/if-content-p1/s2/r1/cp1/run.ts registration
node apps/simulator/if-content-p1/s2/r1/cp1/run.ts validate --manifest apps/simulator/if-content-p1/s2/r1/cp1/manifest.json
node apps/simulator/if-content-p1/s2/r1/cp1/run.ts supervise --case E01 --run-id cp1-e01-attempt2
node apps/simulator/if-content-p1/s2/r1/cp1/run.ts run --manifest apps/simulator/if-content-p1/s2/r1/cp1/manifest.json --case E01 --run-id cp1-e01-attempt2 --claim-token <supervisor token>
node apps/simulator/if-content-p1/s2/r1/cp1/run.ts budget
```

- 单元顺序（P2，且须逐段主控放行）：E01 (attempt2) → E02/E06 → E03/E04/E05 → C06-probe → C06-overload → C06-legal（overload/legal 依赖 probe 事实）。
- `run` 要求 `--claim-token`；token 仅由 `supervise` 写入 `reserved.json` 并传给 worker，worker 用 `claimed.json`（wx）单次领取。直接 `run`、无预占、错误 token 或重复领取都在任何游戏写入前拒绝。
- 预占即消费：unit 目录以非递归 mkdir 原子创建，任何失败/中断保留 reserved/partial 并保守入账；无自动重试，attempt-3 无授权不存在。失败无 summary 时 `supervise` 写 `failure.json` 并按最坏值（domains/virtual/terminals）追加保守账目。
- 证据目录：`reports/content/IF-CONTENT-P1-SIM/evidence/s2-a-r1/cp1/runs/<run-id>/`（obs-trace、pair-digest、summary、SHA256SUMS；supervise 另存 worker stdout/stderr 与 supervisor.json）；预算账本 `evidence/s2-a-r1/cp1/budget-ledger.jsonl`（仅追加，校正行不改原记录）。
- E01/E06 使用 E 盘独占临时三槽目录（`..\idle-fishing-sim-tmp\cp1\<run-id>`；运行前拒绝已存在的未知目录，成功后清理自身目录）。其他单元使用内存 FilePort，仍为真实 ThreeSlotSaveRepository。
- 2 GiB 为 RSS 采样停止阈值，不是操作系统硬限制；批次级硬闸留 CP3。
