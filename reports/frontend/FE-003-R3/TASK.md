# FE-003-R3 — 最终冻结门禁定点收口

## 0. 正式裁决

FE-003 FINAL 独立审核已完成。

审核方原裁决：

`FE-003_INDEPENDENT_REVIEW_PASS`

项目负责人已复核完整独立审核报告、九项观察、实际源码及 OBS-04 原始探针。

当前项目负责人裁决：

`FE-003_FINAL_GATE_REWORK_REQUIRED`

本轮仅授权两个定点收口事项：

- R3-01 / FE003-FINAL-QA-01（P2）：最终构建产物可信来源闭环。
- R3-02 / FE003-FINAL-OBS-06：开发持久化入口 RecoveryOwner 与正式入口语义一致性验证，确认缺陷后最小修复。

原 R1-01～06、R2-01～04 十项问题保持关闭，不重新实施。

其余七项观察保持延期，不纳入 R3。

## 1. 固定基线与工作区

开发工作区：

`E:\idle-fishing-frontend`

分支：

`dev/fe-003`

固定整改起点：

`20f2e3746c14973dadb683ce8ee088670b2f3055`

独立审核归档分支：

`archive/fe-003-final-review-20261207`

固定审核归档 SHA：

`512f0f668af44583cada73cdbccfd70b05f81dfb`

受保护基线：

- main：`6115f52e95866e577ac1424a8be8d8ab74c34253`
- BE-008：`90fb179b029bbe3a894118bfe2fd93d53eacec3d`
- BE-009 冻结源码：`03c64fc6e1057c9cee8c813450d1b43b447384f4`
- BE-009 冻结归档：`f152de61fd5a4adeba14991e5dc3489d92eb0105`
- FE-002 冻结源码：`66b702425a41a7cd64be2f7a09eac131fb845e39`
- FE-002 冻结归档：`3a3d2a5ba2d3515b6b8845607a2a33bda38cedd6`
- BE-010-R5-A1：`67b5e2821b1a6d8425407ef4b905cbf9025bced4`

BE-010 后端线可能继续正常推进，本轮不得写入或干预。

首先核实本地及实际远端状态。

将本任务原文保存至：

`reports/frontend/FE-003-R3/TASK.md`

单独提交并正常推送后再实施整改。

## 2. 独立审核证据读取

从固定归档 SHA 只读获取：

`reports/frontend/FE-003-FINAL-REVIEW/`

重点读取：

- REVIEW_REPORT.md
- ISSUE_LIST.md
- DEFECT_CLOSURE_VERIFICATION.md
- RUNTIME_PROVENANCE_REVIEW.md
- BUILD_ISOLATION_REVIEW.md
- CONTROLLER_LIFECYCLE_REVIEW.md
- INDEPENDENT_PROBE_REPORT.md
- ACCEPTANCE_CHECKLIST.md
- DEFERRED_ITEMS.md
- MODEL_HANDOFF_RECORD.md
- probes/obs04-artifact-provenance.ps1
- evidence/obs04/
- OBS-05 相关探针及证据。

完整归档共 230 文件，原始证据摘要 221 项。

不得将独立审核归档分支合并进生产开发分支。

不得改写原报告、原探针、原日志或原独立裁决。

## 3. R3-01：最终构建产物可信来源闭环

### 3.1 已确认边界

当前：

- sync-be009-runtime 已核实冻结源码、构建输入、packages/dist、runtime-dist 及冻结指纹。
- build-cocos 已具备清理旧输出、干净同步、隔离 staging 和结构审计。
- audit-build-isolation 能够计算最终包体摘要并检查禁止内容。

但尚未建立最终包体与可信构建记录之间的强制关联。

原 OBS-04 B2 将复制件中的 `save_slot_` 修改为 `save_slotX_` 后仍通过结构隔离审计。

注意：

原探针修改的是外部构建复制件。

`--strict-cache` 本身验证的是同步缓存，不是最终包体审计。

不得将这两点误描述为正常干净构建已经产生错误运行时。

