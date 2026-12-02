# B-D05 运行环境、命令与退出码记录

## 1. 运行环境

- 工作区：`E:\idle-fishing-temp\be002-b-design`
- 分支：`design/be002-b-company`
- 起点父提交：`c10341664dafc9c774ba401a436b2a630651689d`（与 `origin/design/be002-b-company` 一致）
- 参照基线：`main = 6115f52e95866e577ac1424a8be8d8ab74c34253`；`origin/dev/be-002 = 01c2951f259b54b0ee0fa1e2794adf059932f9a2`（本地无 `dev/be-002`）
- Node.js：`v24.20.0`（V8 `13.6.233.17-node.41`）
- Python：`3.14.3`（`mpmath 1.3.0`，Windows MSVC CRT libm）
- 操作系统：Windows x64

## 2. 已执行命令与退出码

| # | 目的 | 命令（workdir: `E:\idle-fishing-temp\be002-b-design`） | 产出文件 | 退出码 |
|---|---|---|---|---|
| 1 | 开工前分支、HEAD 与远端基线核验 | `git rev-parse --abbrev-ref HEAD; git rev-parse HEAD; git rev-parse origin/design/be002-b-company; git rev-parse main; git show-ref; git status --short` | 见 `zero-mod-out.txt` | `0` |
| 2 | 运行 B-D05 Node/V8 主实验（专项一～五、状态构造、首抽穷举、$2^{128}-1$ 周期验证、生成跨运行时向量包与 V8 基线） | `node reports/design/BE-002-B/company/B-D05/evidence/run-experiments.ts` | `v8-experiments-out.json`, `cross-runtime-vectors.json`, `cross-runtime-v8-out.json` | `0` |
| 3 | 运行独立 Python/mpmath 参考验证（dps=100 + `iv` 区间算术 + `Fraction` + CPython/MSVC libm 比对 + Python 独立 GF(2) 周期机检） | `python reports/design/BE-002-B/company/B-D05/evidence/ref_exact.py` | `ref-exact-out.json` | `0` |
| 4 | 运行 B-D05 自动化验收测试套件（16 项） | `node --test reports/design/BE-002-B/company/B-D05/evidence/b-d05.test.ts` | `test-out.txt`（16/16 PASS） | `0` |
| 5 | 生成零生产修改与源码哈希一致性证明 | `git status --porcelain; git diff --stat; Get-FileHash`（对照 `EVIDENCE/02-source-identity.txt`） | `zero-mod-out.txt` | `0` |

## 3. 未执行项（遵守禁止边界或无实测环境）

| 项 | 状态 | 说明 |
|---|---|---|
| 重跑 4602 点 `oracle.py` / 72 条 `probe-current.ts` | `SKIPPED (按任务禁止)` | 直接只读复用 `EVIDENCE/03-oracle/oracle-points.json` 与 `EVIDENCE/04-probe/probe-out.json` |
| 重跑 `be001` / `be002` 历史测试套件 | `SKIPPED (按任务禁止)` | 零生产/测试修改，按任务 §13 禁止重跑历史套件 |
| Cocos Creator Web 运行 `cross-runtime-vectors.json` | `NOT_RUN` | 当前设计环境无 Cocos/浏览器真机运行环境 |
| 微信小游戏 Android 真机运行 `cross-runtime-vectors.json` | `NOT_RUN` | 当前设计环境无微信真机，留待 BE-002 最终跨运行时验收 |
| 微信小游戏 iOS（JSC）真机运行 `cross-runtime-vectors.json` | `NOT_RUN` | 当前设计环境无 iOS 真机，留待 BE-002 最终跨运行时验收 |
