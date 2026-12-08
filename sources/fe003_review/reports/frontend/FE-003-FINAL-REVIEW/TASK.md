# FE-003 — FINAL 完整独立质量验收任务（HOME）

## 0. 正式授权

当前为家庭开发电脑，工程同步已经完成。

项目负责人已正式确认：

- WORKSPACE_SYNC_READY
- FE-003_R2_PRECHECK_PASS
- HISTORICAL_CANDIDATE_READY

FE-003 最终候选：

`20f2e3746c14973dadb683ce8ee088670b2f3055`

现正式授权 DeepSeek 在独立会话中开展 FE-003 完整独立质量验收。

你在本会话中的唯一角色是 FE-003 前端独立质量审核员。

虽然你曾负责 Idle Fishing 后端开发，但未参与 FE-003 前端生产代码实现。

本轮对 BE-009 的验证仅属于冻结运行时、契约及兼容性验证，不重新开展 BE-009 后端独立审核。

本任务不是代码整改任务。

不得直接继承开发方及项目负责人已有 PASS/CLOSED 结论。

## 1. 固定候选与保护基线

远端仓库：

https://github.com/Revee1106/idle-fishing.git

审核分支：

`dev/fe-003`

固定候选：

`20f2e3746c14973dadb683ce8ee088670b2f3055`

历史候选：

- FE-003 原实施：`5c82bab6b3bcdc4a255bbf61faee8eab1b39c1ea`
- FE-003-R1：`6126fa4e5e46d48151bc882d400a826d678f4a7c`
- FE-003-R2 任务书：`bca3026227c7bb674c641c1cf950dbe8d01bd758`

受保护基线：

- main：`6115f52e95866e577ac1424a8be8d8ab74c34253`
- BE-008：`90fb179b029bbe3a894118bfe2fd93d53eacec3d`
- BE-009 冻结代码：`03c64fc6e1057c9cee8c813450d1b43b447384f4`
- BE-009 冻结归档：`f152de61fd5a4adeba14991e5dc3489d92eb0105`
- FE-002 冻结代码：`66b702425a41a7cd64be2f7a09eac131fb845e39`
- FE-002 冻结归档：`3a3d2a5ba2d3515b6b8845607a2a33bda38cedd6`
- BE-010-R4：`1f45ee0294db8131a9160644ef4409f6498b8119`

BE-010-R5-A 当前因独立审核材料缺失而阻塞。

本轮不得恢复、修改或推进后端任务。

## 2. 家庭电脑实际恢复状态

同步恢复主报告：

`E:\idle-fishing-home-sync-20261207\HOME_WORKSPACE_SYNC_REPORT.md`

最终核验日志：

`E:\idle-fishing-home-sync-20261207\logs\final-verification.log`

已确认：

- 主工程、前端、后端工作区均干净。
- 各工作区与 upstream 的 ahead/behind 均为 0。
- FE-003-R2 原始 116 项证据全部通过 SHA-256 校验。
- BE-009 冻结运行时指纹重算一致。
- 历史负向候选已存在且通过身份及产物检查。
- 现有生成产物标记为 STALE_OR_UNVERIFIED。

以上是工程恢复结论，不是本轮独立质量验收结论。

独立审核仍必须自行核实关键门禁。

## 3. 独立审核环境

优先检查现有：

`E:\idle-fishing-review-fe`

如不存在，或存在历史成果、环境污染、其他任务占用，使用全新独立克隆：

`E:\idle-fishing-review-fe003-final`

输出目录：

`E:\idle-fishing-review-output\FE-003-FINAL-REVIEW`

若该输出目录已经存在，使用带时间戳的新目录。

首先将本任务完整原文保存为输出目录中的 `TASK.md`，防止后续上下文丢失。

执行：

1. 核实 origin、完整 SHA 及工作树。
2. detached HEAD 检出固定候选。
3. 独立 npm ci。
4. 核实 workspace Junction 与符号链接均属于审核克隆内部。
5. 清理本审核环境自身的旧生成产物。
6. 使用独立 Chrome 临时测试 profile。
7. 记录 Git、Node、npm、TypeScript、Cocos、Chrome 版本。
8. 使用 Cocos Creator 3.8.8 冻结构建基线。

不得共用开发工作区的 node_modules、dist、runtime-dist、Cocos library、temp、build。

不得操作真实个人浏览器 profile 或真实玩家存档。

不得覆盖任何历史审核目录。

## 4. 权威设计及交付材料

阅读仓库实际存在的：