### 3.2 强制整改目标

建立最小、明确、可重现的最终产物完整性验证机制。

可信构建记录至少能够关联：

- 实际前端候选 SHA 及相关工作区构建输入。
- BE-009 冻结源码 SHA。
- BE-009 冻结运行时指纹。
- 实际构建配置。
- 目标平台及构建目标。
- Node、TypeScript、Cocos 工具链。
- 实际 staging 运行时来源。
- 最终构建产物逐文件路径、大小及 SHA-256。
- 整体包体摘要。
- 构建与验证结果。

记录必须来自成功执行的可信构建过程。

不得提供一种对任意既有包体重新计算摘要、写出新记录后即可冒充可信构建的路径。

正式产物后续验证时必须实际重算包体摘要，并与对应可信构建记录比对。

记录缺失、目标不匹配、来源不匹配、文件变化、旧产物与新构建记录不匹配时，不得报告最终产物可信。

构建失败时不得遗留可被误用的成功记录。

### 3.3 信任边界

必须明确区分：

1. 冻结运行时同步缓存验证。
2. 构建结构隔离验证。
3. 最终产物完整性及构建来源验证。

可以保留现有结构审计的独立用途，但输出不得将仅结构审计通过冒充最终产物可信。

对于历史 `--build-root` 自定义审计场景，必须保留原负向门禁与检查范围。

历史候选无新式可信构建记录时，仍须能够执行历史结构审计，不得仅因缺新记录而掩盖原禁止内容泄漏。

如需增加完整来源验证模式，应明确其适用条件及可信记录来源。

不能仅在包体头部写入 BE-009 指纹并将其视为完整校验。

不能把源文件摘要与 Cocos 转换后的 JavaScript 摘要直接比较。

不要求引入数字签名、密钥基础设施、网络签名服务或复杂供应链框架。

本轮防范的是构建错误、陈旧产物、错误关联及构建完成后的内容变化。

对包体和可信记录同时被恶意篡改的更高威胁模型，如实登记能力边界，不得宣称已经解决任意恶意篡改。

### 3.4 必须红绿验证

在独立临时克隆中验证：

1. 正常干净构建及最终产物验证。
2. 最终包体内嵌运行时内容变化，但所有正式符号仍保留。
3. 最终产物文件缺失、增加或被替换。
4. 使用旧构建产物与新构建记录。
5. 使用不同构建目标的记录。
6. 当前构建来源与记录不一致。
7. 可信构建记录缺失或损坏。
8. 构建失败后不存在可误用的成功记录。
9. 重新执行合法干净构建后恢复通过。
10. 历史 1d7e7e8 候选仍因实际禁止内容泄漏而负向审计失败。

至少实际复现原 OBS-04 的 B2 场景。

同时新增当前正式构建目录及新完整验证门禁的正负对照。

所有产物变更实验只能在独立测试工作区或隔离复制件中执行。

保留现有 --strict-cache 职责及全部 R2-02 负向门禁，不要求其承担不属于它的最终包体验证职责。

## 4. R3-02：开发入口 RecoveryOwner 语义

涉及：

`apps/game-client/assets/scripts/testing/Fe003DevBootEntry.ts`

当前：

`recoveryOwner: { isDestroyed: () => this.destroyedFlag }`

核实实际 dev 入口的 primary 与 secondary controller 生命周期。

重点验证：

- 控制器销毁而场景组件仍存活。
- 控制器等待锁时销毁。
- recoverSave 扫描结束、首次持久化 mutation 前销毁。
- 首次 mutation 后销毁。
- 一个 secondary controller 销毁不影响其他存活控制器。

必须使用实际 dev 装配路径验证，不能只构造一个独立的模拟 RecoveryOwner。

如确认现有绑定未正确覆盖控制器销毁语义，允许进行最小整改。

每个 RecoveryOwner 必须绑定其对应控制器，而不是共享错误的全局控制器引用。

不得修改 BE-009 RecoveryOwner 契约，不得将其取消语义扩展到 initialize、普通 commit、delete 或 startNewGame。

