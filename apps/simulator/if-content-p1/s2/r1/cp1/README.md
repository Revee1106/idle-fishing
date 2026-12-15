# IF-CONTENT-P1-SIM · S2A-R1 CP1 工具入口（REF/OBS 双域 + C06）

本目录为 CP1 专用工具，依据 TASK-S2A-R1-CP1.md 与已批准 S2A_R1_CP1_SPEC_PROPOSAL.md v0.1（@ee17b596）。仅用于 R1-01/A05.b、R1-02/A03 的有限补测；不替代或重新注册原 S2A 清单，不启动 S2B。

## 结构

- `pair.ts`：REF（未包装 `createProductionFishingEngine`）与 OBS（实际交付 `monitor.engine`）双域运行器；逐引擎调用比较完整 Result/GameState/回执/context/processedNodes/mustCommit，逐提交比较物理 revision 与 state hash，逐步比较读视图与仓库 load。`Solo` 为独立重放运行器（生产引擎 + 每次 settle 双跑 `production.settleAttempt(copy(input))`）。
- `trace.ts`：观察证据 JSONL 写入器与独立只读审计（确认区间、逐笔现金闭合、终态/attempt 唯一、跨域 source key 隔离）。
- `cases.ts`：E01–E06 固定动作脚本（原 C02–C05 已登记动作，seed89）。
- `c06.ts`：C06 probe/overload/legal（官方 randomApi/weightDraw/sampleWeightG/individual/capture；personal-event 前置、species/individual/capture 流偏移 0..9999 最早合法窗口；模型端点与真实终态分别报告）。
- `run.ts`：CLI、注册清单校验、单元预占、预算守卫、外层超时监督（spawnSync 超时 + 仅本任务 PID 的 taskkill /T /F）、独立重放与 E04 细片影子。
- `manifest.ts`：注册清单（含 codeFingerprint，覆盖 `domain.ts`、`observation.ts` 与本目录源码）。

## 命令

```powershell
node apps/simulator/if-content-p1/s2/r1/cp1/run.ts registration
node apps/simulator/if-content-p1/s2/r1/cp1/run.ts validate --manifest apps/simulator/if-content-p1/s2/r1/cp1/manifest.json
node apps/simulator/if-content-p1/s2/r1/cp1/run.ts supervise --case E01 --run-id cp1-e01
node apps/simulator/if-content-p1/s2/r1/cp1/run.ts run --manifest apps/simulator/if-content-p1/s2/r1/cp1/manifest.json --case E01 --run-id cp1-e01
node apps/simulator/if-content-p1/s2/r1/cp1/run.ts budget
```

- 单元顺序（P2）：E01/E02/E06 → E03/E04/E05 → C06-probe → C06-overload → C06-legal（overload/legal 依赖 probe 事实）。
- `run` 仅接受注册清单的 realpath 与固定 run-id；预占文件 `reserved.json`（wx）阻止同单元重跑。任何失败/中断均消费预算；无自动重试。
- 证据目录：`reports/content/IF-CONTENT-P1-SIM/evidence/s2-a-r1/cp1/runs/<run-id>/`（OBS trace、pair digest、summary、replay、SHA256SUMS；supervise 另存 worker stdout/stderr 与 supervisor.json）；预算账本 `evidence/s2-a-r1/cp1/budget-ledger.jsonl`。
- E01/E06 使用 E 盘独占临时三槽目录（`..\idle-fishing-sim-tmp\cp1\<run-id>`，运行后由工具自清理）；其他单元使用内存 FilePort，仍为真实 ThreeSlotSaveRepository。
- 2 GiB 为 RSS 采样停止阈值，不是操作系统硬限制；批次级硬闸留 CP3。