- FE-003 原任务书、冻结设计决议及验收矩阵。
- reports/frontend/FE-003/DESIGN_DISPOSITION.md。
- reports/frontend/FE-003-R1/ 完整报告。
- reports/frontend/FE-003-R2/ 完整报告。
- FE-002-FINAL 冻结基线、后续移交及延期事项。
- BE-009-FINAL 冻结基线、后续移交及延期事项。
- 相关公共契约和正式设计规格。

最终冻结设计优先于已明确被取代的历史方案。

如材料缺失，应登记实际缺失项，不得自行补写冻结规则。

## 5. 阶段 A：候选及证据完整性

核实：

- 实际远端 SHA。
- FE-003 原实施、R1、R2 提交链。
- R2 任务书提交仅含 TASK.md。
- BE-009 受保护路径零差异。
- FE-003 未接入 BE-010。
- 历史报告未被改写。
- R1/R2 原始证据及摘要完整性。
- 红绿测试的实际候选身份、断言及退出码。

R2 共 116 项原始证据，家庭电脑已通过摘要校验，本轮应在独立候选中再次核实。

开发方 Control B 曾记录任务书提交 `bca30262` 加工作区整改版本。

本次必须以最终候选干净 detached HEAD 执行独立验证，消除源码身份不确定性。

## 6. 阶段 B：完整生产源码审核

### B1. 冻结运行时及构建来源

检查：

- sync-be009-runtime.mjs
- be009-frozen-fingerprint.mjs
- prepare-cc-declarations
- build-cocos.mjs
- audit-build-isolation.mjs
- workspace 依赖解析
- 声明与 ESM 配对
- 缓存验证、干净重建及失败清理

冻结 BE-009 指纹：

- 文件数：160。
- mjs：80。
- d.mts：80。

combinedManifestSha256：

`3353d7f4859fb780b06ecfa5082b434722ce42558b71e53ea7e2f4675173e0c9`

contractsDistIndexDtsSha256：

`cfa162f62ee73fe429cb97a256ccf1b9c38a73dc08140822ef54c39abc928781`

核实实际构建输入、工具链、packages/dist、runtime-dist、最终 Cocos 构建产物之间的一致性。

不得自行调整冻结指纹。

### B2. 平台 FilePort

完整审核：

- WebIndexedDbFilePort。
- WeChatFsFilePort。
- PlatformTypes。

重点：

- 严格存储域及文件名校验。
- 不允许路径别名或静默修正。
- 缺失键与非法类型严格区分。
- 空字符串合法。
- IndexedDB 事务完成语义。
- 连接释放与迟到连接处理。
- 微信严格 ENOENT 语义。
- 不允许将 IO 错误解释为空存档。

### B3. IndexedDB 探针

验证：

- NO_CREATE 零建库、零写入。
- VERIFY_READ_WRITE 专用临时命名空间。
- 已存在目标拒绝。
- 本次调用的新建所有权。
- 并发探针隔离。
- 清理成功、失败、阻塞及迟到完成。
- 原有业务数据库及哨兵数据不变。
- 报告字段与实际副作用一致。

### B4. 存档、恢复与锁

验证：

- 真实 ThreeSlotSaveRepository 装配。
- Web Locks 独占机制。
- 多标签竞争。
- 实际在途事务异常关页。
- 同域新实例接管。
- 物理 revision、业务 revision、generation、epoch。
- 不重复扣款、发放资产或创建世代。
- 存档异常时不得自动覆盖真实玩家档案。

### B5. 控制器生命周期

完整审核：

- FormalAppController。
- ProductionRuntimeAssembly。
- FormalGameBootEntry。
- 相关 UI 生命周期及重试入口。

重点：

- initialize。
- recoverSave。
- delete。
- startNewGame。
- 正常命令。
- 销毁前后操作边界。
- 首次 mutation 前取消。
- mutation 后安全收尾。
- 销毁后不得继续启动业务。
- 迟到通知隔离。
- 旧重试身份及新世代隔离。

### B6. 正式与开发构建隔离

检查：

- MainGame.scene。
- 各独立开发验证场景。
- 正式入口 PRODUCTION_UNBOUND。
- ISS-005 缺失时零建库、零写入。
- 正式包不包含开发模拟服务、配置、测试工具。
- 不使用内存锁冒充微信可靠存储锁。

## 7. 阶段 C：原整改问题逐项关闭

独立核查 R1 六项：

1. 运行时真实来源。
2. IndexedDB 缺失与非法值区分。
3. 存储域、路径、微信 FilePort。
4. 真实在途事务关闭及锁移交。
5. 控制器销毁时序。
6. BE-008 与 BE-009 历史独立对照。

