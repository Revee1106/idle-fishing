# B-D05 运行环境、命令与退出码记录（R1）

## 1. 运行环境

- 工作区：`E:\idle-fishing-temp\be002-b-design`
- 分支：`design/be002-b-company`
- R1 起点父提交：`4db4009d0345e2f805c771b7df2e1d75205e7bbe`（初版提交，与 `origin/design/be002-b-company` 一致；原起点 `c10341664dafc9c774ba401a436b2a630651689d`）
- 参照基线：`main = 6115f52e95866e577ac1424a8be8d8ab74c34253`；`origin/dev/be-002 = 01c2951f259b54b0ee0fa1e2794adf059932f9a2`（本地无 `dev/be-002`）
- Node.js：`v24.20.0`（V8 `13.6.233.17-node.53`）
- Python：`3.14.3`（`mpmath 1.3.0`，Windows MSVC CRT libm）
- 独立审核参照环境：Node.js `v22.16.0`（S01/S02 审核数据来源）
- 操作系统：Windows x64

## 2. 已执行命令与退出码

| # | 目的 | 命令（workdir: `E:\idle-fishing-temp\be002-b-design`） | 产出文件 | 退出码 |
|---|---|---|---|---|
| 1 | R1 基线核验与 S01/S02 Node 24 复现 | `git rev-parse --abbrev-ref HEAD; git rev-parse HEAD; git rev-parse origin/design/be002-b-company; git status --short` + Node 24 S01/S02 复现脚本 | 见 `zero-mod-out.txt` | `0` |
| 2 | 运行 B-D05 R1 Node/V8 主实验（含 S01/S02/S02b、方案 A/B/C、200 万次性能压测、58 条跨运行时向量包与 V8 基线） | `node reports/design/BE-002-B/company/B-D05/evidence/run-experiments.ts` | `v8-experiments-out.json`, `cross-runtime-vectors.json`, `cross-runtime-v8-out.json` | `0` |
| 3 | 运行独立 Python/mpmath 参考验证（dps=100 + `iv` + `Fraction` + S01/S02/S02b 复核 + 52 条抽样向量 `powBits`/`rawIndex`/`clampedIndex` 分离比对 + Python 独立 GF(2) 周期机检） | `python reports/design/BE-002-B/company/B-D05/evidence/ref_exact.py` | `ref-exact-out.json` | `0` |
| 4 | 运行 B-D05 R1 自动化验收测试套件（19 项，含 S01/S02/S02b、方案 C、比较器结构/缺失/重复/raw-vs-clamped 测试） | `node --test reports/design/BE-002-B/company/B-D05/evidence/b-d05.test.ts` | `test-out.txt`（19/19 PASS） | `0` |
| 5 | 生成 R1 零生产修改与源码哈希一致性证明 | `git status --porcelain; git diff --stat; Get-FileHash` | `zero-mod-out.txt` | `0` |

## 3. 未执行项（遵守禁止边界或无实测环境）

| 项 | 状态 | 说明 |
|---|---|---|
| 重跑 4602 点 `oracle.py` / 72 条 `probe-current.ts` | `SKIPPED (按任务禁止)` | 直接只读复用历史 `EVIDENCE` |
| 重跑 `be001` / `be002` 历史测试套件 | `SKIPPED (按任务禁止)` | 零生产/测试修改 |
| 扩大 xoshiro128** 周期或种子空间（含 draw #2）穷举 | `SKIPPED (按审核指令禁止)` | 保持初版周期证明并限定 draw #1 口径 |
| Cocos Creator Web / 微信 Android / 微信 iOS（JSC）真机运行 `cross-runtime-vectors.json` | `NOT_RUN` | 当前设计环境无实机，留待 BE-002 最终跨运行时验收 |
