# B-D05 运行环境、命令与退出码记录（R1 + 冻结归档）

## 1. 运行环境

- 工作区：`E:\idle-fishing-temp\be002-b-design`
- 分支：`design/be002-b-company`
- 冻结批准基线：`f00cd24772de50af464e07f1ed306927df5b2b1d`（R1 提交，与 `origin/design/be002-b-company` 一致）
- 参照基线：`main = 6115f52e95866e577ac1424a8be8d8ab74c34253`；`origin/dev/be-002 = 01c2951f259b54b0ee0fa1e2794adf059932f9a2`（本地无 `dev/be-002`）
- Node.js：`v24.20.0`（V8 `13.6.233.17-node.53`）
- Python：`3.14.3`（`mpmath 1.3.0`，Windows MSVC CRT libm）
- 独立审核参照环境：Node.js `v22.16.0`（S01/S02 审核数据来源）
- 操作系统：Windows x64

## 2. 冻结归档阶段执行的命令与退出码

| # | 目的 | 命令（workdir: `E:\idle-fishing-temp\be002-b-design`） | 产出 | 退出码 |
|---|---|---|---|---|
| 1 | 生成 12 条 `alpha=1` 黄金向量（U53 位模式自校验） | `python reports/design/BE-002-B/company/B-D05/evidence/gen-golden-vectors.py` | `golden-vectors-in.json` | `0` |
| 2 | 独立精确参考（Python 整数，不依赖 BigInt）生成黄金期望 | `python reports/design/BE-002-B/company/B-D05/evidence/ref_golden.py` | `golden-exact-out.json` | `0` |
| 3 | 方案 C 对独立精确参考逐条验收 | `node reports/design/BE-002-B/company/B-D05/evidence/run-goldens.ts` | `golden-out.json`、`golden-out.txt`（12/12） | `0` |
| 4 | 从既有向量包重建 v2 跨运行时报告（不重跑基准） | `node reports/design/BE-002-B/company/B-D05/evidence/run-cross-runtime.ts` | `cross-runtime-v8-out.json`、`cross-runtime-out.txt`（摘要 `907e22c4`） | `0` |
| 5 | B-D05 自动化验收测试（24 项，含新增 T6-01～T6-05） | `node --test reports/design/BE-002-B/company/B-D05/evidence/b-d05.test.ts` | `test-out.txt`（24/24 PASS） | `0` |
| 6 | 零生产修改与源码哈希一致性证明 | `git status --porcelain; git diff --name-only HEAD -- packages tests docs config apps` | `zero-mod-out.txt` | `0` |

## 3. R1 阶段已执行、本轮未重跑的命令

| # | 命令 | 说明 |
|---|---|---|
| A | `node .../evidence/run-experiments.ts` | R1 主实验（S01/S02/S02b、方案 A/B/C、2 000 000 次性能、58 条向量包、V8 基线）。本轮**不重跑**：向量包未变，重跑会扰动已记录的基准时序；仅用 `run-cross-runtime.ts` 刷新报告，并同步 `v8-experiments-out.json` 中的摘要指针（`36da5459` → `907e22c4`）。 |
| B | `python .../evidence/ref_exact.py` | R1 高精度参考（dps=100 + `iv` + `Fraction` + GF(2) 周期机检）。其输入与统计口径未变，本轮不重跑。 |

## 4. 未执行项（遵守禁止边界或无实测环境）

| 项 | 状态 | 说明 |
|---|---|---|
| 重跑 4602 点 `oracle.py` / 72 条 `probe-current.ts` | `SKIPPED (按任务禁止)` | 直接只读复用历史 `EVIDENCE` |
| 重跑 `be001` / `be002` 历史测试套件 | `SKIPPED (按任务禁止)` | 零生产/测试修改 |
| B-D01～B-D04 任何文件 | `UNTOUCHED` | 冻结边界 |
| Cocos Creator Web / 微信 Android / 微信 iOS（JSC）真机运行 | `NOT_RUN` | 设计环境无实机；列入 FREEZE.md §8 生产门禁 |
| 扩大 xoshiro128** 周期 / 种子空间 / 有限时长可达性研究 | `SKIPPED (按冻结指令禁止)` | 保持既有证明与 draw #1 口径 |