独立核查 R2 四项：

1. NEW-01：IndexedDB 探针误删业务库。
2. NEW-02：运行时、缓存及 provenance 联合不一致。
3. NEW-03：真实控制器首写前销毁。
4. NEW-04：历史负向候选门禁恢复。

每项均提供实际源码依据、原问题证据、独立验证结果和关闭裁决。

## 8. 阶段 D：项目负责人移交的六项独立观察

以下观察尚未认定为新缺陷，必须实际验证。

### FE003-OBS-01：真实 IndexedDB 删除阻塞

开发方 R2-01 第 8 项是在 Chrome 中注入模拟删除事件。

本轮补充真实第二连接验证：

- 在隔离测试 profile 中使用专用临时探针库。
- 使用真实第二连接保持数据库打开。
- 观察实际 deleteDatabase blocked。
- 核实阻塞期间的返回状态。
- 释放连接后检查实际数据库状态。
- 核实迟到完成不会改变此前返回的结果。
- 确认其他数据库不受影响。

异常事件注入与真实连接阻塞分别统计。

### FE003-OBS-02：同名探针并发

使用真实 Chrome 双标签及隔离测试数据。

验证：

- 两个调用指定相同合法临时名称。
- 枚举与打开之间的竞争窗口。
- 实际新建所有权。
- 已存在目标的拒绝。
- 默认唯一名称并发。
- 清理在途时另一次调用。
- 调用之间的数据及清理责任隔离。

使用真实事件 barrier，而不是仅依赖固定延迟。

### FE003-OBS-03：NO_CREATE 状态变化

验证：

- 数据库不存在。
- 数据库已存在。
- 枚举后、实际打开前状态变化。
- 数据库版本不兼容。
- 打开阻塞及迟到连接。
- ObjectStore 不符合预期。
- databases() 不可用时的报告语义。

确保不产生未经授权的建库、仓库修改和业务数据写入。

### FE003-OBS-04：最终构建产物来源

独立核实：

- 冻结源码。
- 实际构建输入。
- packages/dist。
- runtime-dist。
- provenance/cache。
- 最终 Cocos 包体。

检查合法重建、旧产物、错误来源和重新审计行为。

不能仅凭磁盘上的当前运行时指纹正确，就认定此前生成的所有构建产物均来源正确。

### FE003-OBS-05：生命周期组合

独立验证：

- 恢复等待锁时销毁。
- 首次 mutation 前后销毁。
- 同域新实例接管。
- 旧实例迟到回调。
- 旧命令重试。
- 等价 handle。
- 新世代身份。
- 后续正常 BUY。
- 销毁后的通知及业务入口隔离。

使用真实 BE-009 正式一致装配、可控事务窗口及物理存档断言。

### FE003-OBS-06：历史归档保护

历史候选目录：

`E:\idle-fishing-review-output\FE-002-R1\candidate`

家庭电脑同步阶段已确认该目录 READY。

本轮优先只读核实现有历史产物，不需要重复构建。

历史恢复脚本：

`tests/frontend/fe-003-r2/recover-r2-04-candidate.mjs`

该脚本允许已有相同 SHA 的目录继续执行。

不得直接运行它覆盖现有历史归档。

如需独立验证恢复过程，使用单独目录及独立依赖，保护原始报告、产物与证据。

## 9. 阶段 E：完整机械回归

### 前端 Node

- fe-000：36。
- fe-001：32。
- fe-002：19。
- fe-002-r1：11。
- fe-002-r2：6。
- fe-002-r3：5。
- fe-002-r4：5。
- fe-002-r5：3。
- fe-003：6。
- fe-003-r1：13。
- r2-02-provenance：6。

预期共 142 项。

### Chrome 与静态审计

- R2-01：10 项。
- R1：7 项。
- FE-003 持久化：25 项。
- FE-002 Web：14 项。
- 真鼠标操作。
- 损坏标记并发漂移。
- FE-001 Web：11 项。
- S0：40 项。
- 微信静态审计：10 项。

### Cocos 构建

独立清理并构建六个目标：

- web-mobile。
- wechatgame。
- web-mobile-fe003-dev。
- web-mobile-fe002-dev。
- web-mobile-fe001-dev。
- web-mobile-s0。

执行原四目标构建隔离审计、严格 typecheck 及 --strict-cache。

### 冻结后端兼容性回归

- verify。
- verify:be001～verify:be008。
- verify:be009。
- curve-consistency。

预期 1059 项。

全部实际数量、退出码、失败及未运行门禁如实登记。

## 10. 阶段 F：历史独立对照

### Control A

FE-002：

