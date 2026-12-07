# BE-010-R4 · 测试报告

- 源码验证提交为 `5d380120cdb4b39801c2265f0858feb801f1a508`。三个独立快照分别执行广告门禁、历史早期套件和历史后期套件，来自同一提交。
- Windows、Node v24.20.0、npm 11.4.2。完整命令与退出码见 [门禁记录](evidence/green/exits.txt)。
- BE-010 清理构建确认四个 workspace 的 dist 均不存在。原有 105 项与 R4 的 35 项合计 140/140，Node 与 Cocos ESM 加载脚本分别通过。
- [R3 同一 35 项](evidence/red/r4-time-evidence-same-final-suite.log) 为 19/35（exit 1），R4 为 35/35（exit 0）。差异包含两种最终报表恢复、失败 HIDE、入口等价、交错通知和自定义存档时钟。
- 历史业务回归 807/807，曲线一致性另有 6/6。

| 门禁 | 退出码 | 结果 | 原始日志 |
|---|---:|---|---|
| 干净构建与 BE-010 原专项＋R4 | 0 | 140/140 | [verify-be010-clean](evidence/green/verify-be010-clean.log) |
| R4 专项（独立执行） | 0 | 35/35 | [r4-time-evidence](evidence/green/r4-time-evidence.log) |
| Gemini P1A/B/C | 0 | 5/5 | [probe-synthetic-recovery-window.test](evidence/green/probe-synthetic-recovery-window.test.log) |
| Gemini P2/P3 | 1 | 1/2（P3 既有观察） | [probe-anchor-gaps.test](evidence/green/probe-anchor-gaps.test.log) |
| Gemini P5A（对照输出） | 0 | 1/1 | [probe-direct-hide-asymmetry.test](evidence/green/probe-direct-hide-asymmetry.test.log) |
| Gemini P4A/B/C | 0 | 3/3 | [probe-additional-checks.test](evidence/green/probe-additional-checks.test.log) |
| BE-009 正式回归 | 0 | 246/246 | [verify-be009](evidence/green/verify-be009.log) |
| verify 含 BE-000 | 0 | 82/82 | [verify](evidence/green/verify.log) |
| BE-001 | 0 | 199/199 | [verify-be001](evidence/green/verify-be001.log) |
| BE-002 | 0 | 155/155 | [verify-be002](evidence/green/verify-be002.log) |
| BE-003 | 0 | 40/40 | [verify-be003](evidence/green/verify-be003.log) |
| BE-004 | 0 | 64/64 | [verify-be004](evidence/green/verify-be004.log) |
| BE-005 | 0 | 25/25 | [verify-be005](evidence/green/verify-be005.log) |
| BE-006 | 0 | 45/45 | [verify-be006](evidence/green/verify-be006.log) |
| BE-007 | 0 | 60/60 | [verify-be007](evidence/green/verify-be007.log) |
| BE-008 | 0 | 137/137 | [verify-be008](evidence/green/verify-be008.log) |
| 曲线一致性 | 0 | 6/6 | [curve-consistency](evidence/green/curve-consistency.log) |
| R5 高水位探针 | 0 | 1/1 | [historical-d04-watermark.test](evidence/green/historical-d04-watermark.test.log) |
| R5 pending 与分配探针 | 0 | 5/5 | [historical-pending-and-allocations.test](evidence/green/historical-pending-and-allocations.test.log) |
| R5 保留矩阵 | 0 | 29/29 | [r5-retention-matrix](evidence/green/r5-retention-matrix.log) |
| 历史 R4 探针 | 0 | 9/9 | [historical-retention-and-d04.test](evidence/green/historical-retention-and-d04.test.log) |
| 历史 R3 探针 | 0 | 3/3 | [historical-independent-boundaries.test](evidence/green/historical-independent-boundaries.test.log) |
| 历史 R2 探针 | 0 | 16/16 | [historical-independent-r2-boundaries.test](evidence/green/historical-independent-r2-boundaries.test.log) |
| 容量 2 | 0 | 2/2 | [historical-capacity2-independent.test](evidence/green/historical-capacity2-independent.test.log) |
| 业务流水 | 0 | 2/2 | [historical-business-ledger.test](evidence/green/historical-business-ledger.test.log) |
| 真实 R1 旧档 | 0 | 1/1 | [historical-real-r1-save.test](evidence/green/historical-real-r1-save.test.log) |
| 历史原 19 项 | 1 | 18/19（仅 R-A10） | [historical-independent-original-on-r2.test](evidence/green/historical-independent-original-on-r2.test.log) |
| D02 正式语义 | 0 | 9/9 | [d02](evidence/green/d02.log) |
| SAVE-T06 与 CLOCK-T02 | 0 | 2/2 | [save-t06](evidence/green/save-t06.log) |
| 主工程 typecheck | 0 | PASS | [typecheck](evidence/green/typecheck.log) |
| Cocos typecheck | 0 | PASS | [typecheck-cocos](evidence/green/typecheck-cocos.log) |
| BE-010 V8 覆盖运行 | 0 | 140/140 | [coverage-be010](evidence/green/coverage-be010.log) |

V8 文件覆盖（行、分支、函数）

~~~text
ℹ    ad-time.ts                           | 100.00 |    88.10 |  100.00 |
ℹ    application.ts                       |  80.06 |    65.29 |   94.12 |
~~~

P3 是审核已识别的热切配置守卫，原脚本 exit 1。历史 R-A10 维持现行 D02 裁决，其原断言及 exit 1 保留。

## 整改过程中的失败

- 最初 R4 组合 24/26。GOLD 两项使用了日配额断言，改为冻结规则要求的逐报告领取标记和 AD 流水，未改原独立探针。
- 首次清理构建因收窄探针既有内部证据类型而退出 2，恢复类型兼容后重跑。
- 中间代码候选全量 BE-010 为 135/139，4 项自定义存档端口回归。已恢复有证据时的新请求兼容，并补测历史游标不可代入。针对 ad-flow 和 R4 的验证 50/50，最终完整验证见上表。
- R1 准备初次缺少工作区构建产物。按 contracts、config、core、application 顺序构建后，真实旧档探针通过。原过程见 [R1 构建](evidence/attempts/r1-build.log)。
- npm 镜像审计端点 404，使用 npm 官方 registry 后返回 0 项漏洞。

平台延期门禁维持 NOT_RUN，范围见 [问题报告](ISSUE_REPORT.md)。
