# BE-010-R4 · 验收矩阵

**BE-010_R4_READY_FOR_REVIEW**

| 项目 | 结果 | 复核依据 |
|---|---|---|
| QA-01 恢复窗口 | PASS | 原 P1A/B/C 5/5。R4 验证确切边界及物理终态。 |
| QA-02 失败 HIDE 后 SHOW | PASS | 原 P2 通过，两条入口在持续异常及恢复后的判定符合预期。 |
| QA-03 生命周期等价 | PASS | 原 P5A 两入口均拒绝，R4 独立断言通过。 |
| 交错生命周期与物理状态 | PASS | R4 35/35，R3 对照 19/35。 |
| 原 BE-010、干净构建、Node / Cocos ESM | PASS | 原 105/105，合计 140/140，两个 ESM 消费入口通过。 |
| Gemini 额外 P4A/B/C | PASS | 3/3。 |
| BE-009、历史业务、曲线 | PASS | 246/246、807/807、6/6。 |
| R5、历史独立探针及 SAVE-T06 | PASS | R5 6/6 与 29/29，通过其他历史探针，R-A10 按批准 D02 差异记录。 |
| TypeScript 类型 | PASS | 两个类型命令退出 0。 |
| P3 已知观察 | 保留 | 同进程活体请求遇热切配置仍触发 MIGRATION_FAILED。 |
| 真实平台与延期项 | NOT_RUN | 按现行批准范围延期。 |

验证源码 `5d380120cdb4b39801c2265f0858feb801f1a508`。详细计数、命令及退出码见 [测试报告](TEST_REPORT.md)，原探针行为见 [独立探针回归](INDEPENDENT_PROBE_REGRESSION_REPORT.md)。
