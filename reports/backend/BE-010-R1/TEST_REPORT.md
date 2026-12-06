# BE-010-R1 · 测试报告

- 环境：Windows 10，Node.js v24.22.1。
- 证据：`evidence/`（本轮日志）；原 BE-010 原始日志已按 SHA256SUMS 校验并强制归档。

## 1. 本轮结果

| 命令 | 结果 | 日志 |
|---|---|---|
| `npm run verify:be010`（冷构建 + 全量专项 + ESM） | **36/36** + Node/Cocos ESM PASS | `evidence/verify-be010.log` |
| `npm run verify:be009` | **246/246** + ESM PASS | `evidence/verify-be009.log` |
| `npm run verify:be008` | **137/137** | `evidence/verify-be008.log` |
| `npm run verify:be006` | **45/45** | `evidence/verify-be006.log` |
| `npm run verify` | **82/82** | `evidence/verify.log` |
| `verify:be001/002/003/004/005/007` | exit 0 | `evidence/verify-be00*.log` |
| 曲线一致性 | **6/6** | `evidence/curve-consistency.log` |
| `typecheck` / `typecheck:cocos` | PASS | `evidence/typecheck*.log` |

历史业务合计 807 保持（脚本 exit 0，计数未变）；未改写历史结果。

## 2. 新增 R1 专项

- `r1-lifecycle.test.ts` 9 项：队列外启动、重放、同步结果/异常、看门狗期限/优先级、expiresAt 边界、墙钟回拨、后台补算一次发奖。
- `r1-invariants.test.ts` 1 项：锁/替换/COMPLETED 降级/配额。
- `ad-flow.test.ts` 新增：跨日发起日、容量 1、成就金币/XP/鱼饵级联 + AD 流水裁剪。

## 3. 未执行

真实微信 SDK、真机、24h 性能、平台清除：`NOT_RUN`。故障注入与版本切换专项见 `ISSUE_REPORT.md`。
