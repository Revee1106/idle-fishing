# B-D03 evidence — commands and exit codes

工作目录：`reports/design/BE-002-B/company/B-D03/evidence`（除注明外）。
固定起点：分支 `design/be002-b-company`，HEAD `a693b3641e94683f8da263db4638f7c368d9f854`，开工时 `git status --porcelain` 为空。

## 1. 环境

| 项 | 值 |
|---|---|
| Node | v24.20.0（V8 13.6.233.17-node.53） |
| Python | 3.14.3（stdlib：`fractions` / `json` / `struct`） |
| 平台 | win32 x64，Intel Core i5-8250U @1.60GHz（8 逻辑核） |

## 2. 复现顺序

| # | 命令 | 退出码 | 主要输出 |
|---|---|---|---|
| 1 | `python gen-vectors.py` | 0 | `vectors-in.json`，368 条向量（确定性种子 20261202） |
| 2 | `python ref_ratio.py` | 0 | `ref-out.json`，338 OK + 30 UNDERFLOW，`maxUlpFromExactNat=1` |
| 3 | `node run-ratio.ts` | 0 | `run-out.json` / `run-out.txt`，`ALL PASS: true` |
| 4 | `node --test proto-ratio.test.ts` | 0 | 8 tests / 8 pass / 0 fail（`test-out.txt`） |
| 5 | `node run-perf.ts` | 0 | `perf-out.json` / `perf-out.txt` |

`run-ratio.ts` 依次执行：候选 A/B 对独立参考的全量比对、当前生产 `ratio` 的基线统计、A/K/D 单调性网格、2^40…2^60 边界细扫、`K*D` 溢出分支切换扫描、16 条非法/门禁输入。任一检查失败即以退出码 1 结束；本次为 0。

## 3. 结束态核验（提交前，工作区根目录执行）

| # | 命令 | 预期 |
|---|---|---|
| 6 | `git -C E:\idle-fishing-temp\be002-b-design status --porcelain=v1` | 只有 `reports/design/BE-002-B/company/B-D03/` 下的未跟踪文件 |
| 7 | `git -C E:\idle-fishing-temp\be002-b-design diff --stat HEAD` | 空（无已跟踪文件改动） |
| 8 | `git -C E:\idle-fishing-temp\be002-b-design diff --name-only HEAD` | 空 |
| 9 | `git -C E:\idle-fishing-temp\be002-b-design rev-parse HEAD` | `a693b3641e94683f8da263db4638f7c368d9f854`（提交前） |

结果见 [zero-mod-out.txt](zero-mod-out.txt)。

## 4. 按任务要求**没有**执行的命令

- 未重跑 `EVIDENCE/03-oracle` 的 4602 点 oracle；
- 未重跑 `EVIDENCE/04-probe` 的 72 条 probe；
- 未运行 `tests/backend/be-002/**`、`tests/backend/be-001/**` 等历史测试套件；
- 未修改、未编译、未部署 `packages/game-core` 生产源码。
