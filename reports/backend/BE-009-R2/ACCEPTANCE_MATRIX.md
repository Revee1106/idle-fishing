# BE-009-R2 验收矩阵

- 整改起点：`7dbb21b13ec333242cce7400554e3ebe568b568b`
- 环境：Windows 10 x64、Node v24.22.1、TypeScript 5.9.3
- 专项入口：`npm run verify:be009`；原始日志见 [evidence/](evidence/)

## 1. 原审核审计项

| 审计项 | 原结论 | 当前结论 | 证据 |
|---|---|---|---|
| AUDIT-01 Git/范围 | PASS，交付观察 | PASS；新增 R2 提交流程与干净克隆证据 | `evidence/exit-codes.txt`、CLEAN_BUILD_REPORT |
| AUDIT-02 三槽协议 | PASS（Node） | PASS；未改变协议 | verify:be009 |
| AUDIT-03 提交与真实恢复 | PASS + Q02 | PASS；Q02 由 D03 关闭 | D03-T01～07 |
| AUDIT-04 锁与世代 | PASS（进程内/同管理器） | PASS；范围声明不变 | verify:be009 |
| AUDIT-05 删除 | FAIL（FR-001） | **PASS**：锁内最终有效期门禁 | DELETE-AUTH-T01～08 |
| AUDIT-06 受控恢复 | FAIL（FR-003/005） | **PASS**：同扫描诊断与失败原因区分 | DIAG-T01/T02/T04/T05 |
| AUDIT-07 时钟/离线 | FAIL（FR-004） | **PASS**：可信恢复路径后才做时钟门禁 | DIAG-T03、R-A07 |
| AUDIT-08 报告 | PASS + 口径观察 | **PASS**：C01-T02 口径修正 + 真实子进程 | C01-T02/T02b |
| AUDIT-09 版本迁移 | PASS | PASS；档案/关联迁移保持 | ARCHIVE-T10、D02-T07 |
| AUDIT-10 档案 | FAIL（FR-002/007、D02） | **PASS**：相邻事务不变量、真实文件三态、D02 | ARCHIVE-INV-T01～06、ARCHIVE-T08、D02-T01～09 |
| AUDIT-11 Schema/事务 | FAIL（FR-002/006） | **PASS**：档案不变量 + 流水连续 | ARCHIVE-INV、LEDGER-T01/T02 |
| AUDIT-12 测试真实性 | 观察 | **PASS**：新增真实子进程/文件证据，19 探针逐项登记 | TEST_REPORT、review-probes-r2.log |

## 2. 本轮 P1/P2/P3

| 项 | 验收要点 | 状态 |
|---|---|---|
| BE009-FR-001 | 无锁等待、等待/读取跨期、等于/超过截止、非法/回拨、墓碑跨期、READY/FROZEN、C04 边界；拒绝时零墓碑/零清理/字节不变/不 DELETED/不续期 | PASS |
| BE009-FR-002 | 五种原始非法候选、D02/UNKNOWN/永久引用、pending 恢复；合法出售/报告裁剪/迁移/检查点/整代删除 | PASS |
| BE009-FR-003 | A→B→C、rev2 漂移后 floor/backup/preview 同一扫描；证据不足显示空值 | PASS |
| BE009-FR-004 | 无关世代冲突不得返回 CLOCK_ERROR；自有可信候选仍严格门禁 | PASS |
| BE009-FR-005 | 无预览 → NO_VALID_SAVE；失效/跨实例/伪造/已消费 → CONCURRENT；零写入 | PASS |
| BE009-FR-006 | 相邻余额连续、末笔等于金币；同毫秒稳定后缀；非法候选写入前拒绝 | PASS |
| BE009-FR-007 | 真实 Node 文件三态；已售普通档案无其他引用 | PASS |
| BE009-FR-008 | 原用例口径修正 + 真实子进程退出 77 | PASS |
| BE009-FR-009 | 干净克隆 npm ci 后四条通用命令通过；Node/Cocos 消费一致 | PASS |
| BE-009-D02 | 事件/成就/级联特殊竿；重复/普通/无捕获；两字段三态；公开投影；真实文件/版本/重放 | PASS |
| BE-009-D03 | 仅清标失败可跨刷新恢复；缺失/损坏/冲突/时钟仍拒绝；检查点故障安全 | PASS |

## 3. 既有门禁保持

| 项 | 状态 |
|---|---|
| BE-009 原 69 项专项（含 C01～C04、SAVE-T06 真实进程离线恢复） | PASS（R2 后共 116/116） |
| 历史回归 813 项 | PASS |
| 曲线一致性 6 项 | PASS |
| Node/Cocos ESM dist 消费 | PASS |
| 浏览器真实多标签页 / 微信工具/真机/文件/锁 | NOT_RUN |
| 真实广告 SDK | BLOCKED |
| 目标平台数据清除及用户指引 | NOT_RUN（发布前门禁） |
| 真机内存 / 发行 24h 性能 | NOT_RUN |
| C04 无可信身份 | ACCEPTED_BOUNDARY |
| H04/H05 | 留 BE-010 |
| H06 / ISS-006/007/008/009 | 原范围/原状态 |

## 4. 锁范围说明

`openNodeStore` 的锁只覆盖同一 Node 进程内按目录的串行；Worker 测试共享同一 Web Locks 管理器。不得描述为跨独立进程互斥或真实浏览器多标签页通过。