`66b702425a41a7cd64be2f7a09eac131fb845e39`

BE-008：

`90fb179b029bbe3a894118bfe2fd93d53eacec3d`

冻结运行时：

- 146 文件。
- 73 mjs。
- combinedManifestSha256：

`18e45170a07527915ed6707895a9c152a44c9e6f8b495bdcfee86e2853e60a0f`

- contractsDistIndexDtsSha256：

`5eca8b90997a20138ff7691839082e22d5af0f8620ec79817ddf1f2117a59ba5`

### Control B

FE-003：

`20f2e3746c14973dadb683ce8ee088670b2f3055`

BE-009：

`03c64fc6e1057c9cee8c813450d1b43b447384f4`

两条对照使用独立克隆、独立依赖和独立构建产物。

复跑原七项 FE-002-FINAL 独立探针。

完整核对历史 probe 32/33、9 项重放、20/100 轮、1200/3000 等边界。

### 历史负向候选

`1d7e7e89145a3798fce03beed9ffad5b39eb9b6c`

现有家庭电脑历史候选已经通过恢复检查。

确认 NEW-06-02 的实际负向结果来自真实禁止内容泄漏，而不是缺少目录、依赖或 provenance。

不得修改原历史断言。

## 11. 平台与发行延期

继续保留：

- ISS-005：OPEN。
- 正式入口：PRODUCTION_UNBOUND。
- 微信可靠存储锁：BLOCKED。
- 微信 L5/L6：NOT_RUN。
- 真实广告 SDK：NOT_RUN。
- FE-003-WX-SPIKE：未授权。
- IF-012：待验收。

微信 Node 模拟及静态产物验证不能冒充真实微信环境。

已批准延期项目不自动阻断 FE-003 代码验收，但必须完整移交。

FE-003 通过不等于游戏具备发行条件。

## 12. 完整审核交付

输出目录至少包含：

- TASK.md
- REVIEW_REPORT.md
- CODE_REVIEW.md
- DEFECT_CLOSURE_VERIFICATION.md
- CONTRACT_AND_DESIGN_VERIFICATION.md
- RUNTIME_PROVENANCE_REVIEW.md
- FILE_PORT_AND_STORAGE_REVIEW.md
- PERSISTENCE_AND_LOCK_REVIEW.md
- CONTROLLER_LIFECYCLE_REVIEW.md
- BUILD_ISOLATION_REVIEW.md
- HISTORICAL_CONTROL_REPORT.md
- INDEPENDENT_PROBE_REPORT.md
- TEST_VERIFICATION.md
- ACCEPTANCE_CHECKLIST.md
- DEFERRED_ITEMS.md
- EVIDENCE_MANIFEST.md
- SHA256SUMS.txt
- probes/
- evidence/

如发现新问题，额外生成 ISSUE_LIST.md 与 REWORK_PROMPT.md。

每项问题包含实际源码位置、设计依据、严重级别、复现证据、预期与实际结果及整改建议。

不因希望尽快完成而降低门禁，也不为了增加问题数量而扩大冻结设计要求。

## 13. 权限限制

本轮仅允许：

- 独立只读源码审核。
- 临时测试环境。
- 独立构建及测试。
- 新增独立验证脚本。
- 输出审核报告。

禁止：

- 修改候选生产源码。
- 修改已有测试断言。
- 自行整改。
- 修改公共契约、正式配置及冻结设计。
- 覆盖历史审核证据。
- 修改后端开发线。
- 接入 BE-010。
- 提交或推送生产分支。
- 合并 main。
- 创建冻结 tag。
- 启动 FE-004、BE-011、WX-SPIKE、IF-012。

## 14. 最终裁决

根据实际审核结果选择：

- FE-003_INDEPENDENT_REVIEW_PASS
- FE-003_INDEPENDENT_REVIEW_REWORK_REQUIRED
- FE-003_INDEPENDENT_REVIEW_BLOCKED
- FE-003_INDEPENDENT_REVIEW_DESIGN_BLOCKED

只有全部必验非平台门禁完成，原问题独立关闭，且没有新阻断缺陷，才允许 PASS。

最终报告必须说明：

1. 实际审核 SHA。
2. 独立环境。
3. 证据完整性。
4. 原问题闭环。
5. 全量回归。
6. 新增独立验证。
7. 六项预审观察处置。
8. 新发现问题。
9. 平台延期。
10. 候选零修改证据。
11. 实际审核输出目录。
12. 最终裁决。

完成后停止，等待项目负责人裁决。

独立审核 PASS 不等于自行宣布 FINAL_PASS，不得自行冻结。