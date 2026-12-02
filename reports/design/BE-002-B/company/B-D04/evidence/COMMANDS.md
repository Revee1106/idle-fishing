# B-D04 evidence — commands and exit codes

工作目录：`reports/design/BE-002-B/company/B-D04/evidence`（除注明外）。
固定起点：分支 `design/be002-b-company`，HEAD `dab33a83a779386f3641a0deeb60531136cb03c3`，开工时 `git status --porcelain` 为空。

## 1. 环境

| 项 | 值 |
|---|---|
| Node | v24.20.0（V8 13.6.233.17-node.53） |
| Python | 3.14.3（stdlib：`fractions` / `json`） |
| 平台 | win32 x64，Intel Core i5-8250U @1.60GHz（8 逻辑核） |

## 2. 复现顺序

| # | 命令 | 退出码 | 主要输出 |
|---|---|---|---|
| 1 | `python gen-vectors.py` | 0 | `vectors-in.json`：80 条有限向量、8 条非有限向量、6 条扫描 |
| 2 | `python ref_lerp.py` | 0 | `ref-out.json`：精确有理插值与区间最大值 |
| 3 | `node run-lerp.ts` | 0 | `run-out.json` / `run-out.txt`，`ALL PASS: true` |
| 4 | `node --test proto-lerp.test.ts` | 0 | 13 tests / 13 pass / 0 fail（`test-out.txt`） |
| 5 | `node run-perf.ts` | 0 | `perf-out.json` / `perf-out.txt` |

`run-lerp.ts` 依次执行：候选 A/B 对独立参考的全量比对、P008–P017 记录值复现、静态最大值覆盖性抽样、配置孪生逐位一致性、单调性扫描、非有限输入行为、以及"基线副本与 `semantics.ts` 原文逐字一致"检查。任一检查失败即以退出码 1 结束；本次为 0。

## 3. 结束态核验（提交前，工作区根目录执行）

| # | 命令 | 预期 |
|---|---|---|
| 6 | `git -C E:\idle-fishing-temp\be002-b-design status --porcelain=v1` | 只有 `reports/design/BE-002-B/company/B-D04/` 下的未跟踪文件 |
| 7 | `git -C E:\idle-fishing-temp\be002-b-design diff --stat HEAD` | 空（无已跟踪文件改动） |
| 8 | `git -C E:\idle-fishing-temp\be002-b-design diff --name-only HEAD` | 空 |
| 9 | `git -C E:\idle-fishing-temp\be002-b-design rev-parse HEAD` | `dab33a83a779386f3641a0deeb60531136cb03c3`（提交前） |

结果见 [zero-mod-out.txt](zero-mod-out.txt)。

## 4. 本轮**没有**执行的命令

- 未重跑 `EVIDENCE/03-oracle` 的 4602 点 oracle；
- 未重跑 `EVIDENCE/04-probe` 的 72 条 probe（P008–P017 只读取记录值并复现，未重跑探针）；
- 未运行 `tests/backend/be-002/**`、`tests/backend/be-001/**` 等历史测试套件；
- 未修改、未编译、未部署任何生产源码。
