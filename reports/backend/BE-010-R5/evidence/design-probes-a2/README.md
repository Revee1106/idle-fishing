# R5-A2 审计补充红测（NEW_DESIGN_PROBE）

- 证据类别：`NEW_DESIGN_PROBE`（**不是** `GEMINI_ORIGINAL_PROBE`）
- 固定 R4 SHA：`1f45ee0294db8131a9160644ef4409f6498b8119`（独立工作树 `E:/idle-fishing-r5a2-r4`）
- 运行命令：`node --test design-probes-a2.test.ts`
- 退出码：`1`；`3 tests / 0 pass / 3 fail`
- 原始日志：`design-probes-a2.log`；机器可读：`design-probes-a2.summary.json`

## 用例与观测

| 用例 | 目的 | 实测（R4） | 结论 |
|---|---|---|---|
| `DP-A2-AUDIT02` | 正式冷启动配置升级 + 最终报告提交中 HIDE + 旧配置活体 `SHOWING` 广告 | `initOk=false`、`runState=ERROR`、`persistence=FROZEN/MIGRATION_FAILED`、`version` 仍为旧配置、`adStatus=SHOWING`、`cursorMs=1700000001000`、`wallMs=1700000001500` | `R5-AUDIT-02` 为真实缺陷：缺少 `!foreground` 门控的 `upgradeSaveConfiguration` 把未完成广告带入迁移，触发 `MIGRATION_FAILED` 冻结，并直接违背“旧配置补算→广告收尾→迁移”的冻结顺序 |
| `DP-A2-AUDIT03` | 自定义 `SaveRepository` 同进程 `recoverSave`（冻结 +65s）后新广告 | `adCreatedAt=1700000000000`、`expiresAt=1700000060000`、`now=1700000066100`、`lagMs=66100`、`AD_EXPIRED` | `R5-AUDIT-03` 为真实缺陷：`adoptLoaded()` 无条件 `resetWorldAnchor()`，自定义端口路径不执行 `restoreForeground`，65s 单调时间被永久丢弃 |
| `DP-A2-AUDIT04` | 报告窗口 HIDE 造成孤立后台 + 后台登记回调 + 65s 后 SHOW | `adCreatedAt=1700000003000`、`expiresAt=1700000063000`、`now=1700000068100`、`lagMs=65100`、`receiptWall=1700000003000`、`cursorMs=1700000003000`、`AD_EXPIRED` | `R5-AUDIT-04` 为真实缺陷（`!offline` 分支）：`concludeAdsOnRecovery` 已把游标推进到回调时刻，随后 `resetWorldAnchor(mono)` 用并发结论前的旧采样绑定新游标，广告证据却被 `resumeAdTime` 投影到当前 wall，同刻出现两套坐标 |

复跑命令与固定环境的构建步骤见 `../gemini-r4-original/reproduction/REPRODUCTION_REPORT.md` 的“固定 R4 工作树构建”一节。第二次独立执行的失败集合与关键数字一致（`design-probes-a2.run2.log`）。本目录中的测试文件为 A2 新增设计级红测，不替代任何原始独立探针。
