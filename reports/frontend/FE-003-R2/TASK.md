# FE-003-R2 — 定点整改与剩余验收门禁收口

## 0. 正式裁决

项目负责人已完成 FE-003-R1 交付预审。

候选：

`6126fa4e5e46d48151bc882d400a826d678f4a7c`

裁决：

**`FE-003_R1_REWORK_REQUIRED`**

本轮仅存在 1 项 P1、1 项 P2 与 2 项验收覆盖缺口。不推翻 FE-003 主体架构，不重新实施 R1，不扩大业务范围。

R1-03、R1-04 已获得交付预审认可，保留实现并执行回归，不主动重构。

## 1. 工作区与固定基线

- 工作区：`E:\idle-fishing-frontend`
- 分支：`dev/fe-003`
- R2 整改起点：`6126fa4e5e46d48151bc882d400a826d678f4a7c`
- BE-009 正式冻结代码：`03c64fc6e1057c9cee8c813450d1b43b447384f4`
- BE-009 冻结归档：`f152de61fd5a4adeba14991e5dc3489d92eb0105`
- FE-002 正式冻结代码：`66b702425a41a7cd64be2f7a09eac131fb845e39`
- FE-002 冻结归档：`3a3d2a5ba2d3515b6b8845607a2a33bda38cedd6`
- BE-008 历史基线：`90fb179b029bbe3a894118bfe2fd93d53eacec3d`
- main：`6115f52e95866e577ac1424a8be8d8ab74c34253`

BE-010 开发线已有新的独立交付，不属于本任务。禁止接入或修改 BE-010。

实施前首先将本任务完整原文保存至：

`reports/frontend/FE-003-R2/TASK.md`

单独提交并正常推送任务书，再开始实际整改。后续代码提交与任务书提交分离。

## 2. R2-01 / NEW-01（P1）：IndexedDB 探针数据库隔离

涉及：

`apps/game-client/assets/scripts/platform/WebIndexedDbFilePort.ts`

### 2.1 缺陷

`probeAvailability({mode:'VERIFY_READ_WRITE', probeDatabaseName: ...})` 当前仅拒绝正式数据库及当前 FilePort 自身数据库。

其他合法格式的数据库名称仍可被打开、写入，随后执行 `deleteDatabase()`。

例如 `idle_fishing_fs_v1` 或其他已有开发存档数据库，在满足 ObjectStore 条件时存在被探针删除的风险。

此外，删除请求没有等待真实完成，且创建数据库后仍报告 `createdDatabase: false`。

### 2.2 强制整改

- 默认 NO_CREATE 行为保持零建库、零写入。
- VERIFY_READ_WRITE 必须使用内部生成、专用隔离、具备唯一性的临时探针数据库。
- 不允许调用者指定任意已有业务数据库作为读写探针目标。
- 如果保留可指定名称能力，必须有严格专用命名约束及已存在目标拒绝机制，不能仅维护两个名称的黑名单。
- 只能清理由本次探针明确建立并拥有的临时数据库。
- 不得删除未知、预先存在或其他并发探针拥有的数据库。
- 必须等待 deleteDatabase 的实际完成，正确处置 error、blocked 及迟到结果。
- 不允许将异步删除失败报告为成功清理。
- createdDatabase、wroteData 等字段必须反映实际副作用。
- 不得以伪造能力结果掩盖清理失败。
- 不得改变正式存档命名空间或 BE-009 存档协议。

### 2.3 必验红绿场景

真实 Chrome IndexedDB 环境，使用隔离测试 profile：

1. 预置 S0 遗留数据库并写入哨兵数据，尝试将其指定为探针目标。
2. 预置 FE-003 开发数据库，尝试从其他 FilePort 指向该库。
3. 尝试指向正式生产数据库。
4. 尝试指向当前 FilePort 自身数据库。
5. 已存在同名临时探针数据库。
6. 两个并发 VERIFY_READ_WRITE 探针。
7. 正常探针创建、写入、关闭及确认删除。
8. 删除被阻塞或发生错误，报告不得冒充成功。
9. 默认 NO_CREATE 对不存在和已存在数据库的副作用核查。
10. 所有已有业务数据库、ObjectStore、哨兵数据及存档文件内容保持不变。