验收：

- 写前取消返回 CANCELLED_DESTROYED。
- mutationStarted=false。
- 零文件写入、零删除。
- 磁盘快照不变。
- 写后进入合法安全收尾。
- 销毁后零迟到 UI 更新。
- 其他控制器不受影响。
- 同域新实例接管及后续 BUY 正确。
- 正式入口行为不回归。

如未能复现实际语义缺陷，应提供完整源码依据及运行证据，提交项目负责人裁决，不为凑整改数量进行无意义重构。

## 5. 保留延期事项

以下不纳入 R3：

- O-2：历史测试路径及执行顺序。
- O-3：read 首次建库口径。
- O-4：超时文案。
- O-5：探针默认清理时间。
- O-7：微信 spike-pack。
- O-8：FormalAppController 体积。
- O-9：BUSY 错误码语义。

ISS-005、微信可靠锁、微信 L5/L6、真实广告 SDK、IF-012 继续保持原开放或阻塞状态。

禁止顺手修改。

## 6. 回归门禁

必须完成：

### 6.1 构建及来源验证

- 原六个 Cocos 构建目标。
- 原四目标隔离审计。
- 新增完整产物来源门禁。
- 原 R2-02 六项测试。
- 原 R1-01 运行时来源测试。
- --build。
- --strict-cache。
- typecheck:cocos。

BE-009 冻结运行时指纹保持：

- 160 文件。
- 80 mjs。
- 80 d.mts。

combinedManifestSha256：

`3353d7f4859fb780b06ecfa5082b434722ce42558b71e53ea7e2f4675173e0c9`

contractsDistIndexDtsSha256：

`cfa162f62ee73fe429cb97a256ccf1b9c38a73dc08140822ef54c39abc928781`

### 6.2 前端及生命周期

- 原 142 项前端 Node 回归。
- FE-003 Chrome 持久化 25 项。
- R1 Chrome 7 项。
- R2-01 Chrome 10 项。
- OBS-05 原独立生命周期探针。
- R3-02 新增实际 dev 入口验证。
- 微信静态审计。
- 正式 MainGame 缺 ISS-005 时零建库、零写入。

### 6.3 历史负向控制

保留 1d7e7e8 实际负向隔离门禁。

原 fe-002-r2 6/6 必须通过。

不覆盖已有历史候选目录。

### 6.4 未受影响范围

后端 packages、契约、配置及后端测试必须保持零差异。

无需重复执行整轮独立后端源码审核。

原独立审核的 1059 项后端回归可作为未改变冻结后端基线的既有证据。

如实际修改影响后端运行时消费或历史依赖行为，应补充相应回归。

## 7. 交付文档

归档至：

`reports/frontend/FE-003-R3/`

至少包括：

- TASK.md
- IMPLEMENTATION_REPORT.md
- BUILD_ARTIFACT_TRUST_MODEL.md
- ARTIFACT_PROVENANCE_REPORT.md
- DEV_RECOVERY_OWNER_REPORT.md
- ISSUE_CLOSURE_MATRIX.md
- ACCEPTANCE_MATRIX.md
- TEST_REPORT.md
- DEFERRED_ITEMS.md
- PROGRESS.md
- EVIDENCE_MANIFEST.md
- evidence/
- SHA256SUMS.txt 或等价逐文件摘要清单。

必须说明新增验证机制的实际信任边界，不夸大完整性保障能力。

分别归档原始红测、绿测、实际构建记录、最终包体清单及原始运行日志。

## 8. 保护范围及停止条件

禁止：

- 修改后端源码。
- 修改公共契约。
- 修改正式配置。
- 修改冻结设计原文。
- 修改 BE-009 三槽协议。
- 修改历史测试断言来规避失败。
- 改写独立审核证据。
- 接入 BE-010。
- 扩大至其他七项观察。
- 合并 main。
- 创建冻结 tag。
- 启动 FE-004、WX-SPIKE、IF-012。

