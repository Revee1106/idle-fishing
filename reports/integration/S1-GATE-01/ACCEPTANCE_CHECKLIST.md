# S1-GATE-01 逐项验收清单（ACCEPTANCE_CHECKLIST）

| # | 验收项 | 结果 | 证据 |
|---:|---|---|---|
| 1 | 联合基线为固定 main `94a306f2…`，未移动 main | PASS | `INTEGRATION_REPORT.md` §1；远程引用核验 |
| 2 | 独立工作区 `E:\idle-fishing-s1-gate01`，检出前设置 autocrlf=false / longpaths=true | PASS | `INTEGRATION_REPORT.md` §7 |
| 3 | 以固定 main 建立 `integration/s1-gate01` | PASS | 分支提交链 |
| 4 | BE 最终候选以正常合并集成（非 squash/rebase/cherry-pick） | PASS | 合并提交 `734bd436…`，父 `94a306f2` + `14d2f40f` |
| 5 | FE 最终候选以正常合并集成 | PASS | 合并提交 `43267de3…`，父 `734bd436` + `85964bb6` |
| 6 | 未合并任何审核归档分支 | PASS | 归档 SHA 仅引用，未进入合并父链 |
| 7 | 后端验收源码与 BE 候选逐 blob 一致 | PASS | `INTEGRATION_REPORT.md` §4 |
| 8 | 前端验收源码与 FE 候选逐 blob 一致 | PASS | 同上 |
| 9 | 两份公共契约 blob 均为 `9339334b…`，工程定义仅一份 | PASS | `identity.txt`；§4 |
| 10 | 根配置与锁文件以验收变更为准（BE 为唯一修改方） | PASS | 相对 BE 候选 0 差异 |
| 11 | 不覆盖任一方已验收源码 | PASS | 两侧 0 交集，合并 0 冲突 |
| 12 | 不遗漏双方开发报告与证据 | PASS | `reports/backend`、`reports/frontend` 全保留 |
| 13 | 历史 v0.2 设计目录不变 | PASS | 相对 main 0 变更 |
| 14 | 新增 `docs/interfaces/21-S1第一批设计补充与技术债务.md` | PASS | 文件存在，含 DI-01～DI-07 |
| 15 | `DECISIONS.md` 追加验收登记，保留历史原文 | PASS | 追加段 S1-GATE-01 |
| 16 | `ISSUES.md` 登记 ISS-005～ISS-020，保留 ISS-001～004 | PASS | 追加段；原条目未改 |
| 17 | 正式验收登记含 BE/FE 固定代码与归档 SHA、4 轮审核/3 轮整改、30 项缺陷、未验边界 | PASS | `21` §1；`DECISIONS.md` |
| 18 | BE001-DI-01～DI-07 逐项登记 | PASS | `21` §2–§6 |
| 19 | DI-03 条件挂载点矩阵（挂载点/允许禁止谓词/阶段/32 层/1024 节点/空集合语义） | PASS | `21` §4 |
| 20 | 技术债务具备唯一编号、证据 SHA、状态、影响模块、承接与关闭条件 | PASS | `ISSUES.md` ISS-005～020 |
| 21 | ISS-007 精确反例保留且未被核销 | PASS | `ISSUES.md` ISS-007；`ISSUE_REPORT.md` §3 |
| 22 | 19 条集成工程命令全部退出 0 | PASS | `TEST_REPORT.md` §1 |
| 23 | BE-001 137/137；S0 后端 82/82 | PASS | 日志 07/08/09、10 |
| 24 | FE-001 Node 32/32；Chrome 11/11 | PASS | 日志 12、15 |
| 25 | S0 前端 Node 36/36；Chrome 40/40 | PASS | 日志 16、17 |
| 26 | 微信静态审计 10/10（不宣称真机） | PASS | 日志 18、19 |
| 27 | 客户端类型检查 0 错误 | PASS | 日志 14 |
| 28 | 公共契约 172 声明消费通过 | PASS | 日志 09（消费者类型检查） |
| 29 | BE 联合回归 16/16 + 33/33 + 34/34 + 26/26 + 12/12 | PASS | 日志 20–23 |
| 30 | FE 联合回归 10/10 + 3/3 + 1/1 + 7/7 + 8/8 = 29/29 | PASS | 日志 24–28 |
| 31 | 已知精确反例保持未解决真实状态 | PASS | 34/34 样本不含 ISS-007 值；未修改实现 |
| 32 | 未伪造后端 ApplicationApi，未新增 Mock 冒充联调 | PASS | 仅受控 API/既有测试替身 |
| 33 | 未提前实现游戏规则引擎或正式玩法界面 | PASS | 源码差异仅来自 BE/FE 已验收提交 |
| 34 | 证据清单逐项 SHA-256 | PASS | `EVIDENCE_MANIFEST.sha256` |
| 35 | 失败/重试日志独立保存，未覆盖历史证据 | PASS | `evidence/logs/`；历史目录未改 |
| 36 | 联合分支与固定候选指向同一最终 SHA | PASS | 见最终交付 |
| 37 | 未创建正式阶段标签、未启动 BE-002/FE-002、未清理历史工作区 | PASS | 远程引用核验 |