必须先在 R1 原候选上真实复现有效反例，记录红测，再执行绿测。

严禁操作用户真实浏览器 profile 或真实个人存档。

## 3. R2-02 / NEW-02（P2）：运行时可信来源闭环补强

保持 R1-01 主体设计。

当前正式构建强制干净重编的行为不得削弱。

问题：缓存摘要与产物之间相互一致，不足以单独证明产物确实来源于冻结 BE-009。

已验证 BE-009 运行时基准：

- 文件数 160
- mjs 模块 80
- combinedManifestSha256：
  `3353d7f4859fb780b06ecfa5082b434722ce42558b71e53ea7e2f4675173e0c9`
- contractsDistIndexDtsSha256：
  `cfa162f62ee73fe429cb97a256ccf1b9c38a73dc08140822ef54c39abc928781`

### 3.1 整改约束

- 使用独立可信的冻结运行时指纹作为当前固定 BE-009 运行时的额外验证依据。
- 缓存内自报摘要不得成为唯一信任依据。
- 对同步模块数量、声明配对、完整运行时摘要和契约声明摘要执行强制核验。
- 构建隔离审计必须核验实际输入、产物与来源清单之间的关系，不能只比较清单中的自报字段。
- 明确 Node.js、TypeScript 和其他影响构建的实际工具链信息。
- 若不同受支持环境确实产生合理的非逐字节差异，应报告设计方，不得自动接受任意摘要或自行更新冻结指纹。
- 保留正常可信缓存复用能力及全部失败清理机制。
- 不引入新的公共业务契约，不修改冻结后端源码。

### 3.2 新增测试

在独立干净克隆中验证：

1. 修改合法命名的 mjs，并同步重算缓存条目及整体摘要。
2. 同时修改 provenance 使其与伪造缓存一致。
3. 修改声明文件并联合更新缓存摘要。
4. 构建输入变化但旧清单仍自报通过。
5. 正常干净构建及合法缓存复用保持通过。
6. 无效缓存按原模式拒绝或干净重建；失败输出清理保持成立。

红测、绿测及实际摘要均归档。

## 4. R2-03 / NEW-03：补齐控制器真实销毁时序

涉及：

`tests/frontend/fe-003-r1/r1-05-destroy-lifecycle.test.ts`

原 Case 4 通过手动设置 RecoveryOwner 的 destroyed 标志，在恢复结束后才调用 ctrl.destroy()。

保留原有效仓库取消证据，并补充真实控制器销毁场景：

- 使用实际正式装配或与正式装配一致的 RecoveryOwner 绑定。
- 在恢复扫描完成、首次持久化 mutation 之前，真正调用控制器 destroy()。
- 证明返回 CANCELLED_DESTROYED。
- mutationStarted=false。
- 零写入、零删除。
- 销毁前后磁盘文件快照完全一致。
- 销毁后零通知、零旧 UI 更新。
- 同域新实例可正确接管。

不得仅以独立布尔变量代替真实控制器销毁并宣称前端生命周期通过。

保留 R1 原有全部八项时序及三槽恢复断言。

## 5. R2-04 / NEW-04：恢复 NEW-06-02 历史负向门禁

原历史套件：

`tests/frontend/fe-002-r2/fe002-r2-tests.mjs`

原 Control A 与 B 均为 5/6，原因是历史候选构建目录缺失。

本轮需恢复真实历史候选：

`1d7e7e89145a3798fce03beed9ffad5b39eb9b6c`

使用独立临时 Git 克隆、独立 npm ci、历史 BE-008 运行时及对应构建链。

