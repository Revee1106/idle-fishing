# BE-009 开发与验证记录

工作区 `E:\idle-fishing-backend`，任务分支 `dev/be-009`，冻结父基线 `90fb179b029bbe3a894118bfe2fd93d53eacec3d`。GitHub ref API 对冻结分支返回同一 SHA，对新分支返回 404。工作树在任务开始前干净。基线 `npm run verify:be008` 日志见 [baseline-verify-be008.txt](evidence/baseline-verify-be008.txt)。

Windows NT 10.0.19045.0、PowerShell 7.6.9、Node 24.20.0、npm 11.4.2、TypeScript 5.9.3、Git 2.50.1.windows.1。配置数值、正式内容、设计文档、公共契约、前端历史实现和历史测试均未修改。

- `game-application` 提供三槽仓库、存档结构与一致性校验、独占端口、配置装载和迁移、历史裁剪，以及组装入口 `createPersistentGameApplication`。
- 持久化组装使用锁内确认的世代。存量 `createGameApplication` 的端口注入保留 BE-008 的消费兼容性，历史验证继续走其原有注入。BE-009 的真实文件验收从正式组装入口进入，节点和结算仍来自生产引擎。
- `game-core` 导出已有合法边界、结算资产检查、世界规则引用和裁剪原语。升版奖励通过既有成就奖励队列，仅检查新增成就和可持久验证的条件。
- `tests/backend/be-009` 的 Node 文件适配拥有独立入口，使用真实临时目录。测试子进程用于真实退出重开验证，无平台代码进入应用包。

交付状态、逐项验收和待裁决内容见 [验收矩阵](ACCEPTANCE_MATRIX.md) 和 [问题报告](ISSUE_REPORT.md)。
