# BE-010 · 测试报告

- 环境：Windows 10，Node.js v24.22.1，npm。
- 证据目录：`evidence/`（完整日志）。

## 1. 实际结果

| 套件 | 结果 | 证据 |
|---|---|---|
| BE-010 专项 | **21/21**（Phase 0 时间 5 + 应用流程 12 + 仓库/恢复/超时/冷启动 4） | `evidence/verify-be010.log` |
| BE-009 正式套件 | **246/246** + Node/Cocos ESM PASS | `evidence/verify-be009.log` |
| BE-008 | **137/137** | `evidence/verify-be008.log` |
| BE-006 | **45/45** | `evidence/verify-be006.log` |
| 主工程 `verify` | **82/82** | `evidence/verify.log` |
| BE-001/002/003/004/005/007 | 各脚本 exit 0（计数保持冻结基线） | `evidence/verify-be00*.log` |
| 曲线一致性 | **6/6** | `evidence/curve-consistency.log` |
| `typecheck` | PASS | `evidence/typecheck.log` |
| `typecheck:cocos` | PASS | `evidence/typecheck-cocos.log` |
| 公共契约 diff | 仅 AdProvider 三类型 | `evidence/contract.diff` |

> 历史业务合计保持 807（82+199+155+40+64+25+45+60+137）；未重复累加、未改写历史结果。

## 2. BE-010 覆盖

- 时间：前台锚点、后台离线、无证据、超时、锚点重建、非法/不一致。
- 应用：创建/播放一次/活动阻断（19 类）、SPEED/GOLD/BAIT/RESET 发奖、EXTENSION 公式、失败、重复通知、超时。
- 仓库/恢复：伪造 REWARDED 拒绝、精确 REWARDED 接受、COMPLETED 恢复一次发奖、真实三槽超时、冷启动 CREATED 不重播。

## 3. 未覆盖/待审核

见 `ISSUE_REPORT.md`：成就金币/鱼饵级联、流水容量 1/2/3、AD 流水裁剪、后台应用端到端、同进程 `recoverSave` 证据、版本切换专项、真机/SDK。

## 4. 平台

真实微信 SDK、真机、24h 性能、平台数据清除保持 `NOT_RUN`；受控 Fake 通过不代表真机通过。
