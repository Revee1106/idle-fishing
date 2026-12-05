# FE-002-R4 验收矩阵

基于代码/测试提交 `4d07b233c5c4682488b9ba719947f500fe31be6e`（BE-008 冻结基线 `90fb179b029bbe3a894118bfe2fd93d53eacec3d`）。

| 验收条目 | 要求摘要 | 实际验证结果 | 状态 | 证据路径 |
| --- | --- | --- | --- | --- |
| R4-01-A | 复用原 20 轮同 seq `SAVE_UNCERTAIN` 独立复现红绿 | RED：`1..20` 线性增长失败（exit 1）→ GREEN：`cycle 0..19` 恒为 `retained=1, pending=1`（exit 0） | PASS | `evidence/red-01-retry-boundaries.json` / `evidence/green-01-retry-boundaries.json` |
| R4-01-B | 同逻辑命令 20 轮与延长 100 轮有界性 + 一次扣款/库存/revision/nextSeq/dispatch | `R4-01-01`（20 轮）与 `R4-01-02`（100 轮）`maxRetained=1`，WeakRef 回收，一次扣款，库存 `+1`，revision/nextSeq 精确 | PASS | `evidence/node-fe002-r4.log` |
| R4-01-C | 同 `seq` 不同规范信封不错误合并且保持有界 | `R4-01-03`（25 个不同 `quantity` + final B）：`retained=1`，旧 A 句柄 `STALE_COMMAND`（0 dispatch），最终重试仅执行 B | PASS | `evidence/node-fe002-r4.log` |
| R4-01-D | 无外部句柄引用时 `retryPendingCommand` 安全重试、历史回执与 BUSY/NOT_RUNNING 不误清除、跨世代撤销 | `retry-boundaries-review` 6/6 + `R4-01-01..04` + `R3` 5/5 + `replay-probe` 9/9 + `1200/3000 max=1` 全通过 | PASS | `evidence/green-01-retry-boundaries.json`, `evidence/node-fe002-r3.log`, `evidence/replay-probe-9of9.json`, `evidence/retry-extra-1200-3000.json` |
| R4-02-A | 合法目标缺失配置：先校验目标/输出路径，再失效旧包；构建非零且独立审计失败；原 11 项故障与兄弟目标保留 | RED：`previousOutputExists=true, audit=0` → GREEN：`exit=2, previousOutputExists=false, stageExists=false, siblingIntact=true, audit=1`；12/12 故障及 `R4-02-01` 通过 | PASS | `evidence/red-02-config-missing-result.json`, `evidence/green-02-config-missing-result.json`, `evidence/green-02-failure-boundaries.json`, `evidence/node-fe002-r4.log` |
| REG-01 | 保留原 109 项 Node 测试 + R4 专项 | FE-000 `36/36`、FE-001 `32/32`、FE-002 `19/19`、R1 `11/11`、R2 `6/6`、R3 `5/5` = `109/109`，R4 `5/5`，总计 `114/114` | PASS | `evidence/node-fe000.log` ～ `evidence/node-fe002-r4.log` |
| REG-02 | 独立干净 worktree 冷启动 `typecheck` 与连续构建 | `E:\fe-r4-cold`（`4d07b23`）`npm ci`、冷 `typecheck`（exit 0，Cocos 3.8.8 声明）、`dev -> web -> wechat` 构建与隔离审计全部 PASS 并已清理 | PASS | `evidence/cold-typecheck.log`, `evidence/cold-build-*.log`, `evidence/cold-isolation.log` |
| REG-03 | 五目标构建与正式包隔离 / 负向审计 / BE-008 指纹 | `web-mobile`（25 文件）、`dev`（25 文件）、`wechatgame`（37 文件）、`s0`、`fe001-dev` 全部成功；隔离正/负向通过；BE-008 `146/73/18e45170…` | PASS | `evidence/build-*.log`, `evidence/isolation-*.json`, `evidence/fe002-runtime-provenance.json` |
| REG-04 | 浏览器与微信关联回归（真实鼠标/玩家操作/历史 Web/微信静态） | FE-002 Chrome `14/14`、A->B->C 真实鼠标 `PASS`、玩家操作 `PASS`、S0 Web `40/40`、FE-001 Web `11/11`、微信静态 `8/8`、内置 `10/10` | PASS | `evidence/chrome-fe002.log`, `evidence/ui-p1-03/`, `evidence/ui-player-ops/`, `evidence/s0-web-40of40.log`, `evidence/fe001-web-11of11.log`, `evidence/wechat-*.log` |
