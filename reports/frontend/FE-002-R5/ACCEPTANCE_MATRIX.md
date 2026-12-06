# FE-002-R5 验收矩阵

基于代码/测试提交 `86647d2b26385b28d157f30f60788d7264270f08`（BE-008 冻结基线 `90fb179b029bbe3a894118bfe2fd93d53eacec3d`）。

| 验收条目 | 要求摘要 | 实际验证结果 | 状态 | 证据路径 |
| --- | --- | --- | --- | --- |
| R5-A | 等价句柄 H1/H2（H2 先提交后 H1 重放 + H1 先提交后 H2 重放），仅一次扣款，经济/revision/nextSeq/回执一致 | 探针 32 场景 A/B/C/D/E 全部 `completed: true`（`GREEN_32_EXIT=0`）与 `R5-01` 通过；扣费仅 `300 -> 290`，bait `1`，revision `1`，nextSeq `2` | PASS | `evidence/green-32-retry-equivalent-handle.json`, `evidence/node-fe002-r5.log` |
| R5-B | 20 轮与 100 轮等价命令保留每轮句柄与信封，全部 20/20、100/100 合法重放，一次扣款，pending 有界 `1`，无句柄 `retryPendingCommand` 正常，临时句柄可 GC 回收 | 探针 33 `GREEN_33_EXIT=0`（20/20 & 100/100 句柄与信封全 `OK`，`rejectedHandleRounds=[]`，`retainedMax=1`）+ `R5-02` WeakRef GC 回收通过 | PASS | `evidence/green-33-retry-rounds.json`, `evidence/node-fe002-r5.log` |
| R5-C | 克隆/未登记句柄与信封拒绝（0 dispatch）、不同信封不合并且撤销旧句柄、跨实例/跨代/销毁失效、历史回执不误清除、1200/3000 有界 | `R5-03` + 探针 32 场景 E + 探针 33 `same-seq-25-distinct-envelopes` + 9 项重放探针全部 PASS | PASS | `evidence/node-fe002-r5.log`, `evidence/replay-probe-9of9.json` |
| REG-01 | 保留原 114 项 Node 测试 + 新增 R5 专项 | `FE-000` `36/36`、`FE-001` `32/32`、`FE-002` `19/19`、`R1` `11/11`、`R2` `6/6`、`R3` `5/5`、`R4` `5/5` = `114/114`；R5 `3/3`；合计 `117/117` | PASS | `evidence/node-fe000.log` ～ `evidence/node-fe002-r5.log` |
| REG-02 | `typecheck`、真实正式 Web / 开发 Web 构建、正式包隔离审计 | `typecheck` exit 0；`web-mobile`（25 文件，`MainGame.scene`）与 `web-mobile-fe002-dev`（25 文件，`Fe002Dev.scene`）构建及隔离审计 `PASS` | PASS | `evidence/typecheck.log`, `evidence/build-web-*.log`, `evidence/isolation-positive.json` |
| REG-03 | FE-002 Chrome 14/14、真实玩家操作及正式入口 `PRODUCTION_UNBOUND`、BE-008 指纹 | Chrome `14/14 PASS`（14 截图，0 error）；玩家操作 `PASS`（正式阻断 + 开发购买 `350 -> 340`）；BE-008 `146/73/18e45170…` | PASS | `evidence/chrome-fe002.log`, `evidence/ui-player-ops/`, `evidence/fe002-runtime-provenance.json` |