最终状态选择：

- FE-003_R3_READY_FOR_REVIEW
- FE-003_R3_REWORK_REQUIRED
- FE-003_R3_BLOCKED
- FE-003_R3_DESIGN_BLOCKED

提交并正常推送 dev/fe-003。

报告任务书 SHA、最终候选 SHA、实际远端 SHA、受保护差异、两项整改结果、红绿证据及回归结果。

完成后停止，等待项目负责人预审和定点独立复审。

不得自行宣布 FINAL_PASS。



## 9. 2026-12-09 项目负责人授权：R3 独立审核

- **事件 ID**：`FE-003-R3-REVIEW-AUTH-01`
- **事件类型**：项目负责人授权 / 独立审核启动授权（角色任命尚未完成）。
- **授权时间**：2026-12-09（Asia/Taipei；具体时分 UNKNOWN）。
- **授权依据**：项目负责人在本对话明确指示：“确认并授权 BE-010 F07-R3 与 FE-003 R3 两项独立审核并行”。
- **任务/范围**：FE-003-R3；仅对固定 R3 代码候选、授权整改 R3-01/R3-02、验收证据和延期/阻塞边界进行独立只读审核。
- **固定代码候选**：`c27b7ae0f41a05e489c2cb3e11e893fcc99d32e3`。
- **报告/证据 HEAD**：`6bed67c72c7339028f9b0573643baf9e36d41878`；候选后报告/证据提交未改变代码候选。
- **规范分支及授权时基线**：`dev/fe-003 @ 6bed67c72c7339028f9b0573643baf9e36d41878`。
- **任务书**：本文件原始任务书 Blob `5d6a8ce2b72c2045cc5eb6598fe8738c92c60d53`；实施报告 Blob `2c335756a63b6efad79ac53d3572fd361763f38e`；问题矩阵 Blob `0cdd4e31d95e0efb356c4d68ad7bc2407b105312`。
- **允许事项**：只读检查固定代码候选、报告、构建来源记录、证据及相关冻结契约；在独立克隆/隔离环境运行非破坏性审核；形成独立审核报告和证据。
- **禁止事项**：修改候选实现、测试断言、公共契约、正式配置、BE-009 冻结协议或历史审核证据；扩大七项延期观察范围；启动 FE-004/WX-SPIKE/IF-012；整改；宣布 FINAL_PASS；冻结；合并 main；创建 tag。
- **拟定审核报告路径**：`reports/frontend/FE-003-R3/INDEPENDENT_REVIEW_REPORT.md`（由后续正式任命的审核者按授权产出）。
- **R3 实现者**：Gemini Neon High（依据 main `DECISION_LEDGER.md` 的 DL-MOD-003；该模型不得审核自己的候选）。
- **审核者任命**：UNASSIGNED；本次负责人授权确认审核范围与并行安排，但未在本消息中指定审核模型。
- **实际审核模型/实例/会话**：UNKNOWN；待负责人直接任命及实际平台选型核验。
- **模型额度快照**：UNKNOWN。
- **项目主控/归档责任**：GPT-6.2（当前会话；实际平台子档位及额度 UNKNOWN），仅负责本授权事件归档与基线核验，不参与本轮独立审核结论。
- **独立性处置**：Gemini Neon High 排除；正式审核者须由负责人明确指定，并确认未参与 R3 实现或候选修改。
- **已完成工作**：只读恢复、代码候选与报告 HEAD 区分、审核范围及历史边界定位；尚未执行审核。
- **未完成工作**：审核者正式任命、实际平台选型核验、额度记录、审核报告。
- **当次交接确认**：负责人已确认本轮审核授权；“从最后核验 SHA 至接手不存在未同步撤销/缩权/角色变更及关键决定，未同步事项 NONE”的明确声明尚未取得，待补充。
- **当前状态**：`AUTHORIZED_PENDING_REVIEWER_APPOINTMENT`；审核 `NOT_STARTED`。本授权不构成 FE-004、最终裁决、冻结或合并授权。
