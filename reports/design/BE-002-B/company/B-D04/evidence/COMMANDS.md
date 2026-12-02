# B-D04 evidence — commands and exit codes (freeze archival)

工作目录：`reports/design/BE-002-B/company/B-D04/evidence`（除注明外）。
批准基线：分支 `design/be002-b-company`，HEAD `5ffcda10bc0f0f240d4b6b404fa54012297249a9`（R2 提交），开工时 `git status --porcelain` 为空。

## 1. 环境

| 项 | 值 |
|---|---|
| Node | v24.20.0（V8 13.6.233.17-node.53） |
| Python | 3.14.3（stdlib：`fractions` / `json`） |
| 平台 | win32 x64，Intel Core i5-8250U @1.60GHz（8 逻辑核） |

## 2. 复现顺序（本轮归档已重新执行 1–5）

| # | 命令 | 退出码 | 主要输出 |
|---|---|---|---|
| 1 | `python gen-vectors.py` | 0 | `vectors-in.json`：94 条有限向量（含 11 条 R 系列、3 条 accepted-limit）、8 条非有限、10 条扫描、5 条 ±0 黄金向量 |
| 2 | `python ref_lerp.py` | 0 | `ref-out.json`：精确有理插值与区间最大值 |
| 3 | `node run-lerp.ts` | 0 | `run-out.json` / `run-out.txt`，`ALL PASS: true` |
| 4 | `node fail-closed.ts` | 0 | `fail-closed-out.json` / `fail-closed-out.txt`：F01–F11、G01–G08、P01–P05，`ALL PASS: true` |
| 5 | `node --test proto-lerp.test.ts fail-closed.test.ts` | 0 | 27 tests / 27 pass / 0 fail（`test-out.txt`） |
| 6 | `node run-perf.ts` | 0（R2 时执行，本轮沿用同一产物） | `perf-out.json` / `perf-out.txt` |

`run-lerp.ts` 额外执行：P008–P017 记录值复现、R09/R10 单调与静态覆盖、accepted-limit 逐位验收、静态最大值覆盖抽样、配置孪生 `Object.is` 逐位一致、非有限输入、±0 策略、基线副本与 `semantics.ts` 原文逐字一致检查。
`fail-closed.ts` 额外执行：`requiredWorkMicro` / `checkStageWork` 原文逐字一致检查；旧接法（0）、朴素接法（Infinity）与推荐接法（WorkBound）对比；CAST/PREPARE/FIGHT 三入口与多路径聚合（顺序无关）。

## 3. 冻结统计（复跑后核对）

| 项 | 值 |
|---|---|
| 有限向量 | 94 |
| 参与 ulp 统计 | **91**（94 − 3 条 accepted-limit：R01/R03/R04） |
| 其中 query / range | 59 / 32 |
| 候选 A 失败 | 0 |
| 实测最大 ulp | 1（9 条 1 ulp，其余逐位一致） |
| 现行实现不符 | 18 / 94 |
| 低于精确参考的区间 | 1（R09r，静态 `-1` < 参考 `-0.9999999999999999`，但覆盖运行时） |
| 静态覆盖 | 32 区间 ×65 抽样点全部 `runtime ≤ staticMax` |
| 配置孪生 / ±0 | 全等 / 5-5 通过 |
| 测试 | 27 / 27 |

## 4. 结束态核验（提交前，工作区根目录执行）

| # | 命令 | 预期 |
|---|---|---|
| 7 | `git -C E:\idle-fishing-temp\be002-b-design status --porcelain=v1` | 只列出 `reports/design/BE-002-B/company/B-D04/` 下的归档文件 |
| 8 | `git -C E:\idle-fishing-temp\be002-b-design diff --name-only HEAD -- packages tests docs config apps` | 空 |
| 9 | `git -C E:\idle-fishing-temp\be002-b-design rev-parse HEAD` | `5ffcda10bc0f0f240d4b6b404fa54012297249a9`（提交前） |

结果见 [zero-mod-out.txt](zero-mod-out.txt)。

## 5. 本轮**没有**执行的命令

- 未重跑 `EVIDENCE/03-oracle` 的 4602 点 oracle；
- 未重跑 `EVIDENCE/04-probe` 的 72 条 probe（P008–P017 只读取记录值并复现）；
- 未运行 `tests/backend/be-002/**`、`tests/backend/be-001/**` 等历史测试套件；
- 未修改、未编译、未部署任何生产源码；未升级 `engineVersion`。