不得共用当前 FE-003 的 workspace Junction、dist 或 runtime-dist。

要求：

1. 核实历史候选完整 SHA。
2. 恢复或重新生成真实 web-mobile、wechatgame 历史构建产物。
3. 保存来源指纹、构建命令、实际退出码及文件清单。
4. 恢复原 NEW-06-02 所需前置目录时，不得覆盖已有历史归档。
5. 重新执行 Control A 与 Control B 对应历史套件。
6. 验证负向审计的 FAIL 确实由历史候选禁止内容泄漏触发，不能仅因为缺少清单、目录或其他无关条件。
7. 保留原始测试断言。
8. 若确实无法恢复历史构建，完整报告实际阻断原因，不得制造替代产物、空目录或伪造 PASS。

历史报告中已经存在的旧结果必须保留。

## 6. 全量回归

继承 FE-003-R1 TASK.md 的全部验收门禁。

必须运行：

- 新增 R2 专项红绿测试。
- R1-01～R1-06 原测试完整回归。
- FE-003 原持久化专项及 Chrome E2E。
- FE-000、FE-001、FE-002、FE-002-R1～R5 历史套件。
- 独立 Control A / B 历史对照及七项原独立审核探针。
- 所有六个 Cocos 构建目标及原四目标构建隔离审计。
- Chrome 真鼠标、损坏标记漂移、FE-002、FE-001、S0 回归。
- BE-001～BE-009、verify、curve consistency。
- 微信静态产物审核及严格 TypeScript 检查。

实际测试数量、PASS、FAIL、PARTIAL、BLOCKED、NOT_RUN、退出码全部如实记录。

测试计数以实际运行结果为准，不要求为了维持历史总数而调整测试。

## 7. 范围与保护要求

禁止：

- 修改 BE-009 冻结后端源码、公共契约及正式配置。
- 修改 main 或已冻结分支。
- 修改历史报告及原审核证据。
- 接入 BE-010。
- 启动 FE-003-WX-SPIKE、FE-004、IF-012。
- 新增未经批准的产品规则。
- 使用内存锁替代微信可靠存储锁。
- 为凑齐 PASS 而弱化或删除原测试。
- 创建冻结 tag、amend、rebase、force push。

继续保留：

- ISS-005 OPEN。
- 正式入口 PRODUCTION_UNBOUND。
- 微信 L5 / L6 NOT_RUN。
- 微信可靠锁 BLOCKED。
- 真实广告 SDK NOT_RUN。
- IF-012 尚未验收。

## 8. 交付目录

`reports/frontend/FE-003-R2/`

至少包含：

- TASK.md
- IMPLEMENTATION_REPORT.md
- ISSUE_CLOSURE_MATRIX.md
- PROBE_DATABASE_ISOLATION_REPORT.md
- RUNTIME_PROVENANCE_REPORT.md
- DESTROY_LIFECYCLE_REPORT.md
- HISTORICAL_NEGATIVE_CONTROL_REPORT.md
- ACCEPTANCE_MATRIX.md
- TEST_REPORT.md
- ISSUE_REPORT.md
- PROGRESS.md
- EVIDENCE_MANIFEST.md
- 原始 evidence/ 及逐文件 SHA-256 清单

每项整改必须明确：

原始缺陷、红测、修复位置、绿测、实际证据与剩余边界。

完成后正常提交并推送 dev/fe-003，报告完整候选 SHA、实际远端 SHA、受保护范围差异、工作树状态。

## 9. 停止条件

仅当本轮两项缺陷、两项覆盖缺口及全部必验非平台门禁均完成，才允许声明：

`FE-003_R2_READY_FOR_REVIEW`

否则使用：

`FE-003_R2_REWORK_REQUIRED`

或：

`FE-003_R2_BLOCKED`

完成交付后停止，等待项目负责人预审。

不得自行宣称 FINAL_PASS 或冻结。
