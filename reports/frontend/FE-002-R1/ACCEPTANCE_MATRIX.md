# FE-002-R1 验收矩阵（ACCEPTANCE_MATRIX）

| 验收域 | 要求编号 | 验证层级 | 实测结果 | 证据路径 |
| --- | --- | --- | --- | --- |
| P1-01 构建隔离 | 正式 `web-mobile` 零 dev/mock/fault/S0 模块与标记 | 正式构建产物审计 | **PASS**（25 文件，2,518,397 B，0 违规模块/标记/spike 资产） | `evidence/green/green-build-isolation-audit.json` |
| P1-01 构建隔离 | 正式 `wechatgame` 零 dev/mock/fault/S0 主包模块与标记 | 正式构建产物审计 + 微信静态 8+10 | **PASS**（37 文件，2,449,871 B，内置 10/10 + 静态 8/8 + 隔离全过） | `evidence/green/green-build-isolation-audit.json`、`evidence/green/green-wechat-static-audit.json` |
| P1-01 构建隔离 | 连续构建顺序（先 dev 后 formal）无测试模块残留 | 顺序构建实测 | **PASS**（`web-mobile-fe002-dev` -> `web-mobile` -> `wechatgame` 全部 PASS） | `evidence/logs/08-build-isolation-positive.log` |
| P1-01 构建隔离 | 审计脚本负向自验（旧候选必须失败） | 负向构建审计 | **PASS**（对旧候选检出 18 模块 / 26 标记并退出码 `1`） | `evidence/green/negative-old-candidate-audit.json`、`evidence/logs/09-build-isolation-negative.log` |
| P1-01 构建隔离 | 正式入口无正式配置/存档保持 `PRODUCTION_UNBOUND` | Chrome 真实浏览器 | **PASS**（4 条阻断原因可见，零 `__FE002_DEV_HARNESS__`） | `evidence/green/ui-player-ops/01-formal-production-unbound.png` |
| P1-01 构建隔离 | 开发包 `web-mobile-fe002-dev` 原 14 项 E2E + 真实玩家点击 | 桥接 E2E + 真实按钮 UI | **PASS**（原 14/14 PASS；真实点击起钓/结算/停钓/切商店/买饵 PASS） | `evidence/green/fe002-web-e2e/web-e2e-report.json`、`evidence/green/ui-player-ops/real-ui-player-ops.json` |
| P1-02 命令重放 | 同世代已提交/不确定回执幂等重放不重复扣款 | 真实 BE-008 应用层 E2E | **PASS**（`R1-02-01`、`R1-02-02`） | `evidence/logs/06-fe002-r1-11.log` |
| P1-02 命令重放 | 跨世代（seq/rev 恰好相同、金币与库存均充足）拒绝且 0 dispatch | 真实 BE-008 应用层 E2E | **PASS**（`R1-02-03 & R1-02-04`：金币保持 `300`，0 dispatch） | `evidence/logs/06-fe002-r1-11.log` |
| P1-02 命令重放 | 未知来源、克隆重包、篡改快照、跨控制器/跨应用拒绝 | 真实 BE-008 + 控制器测试 | **PASS**（`R1-02-05`、`R1-02-06`、`R1-02-07`） | `evidence/logs/06-fe002-r1-11.log` |
| P1-02 命令重放 | 冻结状态、同步通知状态/身份漂移、删档/销毁迟到回执隔离 | 真实 BE-008 + 受控端口 | **PASS**（`R1-02-08 & 09`、`R1-02-10`） | `evidence/logs/06-fe002-r1-11.log` |
| P1-03 漂移重确认 | 漂移 A->B->C 更新权威预览与 UI，不先走失败 STANDARD，手动确认恢复 | 真实 BE-008 + Chrome 真实按钮 | **PASS**（`R1-03-01..05` + `green-corrupt-drift-ui.json` + 3 张截图） | `evidence/green/ui-corrupt-drift/green-corrupt-drift-ui.json` |
| P1-03 漂移重确认 | 不可确认预览阻断、权威预览不一致不误开、非损坏冻结隔离、销毁/删档失效 | 真实 BE-008 + 受控端口 | **PASS**（`R1-03-06 & 07`、`R1-03-08`） | `evidence/logs/06-fe002-r1-11.log` |
| 历史回归 | FE-000（36）、FE-001（32）、FE-002（19）、微信内置（10）、微信静态（8）、Web E2E（14）、TS、BE-008 产物 | 多层级回归 | **PASS**（全部零减少、零失败） | `evidence/logs/` |
| 后续门禁 | 微信 DevTools / Android / iOS 真机；BE-009；BE-010；ISS-005 | 真机 / 后续联调 | **NOT_RUN / BLOCKED** | `ISSUE_REPORT.md` |
