# IF-CONTENT-P1-SIM · 交易契约变更前只读独立审核报告（最终可归档版 v0.3）

- **目标归档路径（由唯一代归档人 DeepSeek 4.1 Flash 1017 原样保存）**：`reports/content/IF-CONTENT-P1-SIM/TRADE_CONTRACT_PRECHANGE_INDEPENDENT_REVIEW.md`
- **审核性质**：只读静态独立审核（不修改仓库、不建枝、不改 `main`/正式契约/源码/配置/存档/UI、不运行构建/测试/模拟）
- **审核与交接时间线（Asia/Shanghai，+08:00，均按实际发生时间记录，不倒签）**：
  - 初审交付：`2026-12-17 09:01 +08`（当时仅引用 `08:41:13 +08` 归档环节的 `NONE`，未单独记录 `2623e9e9 → Gemini` 交接确认）
  - 技术与交接补正 v0.2：`2026-12-17 09:25 +08`（拆分两段交接，因 `2623e9e9 → Gemini` 负责人确认尚未填写而标记 `PENDING_OWNER_CONFIRMATION` 停等；同步完成 `NB-04/F07` 与 `BLK-05/F08` 补正）
  - 事后补充交接确认收到与终稿复核 v0.3：`2026-12-17 09:35:52 +08`（收到负责人亲笔事后补充确认 `NONE` 并再次实测远端零漂移）
- **审核结论建议**：**需要返修**（相对 v0.2 技术结论**完全维持不变**；本建议**不构成项目负责人裁决、批准、冻结或实施授权**）
- **当前交接门禁状态**：**`OWNER_CONFIRMED_POST_HOC_NONE`（已通过负责人于 `2026-12-17 09:35:52 +08` 的事后补充确认闭合；明确留痕为事后补充，不冒称开审前已确认；远端零漂移，可供唯一代归档人 1017 按授权原样归档）**

---

## 0. 修订历程索引与技术结论维持声明

| 版本 / 阶段 | 实际时间（+08） | 改动位置 | 改动要点 |
| --- | --- | --- | --- |
| **v0.1 初审** | `2026-12-17 09:01` | 全文初稿 | 完成固定两稿候选（`639b90d2`）的五组静态独审，提出 `需要返修` 建议；当时将 `08:41:13` 的 `NONE` 混作本次接手确认。 |
| **v0.2 补正** | `2026-12-17 09:25` | `§1.1`、`§3.1`、`§3.2`、`§4.3`、`§4.5.1`、`§4.5.4`、`§5`、`§6` | ① 拆分 `a87c1191 → 2623e9e9`（`08:41:13`）与 `2623e9e9 → Gemini` 两段交接，因后者未填占位而停在 `PENDING_OWNER_CONFIRMATION`；② `NB-04/F07` 补齐“显式恢复 vs 未恢复直接换区/换组”代码对照表，取消默认沿用旧 CMD04/05 语义，升格为待负责人裁决项 `DEC-03`；③ 拆分原 `BLK-05`：`F08` 移出阻断改列非阻断 `NB-08`（严格区分已批准必验/真正缺项/新增建议），`R04` 独立保留阻断 `BLK-05A`，旧脚本隔离独立保留阻断 `BLK-05B`。 |
| **v0.3 终稿（本次）** | `2026-12-17 09:35:52` | 报告头、`§0`、`§1.1`、`§5`、`§6`、尾注 | ① 如实登记负责人于 `2026-12-17 09:35:52 +08` 的事后补充确认原话（`2623e9e9 → Gemini 本次接手` 未同步事项 `NONE`，沿用已归档只读独审授权，不倒签、不写成开审前已确认）；② 再次实时只读核验远端 `main`、`dev/if-content-p1-sim`、`IF-CONTENT-P1-SIM-TRADE-PRECHANGE-REVIEW-AUTH-01` 及固定候选 `639b90d2` 两稿均零漂移；③ 解除 `PENDING_OWNER_CONFIRMATION` 归档停点，交付完整可归档终稿。 |

- **v0.2 技术结论是否维持**：**完全维持**。权限、授权范围与固定送审材料均无任何变化；五组静态技术审核事实、6 项阻断（`BLK-01`、`BLK-02`、`BLK-03`、`BLK-04`、`BLK-05A`、`BLK-05B`）、8 项非阻断（`NB-01`～`NB-08`）、3 项待负责人裁决口径（`DEC-01`、`DEC-02`、`DEC-03`）、全部 `NOT_RUN` 声明及总体建议 **`需要返修`** 均保持不变。

---

## 1. 生效条件、交接记录与审核者声明

### 1.1 生效条件、交接记录与实时远端复核

经于 **`2026-12-17 09:35 +08`（Asia/Shanghai）** 再次只读核验实际仓库 `Revee1106/idle-fishing`（注：本次确认来信笔误作 `Reeve1106/idle-fishing`，已按真实仓库 `Revee1106/idle-fishing` 核验）远端 refs、授权事件及提交对象，全部基线与固定两稿均**零漂移**：

| 核验项 | 固定依据 / `09:35 +08` 实时远端实测值 | 核验状态 / 漂移与影响判定 |
| --- | --- | --- |
| 治理 `main` HEAD | `0aa69bb6def04c666a94092d2dec12091864bca7` | 一致，**无漂移** |
| 规范分支 `dev/if-content-p1-sim` 授权前父提交 | `a87c1191c9a0d2446981108342b5bee1829e6180` | 一致（为 `2623e9e9` 单父） |
| 规范分支 `dev/if-content-p1-sim` 实时远端 HEAD | `2623e9e91a1d5d78fdfe721d761076261a618636` | 一致，**无漂移**；仅追加授权事件 `IF-CONTENT-P1-SIM-TRADE-PRECHANGE-REVIEW-AUTH-01` |
| 授权台账 `EVENTS.md` blob（`@2623e9e9`） | `1445f2b80c63314a3efd56956b0acae666aa7e2e` | 一致，**无漂移**；已确认包含 `IF-CONTENT-P1-SIM-TRADE-PRECHANGE-REVIEW-AUTH-01` 完整授权记录 |
| 固定两稿送审候选提交 | `639b90d2c141aa47937806547b2bcb0b76db4bd1` | 一致，**无漂移** |
| 候选一 `TRADE_CONTRACT_CANDIDATE_V0.1.md` blob | `109fd78914893bc1806b29b0b88024618e98b8de` | `639b90d2` 与 `2623e9e9` 逐字节一致，**无漂移** |
| 候选二 `TRADE_STAGE1_TASK.md` blob | `cd0cb91b5a3b9166d0708826b1ecc8892adce373` | `639b90d2` 与 `2623e9e9` 逐字节一致，**无漂移** |
| 设计 v0.26 C3 | `9b63bef93b4f98ebf52b9bb509753ec1779ec2c4` | 存在且可读，**无漂移** |
| CONFIG 关闭点／拟建枝父提交 | `025718fb204b07dab2bcfeeaeb6399b07c9edc16` | 存在；树指纹 `packages=353ea70dfe8d238eac5a8735228cf6f5c4c7163f`、`docs=5fd040edf969849d5e1924d0d9cc5c22a33b09ac`、`config=db11f45e5f97cb066144b345e22e91687bcdbdd9`、`apps=a82c8572d895885a742edcc3e5f88fb6fd4e17f1` |
| 可玩技术输入 | `7a634657e3d404ecef0137f70910b3de1aa7eea5` | 存在；`apps` 树与 `025718fb` 一致 |
| BE-009 冻结代码 | `03c64fc6e1057c9cee8c813450d1b43b447384f4` | 存在且可读 |
| 两份公共类型一致性（`025718fb`） | `docs/interfaces/contracts.ts` 与 `packages/contracts/src/index.ts` 均为 `15f46a5d9db188cd9b3a5764a5bec8a6902b6b0a` | 逐字节一致；`docs/interfaces/24-*.md` 编号未占用 |
| 唯一代归档写入者 | DeepSeek 4.1 Flash 1017（`IF-CONTENT-P1-SIM-TRADE-PRECHANGE-REVIEW-AUTH-01` 确认二） | 已归档并读回 |
| **交接段 A（授权归档环节）**：`a87c1191 → 2623e9e9` | 负责人于 **`2026-12-17 08:41:13 +08`** 确认未同步事项为 **`NONE`**（见 `EVENTS.md` `AUTH-01`） | 已归档读回；**仅适用于 1017 归档授权事件环节，不充当 Gemini 从 `2623e9e9` 接手的确认** |
| **交接段 B（本次独审接手）**：`2623e9e9 → Gemini 接手` | **实际收到时间：`2026-12-17 09:35:52 +08`（事后补充，不倒签，不写成开审前已确认）**；负责人原话：「`我作为负责人现确认：从 2623e9e91a1d5d78fdfe721d761076261a618636 到 Gemini 本次接手，未同步事项 NONE。沿用已归档的只读独审授权。这是事后补充，请按实际收到本消息的时间（UTC+8）记录，不倒签、不写成开审前已确认。`」 | **`OWNER_CONFIRMED_POST_HOC_NONE`（已通过事后补充闭合；初审 `09:01` 与补正 `09:25` 时缺失该确认的事实完整保留，不倒签）** |

- **是否漂移及是否影响结论**：
  - 截至 `2026-12-17 09:35 +08`，远端分支、授权事件、权限边界与固定两稿候选均**零漂移**，且负责人已亲笔事后补充确认 `2623e9e9 → Gemini 本次接手` 期间未同步事项为 `NONE`、沿用已归档只读独审授权；
  - 因此，本次事后补充确认**不影响五组技术审核事实与「需要返修」的总体审核建议**，且在完整留痕初审/补正/事后补充真实时间线的前提下，已解除 `PENDING_OWNER_CONFIRMATION` 停点，可交付唯一代归档人 1017 原样归档。

### 1.2 审核者身份双层核验、独立性与额度声明（PM-002 §2 / §4.4 / §5）

- **事前指定模型**：Gemini Neon High（负责人直接任命，见 `EVENTS.md` `IF-CONTENT-P1-SIM-TRADE-PRECHANGE-REVIEW-AUTH-01`）。
- **实际执行者模型自述与平台选型证据**：本会话平台设置变更通知明确显示 `Model Selection` 为 `Gemini 4 Neon (High)`，与事前指定模型匹配；底层推理实例标识、路由节点与会话级计费细节对当前执行者不可见，照实标 `UNKNOWN`。
- **会话标识**：`bc2b6614-f66d-43c6-bb4c-d545cc7139d6`（沿用同一原会话完成初审、v0.2 补正与本次 v0.3 交接状态闭合，无模型切换，无先序候选设计/编辑上下文）。
- **独立参与史核验**：经查阅 `EVENTS.md` 全部交易相关事件（`TRADE-ECONOMY-*`、`TRADE-SCOPE-*`、`TRADE-STAGE0-*`、`TRADE-CONTRACT-DRAFT-*`）及 `TASK.md`，本候选两稿及其前置经济/范围/阶段 0 文稿均由 ChatGPT（Codex，GPT-6）起草并归档，授权归档由 DeepSeek 4.1 Flash 1017 执行；`TASK.md` 亦记录 Gemini 此前未启动。本执行者未参与本候选的实质设计、起草、实现或改动。（注：平台级跨会话全局审计日志不可直接查询，属平台可见性边界，已结合权威台账与本会话零先序编辑史确认。）
- **额度快照**：本会话可正常完成全部只读核验、补正与终稿交付；精确剩余额度数值不可见，照实标 `UNKNOWN`（不伪造自省，不自动换模型）。
- **材料访问与只读声明**：全部审阅与复核通过只读 GitHub API 与本地只读 `git` 命令完成，未写入任何仓库文件、未执行构建/测试/模拟、未开启 Work/Codex、未连接负责人本机。

---

## 2. 已读权威来源清单

1. **治理主干（`0aa69bb6def04c666a94092d2dec12091864bca7`）**：`PROJECT_CONTEXT.md`、`AGENTS.md`、`DEVELOPMENT_STATUS.md`、`DECISIONS.md`、`ISSUES.md`、`reports/project-governance/PM-002/GOVERNANCE_PROTOCOL.md`（§1–§6，重点 §2/§4/§5）、`reports/project-governance/PM-004/POLICY.md`（重点 G1–G6）。
2. **专项与交易文稿（`dev/if-content-p1-sim` `2623e9e9` / 候选 `639b90d2`）**：`reports/content/IF-CONTENT-P1-SIM/TASK.md`、`EVENTS.md`（含交易全链条及授权事件）、`TRADE_CONTRACT_CANDIDATE_V0.1.md`、`TRADE_STAGE1_TASK.md`、`TRADE_STAGE0_V0.1.md`、`TRADE_SCOPE_V0.2.md`、`TRADE_ECONOMY_V0.1.md`。
3. **CONFIG 关闭点对照（`025718fb204b07dab2bcfeeaeb6399b07c9edc16`）**：
   - 清单与配置：`reports/content/IF-CONTENT-P1-CONFIG/CP1_MANIFEST.md`、`config/rules/if-content-p1/identity.json`、`config/rules/if-content-p1/rules.json`、`config/content/if-content-p1/content.json`、`package.json`、`tsconfig.test.json`、`tsconfig.cocos-consumer.json`。
   - 接口与公共类型：`docs/interfaces/15–23` 相关条款、`docs/interfaces/contracts.ts`、`packages/contracts/src/index.ts`。
   - 配置模块：`packages/game-config/src/manifest.ts`、`config-api.ts`、`schema.ts`、`version-resolver.ts`。
   - 核心引擎：`packages/game-core/src/engine/settle.ts`、`settlement.ts`、`settlement-assets.ts`、`advance.ts`、`start.ts`、`ownership.ts`、`commands.ts`、`stages.ts`、`state.ts`、`packages/game-core/src/models/economy.ts`。
   - 应用与三槽存储：`packages/game-application/src/application.ts`、`ports.ts`、`views.ts`、`save-format.ts`、`save-domain-lock.ts`、`save-repository.ts`、`save-validation.ts`、`save-schema.ts`、`save-migration.ts`、`save-retention.ts`。
   - 消费者与既有测试：`tests/backend/be-001/contracts-mapping.test.ts`、`contracts-consumer.mts`、`tests/backend/be-008/*`、`tests/backend/be-009/node-consumer.mts`、`cocos-consumer.mts`、`apps/game-client/assets/scripts/testing/MockApplicationApi.ts`、`apps/game-client/assets/scripts/app/FormalAppController.ts`、`tests/content/if-content-p1/config/cp2-a/cp2-a.test.mjs`、`tests/content/if-content-p1/runtime/cp2-b/helpers.ts`、`saveport.ts`、`r1/helpers-r1.ts`。
4. **BE-009 冻结与延期记录（`025718fb` 内原样归档，对应冻结代码 `03c64fc6e1057c9cee8c813450d1b43b447384f4`）**：`reports/backend/BE-009-FINAL/FROZEN_BASELINE.md`、`reports/backend/BE-009-FINAL/DEFERRED_ITEMS.md`（重点 OBS-01–OBS-05 与平台门禁 `NOT_RUN`）。

---

## 3. 审核汇总：阻断、非阻断与未证（`NOT_RUN`）清单

### 3.1 阻断事项（须在契约批准/类型映射/阶段 1 启动前返修或明确裁决）

| ID | 所属组 | PM-004 风险 | 阻断问题摘要 | 最小修正 / 澄清项 |
| --- | --- | --- | --- | --- |
| **BLK-01** | 第 4 组（事务与重放） | G2 A（资产误售） | **换档后重递旧空方案确认无法证明当前世代绑定。** 候选 §2.1 #3 声明空方案 `ACTIVATE` 必须“绑定同一世代、同槽、同版本并显式 `confirmEmpty=true`”，但 `CommandEnvelope` 与 `FilterEdit['ACTIVATE']` 均无 `saveEpoch`/世代或内容摘要字段；新档在 `seq`、`stateRevision`、`slot`、`version` 恰好相同时会直接接受旧档确认并激活全售（见 §4.4 完整反例）。 | 在 `FilterEdit['ACTIVATE']`（至少 `confirmEmpty:true` 分支或统一在 `ACTIVATE`）显式增加当前世代与内容绑定字段（如 `expectedSaveEpoch: Id` 或 `confirmBinding?: { saveEpoch: Id; generation?: Nat; bodySha256: Id }`），并写明不匹配时的拒绝码（`CONFIRM_REQUIRED` / `NOT_RUNNING`）、是否消费序号，以及 R03 分别覆盖“排队后换档”与“换档后重递旧确认”。 |
| **BLK-02** | 第 1、5 组（V1/V2 与契约映射） | G2 A（所有权/类型断裂/用途放宽） | **三处契约与用途硬缺口：** ① `ReadApi` 新增必填 `catchFilter()` 会直接破坏只读目录内 `apps/game-client/assets/scripts/testing/MockApplicationApi.ts:185` 编译，任务书 §2 未纳入所有权协调；② V2 用途规则要求“拒绝 RELEASE 和不在批准范围的用途”（即 `SIMULATOR` 也应拒绝 V2），但现有 `config-api.ts:371`、`application.ts:177`、`save-validation.ts:181` 仅判 `usage === 'RELEASE'`，且 V01 漏测 `SIMULATOR` 拒绝 V2；③ 候选新增 `ErrorCode: FILTER_VERSION_CONFLICT` 与 `CommandReply.filter` 未在 §2 类型块给出精确 diff，且未规定 V1 `checkSchemaOne` 必须禁止两者。 | ① 明确 `MockApplicationApi.ts` 的前端授权同步安排或说明阶段 1 对前端编译的协调边界（见 `DEC-01`）；② 明确写死 V2 仅允许 `DEVELOPMENT`/`AUTOMATED_TEST`、`RELEASE` 与 `SIMULATOR` 均拒绝，并在配置/应用/存档校验三层同步校验 `(version, usage, enabledFeatures)`，V01 补 `SIMULATOR` 拒绝反例；③ 补全 `ErrorCode`、`GameConfig['inventory']`（无 `InventoryRules` 导出名）、`GameState`/`Attempt`/`CommandReply`/`ReadApi` 精确增量表，并规定 V1 Schema 严禁 V2 字段与错误码。 |
| **BLK-03** | 第 1 组（V1/V2 物理隔离与三槽恢复） | G2 A（存档串域/破坏旧档/BE-009 回归） | **生产层缺少物理路径/键别名重叠检测载体 + BE-009 OBS-02/D04 与混合版本槽边界未封口。** ① `FilePort` 不暴露规范物理路径/键前缀，`ThreeSlotSaveRepository` 无法检测路径或键别名重叠，若两域指向同一空目录将用不同 `domain` 锁并发写同一位置（违反 §3 承诺），且任务书将路径验证仅放进测试目录；② 候选未回应 BE-009 `DEFERRED_ITEMS.md` OBS-02，未明文禁止 V2 存档进入 D04 历史账本重写（`save-format.ts:592` `validateSaveStateCompat`）；③ 现有 `save-repository.ts:237` 仅检查最高 revision 槽的 `UNSUPPORTED`，若较低 revision 存在不兼容/高版本槽与较高合法槽混存，当前实现会静默忽略。 | ① 明确生产隔离约束：要求文件/键端口构造层提供规范物理位置标识或锁键绑定到规范物理路径（而非仅字符串 `domain`），区分“同物理位置不同域”与“不同物理位置同域”两类反例；② 明确 `validateSaveStateCompat`（D04）仅限 `schemaVersion === 1`，V2 永不触发 D04 重写，且遵循 OBS-05 所有新采纳入口执行完整身份校验；③ 明确任一未退役槽出现版本冲突/不支持版本时的拒绝口径。 |
| **BLK-04** | 第 2、3 组（过滤判定、末格结算与恢复） | G2 A（伪造 PAUSED / 满仓逃逸 / 隐藏泄密） | **四处状态机与规则校验缺口：** ① `settlement.ts:321-334` 外层校验若仅放行 `pending===0 && warehouseCount===capacity`，无法拦截“原本已满（30/30）非法进入结算并自动售新鱼”的伪造 `PAUSED`；② `commands.ts:554-569`（`OFFLINE_LIMIT` 分支）与 `state.ts:110-133`（`resumeFishing` 内部恢复）均未检查满仓阻断，存在跨原因暂停绕过满仓的风险；③ §2.2“无可行鱼种或重量交集的规则拒绝”未界定按全局配置还是按玩家可见物种计算（前者违反接口 17 隐藏内容不泄密，后者需明确重开/存档校验一致性），且 `ONLY` 颜色配 `speciesIds` 未写清存在量词（∃s 还是 ∀s）；④ §2.1 #6 声称命令自身 `goldDelta:"0"` 且与推进/开竿分账，但现有 `application.ts:740-769` 将未提交推进 + `applyCommand` + `tryStart`（可扣金币补饵）合为一笔提交，未写明 `reply.goldDelta` 与账本增量对账规则。 | ① 规定 `settle.ts` 与 `settlement.ts` 外层双校验必须同时验证 `before` 仓库数 `=== capacity - 1`、`after` 为 `capacity`、`settled.fishId` 归属 `WAREHOUSE`、`mustCommit === true`、版本为 V2；② 明确 `cmdResumeFishing` 与 `resumeFishing` 在 V2 所有恢复路径统一重查 `PENDING` + `WAREHOUSE_FULL`；③ 明确可行交集仅基于可见集合（或写死规则与隐藏内容边界）及 `ONLY` 颜色按“每个指定颜色至少存在于一个所选鱼种中（∃s）”，并写明 `'normal'` 进 `ONLY` 在入队前以 `INVALID_ARGUMENT` 拒绝；④ 明确 `SET_CATCH_FILTER` 同毫秒推进/开竿若触发资产变化时的提交切分或 `CommandReply` 对账口径。 |
| **BLK-05A** | 第 4、5 组（`R04` 故障恢复期望态） | G2 A（已确认态倒退漏测） | **（原 BLK-05 拆分独立判断）`R04` 未将“写前失败”与“完整写后未返回”绑定到各自唯一合法期望态。** 原任务书 `R04` 仅写“先按三槽可信证据恢复，结果为完整旧态或完整新态”，若按“旧态或新态任一即 PASS”编写断言，将放行“完整写槽/写历史确认后错误回退为旧态”的严重 A 类数据倒退缺陷。 | 将 `R04` 拆分为两条独立必验期望：① 写槽前失败（`tx` 未落盘或落盘后目标槽未写）→ 唯一合法恢复结果为**完整旧态**；② 完整写槽后未返回（分别覆盖“目标槽已写读回但历史未写”与“历史已写但清标/返回前失败”）→ 唯一合法恢复结果为**完整新态**，严禁倒退回旧态。 |
| **BLK-05B** | 第 5 组（旧脚本隔离规程） | G2 A（污染受保护旧归档/越权写入） | **（原 BLK-05 拆分独立判断）`CP2-A`/`CP2-B`/`CP2-B-R1` 硬编码写回受保护旧证据目录，任务书未写实隔离规程。** 实查 `025718fb` 源码：`cp2-a.test.mjs:144` 无环境变量开关、运行即直接覆写 `reports/content/IF-CONTENT-P1-CONFIG/evidence/cp2-a/diags/*.json`；`cp2-b/helpers.ts:211` 与 `cp2-b/r1/helpers-r1.ts:23` 同样硬编码写进 `reports/content/IF-CONTENT-P1-CONFIG/evidence/cp2-b/`。任务书 §5 #3 虽写“一次性独立副本”，但仍沿用 `CP2B_RUN`/`R1_RUN` 写法而未规定仓库外独立拷贝工作树执行与零 diff 门禁，直接运行将立即污染受保护历史归档。 | 在任务书 §5 #3 写实可执行隔离规程：在仓库外独立临时副本运行 `cp2-a`、`cp2-b`、`cp2-b-r1` → 仅将所需原始日志/诊断复制到新专项 `evidence/` → 核验主工作区 `git status` 对 `reports/content/IF-CONTENT-P1-CONFIG/` 零变更（否则即停）。 |

### 3.2 非阻断事项（建议修订时一并收口，不单独推翻方案方向）

| ID | 所属组 | 观察说明与建议 |
| --- | --- | --- |
| **NB-01** | 第 2 组 | **V2 普通手售 `SELL_FISH` 对特殊色鱼的保护投影口径需负责人二次确认（见 `DEC-02`）。** 候选 §2.2 称 V2 普通手售保护投影“空 retain 下以手锁为准”，即未手锁的金色鲫鱼在 `SELL_FISH(confirmProtected:false)` 下可直接卖掉，而 T2 市场交易对其强确认；这与 `TRADE_SCOPE_V0.2.md` §二.2 表述存在细微差异。建议显式请负责人拍板。 |
| **NB-02** | 第 2 组 | **`SAVE` 校验优先级与 `NO_CHANGE` 消费序号口径需显式排列。** 建议固定校验顺序：结构校验（入队前）→ 槽存在性与 `expectedVersion`（`FILTER_VERSION_CONFLICT`）→ `activate:true` 禁止空方案（`INVALID_ARGUMENT` / `CONFIRM_REQUIRED`）→ 规则与字节上限 → `NO_CHANGE`（业务拒绝、记录回执并消费 `seq`）。特别防止对已存空方案发 `SAVE(body=同空方案, activate=true)` 借“同内容切换”绕过 `confirmEmpty=true`。 |
| **NB-03** | 第 2 组 | **`FilterBody` 字节计量须唯一指定规范序列化算法。** 候选 §1 仅称“按规范 JSON 的 UTF-8 字节”，建议明文绑定 `@idle-fishing/game-config` 现有 `canonicalStringify` + UTF-8 字节长度（`TextEncoder`），且明确“不重排 `rules`/`speciesIds`/`ids` 顺序”与 `canonicalStringify`（只排序对象键、不重排数组）行为一致。 |
| **NB-04** | 第 3 组 | **满仓暂停后腾位未点恢复直接换区/换组语义冲突交负责人裁决（见 `DEC-03`），并补清 `MOVE_FISH` 满仓通知边界。** ① 满仓暂停后腾出 1 格未点恢复即执行 `CHANGE_SELECTION`/`CHANGE_REGION`（及 `RESTORE_PREFERRED_BAIT`），现行代码会丢弃 `prepare` 并立即自动开竿扣饵（详见 §4.3 对照表），与“腾位不自启、须手动恢复”存在口径分歧，**不默认沿用旧逻辑，交由负责人按 `DEC-03` 裁决**；② `MOVE_FISH` 移入满仓时，建议明确若原本已因 `NO_BAIT` 暂停（无在途）不覆盖原 `pauseReason`，若由 `PREPARING` 转满仓暂停则在 `CommandReply.notices` 追加 `PAUSED:WAREHOUSE_FULL`。 |
| **NB-05** | 第 2 组 | **历史 `createReadApi` 调用点保护。** 现有 `tests/backend/be-008/*` 与 `be-009/*` 共 7 处直接调用 `createReadApi(access)`，`views.ts` 应直接从 `access.state()` 与 `access.config()` 实现 `catchFilter()`，不向 `ReadAccess` 新增必填回调，避免连带修改 7 个历史测试文件。 |
| **NB-06** | 第 5 组 | **`verify:be001..be009` 与 `npm run verify` 的编译覆盖盲区。** 核查 `tsconfig.test.json` 仅含 `be-000..be-007`，不含 `packages/game-application` 和 `apps/game-client`；需明确 CP3 除跑完 10 个既有脚本外，还须对 `packages/game-config`、`packages/game-core`、`packages/game-application` 的 Node 与 Cocos 产物都做实际 `dist` 冒烟（不仅 `tsc`），并在报告中显式列明 `apps/game-client` 消费状态。 |
| **NB-07** | 第 1 组 | **阶段 1 建枝父点与 `BE-009` 冻结代码的关系说明。** 任务书 §1 选用 CONFIG 关闭点 `025718fb` 作为唯一建枝父提交，已核实其包含 BE-009 冻结逻辑与 12 鱼实验配置；建议在 CP0 核验项中增加 `03c64fc6` 为 `025718fb` 祖先及 `packages/game-application` 相对 `03c64fc6` 零差异核对命令。 |
| **NB-08** | 第 5 组 | **（自原 BLK-05 移出）`F08` 6/8/4096 边界量测的已有必验、真正缺项与新增建议区分。** ① **已有必验（不判阻断）**：任务书 `F08` 已覆盖预设 6/7、规则 8/9、允许独立 `4096/4097` 规范化单元向量（禁捏造不可达鱼种）、最大合法样本实际存储大小报告（及候选 §1 完整存档字节与读写开销要求）以及 V2 `SET_POLICIES`；② **真正缺项（非阻断澄清）**：未唯一指定 `canonicalStringify` + UTF-8 计量实现；未明确报告指标需含 `SaveEnvelope.payload` 外层转义后的单槽/三槽落盘字节与 `writeReadBack` 耗时；真实 12 鱼包 8 条满配规则实算约 `2,534B`（小于 `4,096B`），报告须诚实标注 `4096/4097` 仅由独立规范化单元向量覆盖、未在真实 12 鱼包经 `ApplicationApi` 触达；③ **新增建议（非已批准必验）**：可由负责人酌定是否在 `F08` 增加一条缩小 `maxBodyBytes` 的 `AUTOMATED_TEST` 隔离配置夹具端到端用例以补验 `ApplicationApi` 超限拦截；未获批前不得将其当作既定必验。 |

### 3.3 未证 / 未运行事项（全部标 `NOT_RUN`）

以下项目本次只读独立审核（含 v0.2 补正与本次 v0.3 交接闭合）均 **未执行**（`NOT_RUN`），严禁将本报告视为其通过证明：
- Node 24 / `npm ci` / TypeScript 编译 / `npm run verify` / `npm run verify:be001`～`verify:be009`：**`NOT_RUN`**。
- 拟议新包生成 `tools/if-trade-filter/pack/build-pack.mjs` 及双次哈希复现：**`NOT_RUN`**。
- 必验矩阵 18 组（V01–V04、F01–F08、R01–R06）任何实测运行：**`NOT_RUN`**。
- 原实验包 `cp2-a.test.mjs`、`cp2-b.test.ts`、`cp2-b-r1.test.ts` 回归复跑：**`NOT_RUN`**。
- 真实浏览器多标签页 Web Locks、跨进程锁、微信文件系统与开发者工具、Android/iOS 真机、真实广告 SDK、24 小时性能与发行验收（继承 BE-009 `DEFERRED_ITEMS.md` §4）：**`NOT_RUN`**。
- 阶段 2/3（常规鱼市、周访鱼商、市场预算/行情派生）、阶段 4（可玩联调与 UI）及 V1→V2 正式迁移：**`NOT_RUN`**（且未获授权）。

---

## 4. 五组静态审议详表

### 4.1 第 1 组：V1/V2 独立域、三槽与三元数据、双向拒绝与用途隔离

- **输入**：
  - V1 固定实验包（`schemaVersion=1, configVersion=ifp1.config.0.1.0, engineVersion=engine.v0.3, contentPackId=pack.ifp1.core, experiment=true, enabledFeatures=[]`，`contentHash=c0c27879...`，`usage=SIMULATOR` 或 `DEVELOPMENT`/`AUTOMATED_TEST`）；
  - V2 候选实验包（`schemaVersion=2, configVersion=if.filter.0.1.0, engineVersion=engine.filter.0.1, contentPackId=pack.if.filter.dev, experiment=true, enabledFeatures=["catch-filter-v1"]`，`inventory.catchFilterLimits={maxPresets:6,maxRules:8,maxBodyBytes:4096}`，`usage=DEVELOPMENT|AUTOMATED_TEST`）；
  - 独立存储域与物理目录/键前缀下的全部 6 个固定文件：`save_slot_0.json`、`save_slot_1.json`、`save_slot_2.json`、`save_generation.json`、`save_history_meta.json`、`save_tx_state.json`。
- **期望**：
  - V2 能力仅在三元组 `(2, if.filter.0.1.0, engine.filter.0.1)`、用途（`DEVELOPMENT` / `AUTOMATED_TEST`）与功能列表（精确 `["catch-filter-v1"]`）同时匹配时生效；`RELEASE` 与 `SIMULATOR` 均拒绝 V2；V1 原白名单（`schemaVersion=1, enabledFeatures=[]`）与 `RELEASE` 拒实验包规则保持不变。
  - V2 仅在独立域确认为 `EMPTY` 时建档；所有读、枚举、写、删、恢复及独占锁严格限定在该独立域与独立物理位置内；对旧域 6 文件零读/写/删，旧档原样保留、不迁移、不补算。
  - V1 遇 V2 槽、V2 遇 V1 槽、任一版本遇未知高版本（如 `schemaVersion=3`）与低合法槽并存时，均明确返回 `VERSION_UNSUPPORTED`（或阻断状态），不静默清档、不自动迁移、不回落低合法槽、不触发 D04 历史账本改写。
- **相邻反例（经源码核对发现的问题）**：
  1. **用途泄漏反例（BLK-02）**：以 `usage='SIMULATOR'` 校验或启动 V2 包。现状 `config-api.ts:371`、`application.ts:177`、`save-validation.ts:181` 仅拦截 `usage === 'RELEASE'`，若只改 `manifest.ts` 的 `SUPPORTED_SCHEMA_VERSIONS` 与 `P0_ENABLED_FEATURES` 而未在三层绑定 `usage`，`SIMULATOR` 将错误放行 V2，违反候选 §1“仅限 DEVELOPMENT 与 AUTOMATED_TEST，拒绝 RELEASE 和不在批准范围的用途”。
  2. **路径/键别名与同名不同域反例（BLK-03）**：
     - 反例 1a（**不同 `domain` 名指向同一物理目录/symlink/Windows 大小写别名**）：`FilePort` 不提供规范路径，`ThreeSlotSaveRepository` 无法在打开前检测重叠；若目录原本为空，两个不同 `domain` 的锁（`createWebSaveDomainLock` 按 `domain` 命名）互不互斥，并发写同一物理 6 文件；若目录已有 V1 存档，V2 用不同 `domain` 读取 `save_generation.json` 会因 `sha256HexCanonical([path, domain, body])` 不匹配误报 `CORRUPT` 而非“重叠拒绝打开”。
     - 反例 1b（**相同 `domain` 名指向两个不同物理目录**）：元数据域签名碰撞，Web Locks 按 `domain` 锁死两个无关目录；文件互串拷贝后元数据哈希竟可通过校验。
  3. **低 revision 未知高版本槽混存反例（BLK-03）**：同一代存储中 `save_slot_0.json` 为合法 V1（`revision="5"`）、`save_slot_1.json` 为高版本 V2/V3（`revision="4"`）。现状 `save-repository.ts:157-159, 237-238` 仅取 `scan.complete[0]`（最高 revision），会直接返回 `VALID`（slot 0）而静默吞掉 slot 1 的不兼容高版本；反之若 slot 1 为 `revision="6"`（`UNSUPPORTED`）且 slot 0 为 `revision="5"`（`VALID`），现状能正确返回 `UNSUPPORTED` 不回落。
  4. **D04 兼容入口误触反例（BLK-03 / BE-009 OBS-02）**：若损坏的 V2 存档在 `decodeSlot`（`save-format.ts:584-598`）返回 `SAVE_CORRUPT`，代码会继续尝试 `validateSaveStateCompat`；必须硬编码限定 `validateSaveStateCompat` 仅适用于 `schemaVersion === 1`，防止 V2 账本被旧 R1 兼容分支改写。
  5. **V1/V2 公共字段越界反例（BLK-02）**：V1 存档中携带 `fishing.catchFilter`、`attempt.filterAtCast`、`lastCommandReceipt.reply.data.filter` 或 `error.code === 'FILTER_VERSION_CONFLICT'`，必须在 `checkSchemaOne` 明确拒绝（`SAVE_CORRUPT`）；V2 配置中缺少 `inventory.catchFilterLimits` 或 V1 配置中混入 `inventory.catchFilterLimits` 必须 `CONFIG_INVALID`。
- **来源依据**：`TRADE_CONTRACT_CANDIDATE_V0.1.md` §1、§2、§3；`TRADE_STAGE0_V0.1.md` §5；`packages/game-config/src/manifest.ts:36-45, 165-172`、`config-api.ts:370-377`、`schema.ts:504, 527-535`；`packages/game-application/src/save-format.ts:467-598`、`save-domain-lock.ts:624-634`、`save-repository.ts:121-275`、`save-validation.ts:178-216, 339-473`、`save-migration.ts:53-112`、`application.ts:176-195, 464-520`；`BE-009 DEFERRED_ITEMS.md` OBS-02、OBS-05。
- **待验证项**：修补 BLK-02/BLK-03 后，于 CP1 实测 V01（含 `SIMULATOR` 拒 V2）、V02（含物理别名重叠与同名不同域）、V03（含高版本在最高槽与较低槽并存、缺原包）、V04（含 V1 携带 V2 回执/错误码拒绝与 V2 绝不触发 D04）。当前均为 `NOT_RUN`。

---

### 4.2 第 2 组：过滤方案、激活/切换、空规则确认与保护语义

- **输入**：
  - `SET_CATCH_FILTER` 四个互斥操作：`SAVE(slot, expectedVersion, body, activate)`、`ACTIVATE(slot, version, confirmEmpty)`、`DISABLE`、`DELETE(slot, version)`；
  - `FilterBody = { protectSpecial: boolean, rules: KeepRule[] }`，`KeepRule` 含 `rarityAtLeast?`、`minG?`、`maxG?`、`color?`、`speciesIds?`；
  - 上限 `{ maxPresets: 6, maxRules: 8, maxBodyBytes: 4096 }`；
  - `SET_POLICIES` 在 V2 仅允许 `retain:[]`, `sell:[]`, `overflow:'STOP'` 并可修改 `replenish`。
- **期望**：
  - 新档初值 `nextVersion="1"`、`presets=[]`、`active={mode:'OFF'}`（全留）；不改既有鱼获概率、价格、经验、装备或离线额度。
  - `SAVE(activate:false)` 只改草案不改 `active` 与在途 `filterAtCast`；`SAVE(activate:true)` 仅限非空方案，保存与激活同笔原子完成。
  - 在途抛竿锁定开竿瞬间的 `filterAtCast` 不可变副本；途中切换/编辑/删除旧预设，本竿按旧快照、下一竿按新 `active`；同毫秒旧竿结算先于本次 `SET_CATCH_FILTER` 修改，再允许下一竿以新方案开竿。
  - 删后同槽重建分配新递增 `nextVersion`（不回退、不占 `nextObjectSeq`），须重新确认空方案；活动槽禁止删除（`LOCKED`），即使草案已更新。
  - 无效规则行（全空行、`minG > maxG`、额外字段、重复/不可见 ID、`ONLY` 填 `'normal'`、无可行交集）整单拒绝，绝不清洗退化为空规则；空规则不带 `confirmEmpty=true` 拒绝（`CONFIRM_REQUIRED`）；修改规则或 `protectSpecial` 后旧确认失效；`protectSpecial:true` 保护全部特殊色（含重复特殊色），`protectSpecial:false` 时仍严格检查 `rules` 留鱼，不退化为全售。
- **相邻反例（经源码核对发现的问题）**：
  1. **同空方案借 `SAVE(activate:true)` 绕过确认反例（NB-02）**：槽 1 已存空方案 v1（未激活），发 `SAVE(slot=1, expectedVersion="1", body=同一空方案, activate=true)`。若先命中 §2.1 #2“内容相同要求切换时只切换”而未先执行 #3“`activate=true` 仅限非空方案”，则会绕过 `confirmEmpty=true` 直接启用全售。必须明文规定校验顺序。
  2. **隐藏物种可行交集泄密反例（BLK-04）**：配置存在 `visibility='HIDDEN'` 且未捕获物种时，提交按 `rarityAtLeast`/`minG`/`color` 过滤的规则。若“无可行鱼种或重量交集的规则拒绝”按全局 `config.species` 判定，玩家可探测隐藏物种属性，违反接口 17 隐藏内容不泄密（`commands.ts:370-376, 631-644`）；若按当前可见物种判定，则需明确“已保存规则在存档校验 `save-validation.ts` 中是否同样按可见性复核”。
  3. **`ONLY` 颜色与多选 `speciesIds` 组合歧义反例（BLK-04）**：规则 `speciesIds:["sp.jiyu","sp.wulie"], color:{kind:"ONLY",ids:["gold.crucian","albino.snakehead"]}`。候选“指定鱼种时每个指定颜色须在所选鱼种中存在”未明示是“∃s∈speciesIds 拥有该颜色”还是“∀s∈speciesIds 拥有该颜色”（当前 12 鱼 4 特殊色无任何两物种共用同一特殊色，按 ∀s 跨物种选色将全被拒）。同时 `'normal'` 传入 `ONLY.ids` 应明确属于入队前结构校验 `INVALID_ARGUMENT`（不占序号）。
  4. **普通手售 `SELL_FISH` 对特殊色鱼保护投影差异反例（NB-01 / DEC-02）**：V2 中 `policies.retain=[]`，按 §2.2 及 `views.ts:116`/`ownership.ts:247`，未手锁金色鲫鱼在 `PublicFish.protected` 为 `false`，普通手售 `SELL_FISH(confirmProtected:false)` 会直接卖出，与 T2 市场交易强确认及 `TRADE_SCOPE_V0.2.md` §二.2 表述存在差异，需负责人确认是否维持该分界。
  5. **同毫秒推进 + `SET_CATCH_FILTER` + `tryStart` 补饵合笔提交的对账反例（BLK-04）**：`application.ts:740-769` 中，若前序 `runAdvance` 推进完 `PREPARING` 未 `mustCommit`，接着 `SET_CATCH_FILTER` 生效，随后第 753 行 `tryStart` 自动买饵（消耗金币）并同笔提交，此时 `CommandReply.goldDelta` 为 `"0"` 而 `state.gold` 与 `ledger` 发生了变化；候选 §2.1 #6 只说“分账”，未规定是先单独提交推进/分拆 `tryStart` 还是把 `tryStart` 补饵计入回执或另行对账。
- **来源依据**：`TRADE_CONTRACT_CANDIDATE_V0.1.md` §2、§2.1、§2.2；`TRADE_SCOPE_V0.2.md` §二.2；`TRADE_STAGE0_V0.1.md` §2；`docs/interfaces/17-应用指令与查询接口.md`；`packages/game-core/src/engine/commands.ts:370-376, 631-658, 823-842, 980-1014`、`ownership.ts:225-250`；`packages/game-application/src/application.ts:740-769`、`views.ts:110-120`。
- **待验证项**：明确上述校验顺序、可见集合域、`ONLY` 量词、手售保护口径及同毫秒推进分账规则后，于 CP2 实测 F01、F02、F03、F05、F08（含 `SET_POLICIES` 在 V2 拒非空 `retain`/`sell` 与 `SELL_NEW`/`SMART_SELL`）。当前均为 `NOT_RUN`。

---

### 4.3 第 3 组：最后一格结算、内外层校验、满仓停钓与离线边界

- **输入**：
  - 仓库容量 `wh.30`（30 格），当前已占 29/30，活动过滤为槽 1：`{"protectSpecial":true,"rules":[{"speciesIds":["sp.liyu"],"minG":2000}]}`；
  - 三条对照捕获（参数已由 `025718fb` `config/content/if-content-p1/content.json` 与 `packages/game-core/src/models/economy.ts` 复算核实）：
    1. `sp.liyu`（鲤鱼，`COMMON`，`normal`）`1999g`（`NORMAL` 档 `501..2000g`）：普通售价 `36` 金；
    2. `sp.liyu`（鲤鱼，`COMMON`，`normal`）`2000g`（`NORMAL` 档上端点）：普通售价/估值 `36` 金；
    3. `sp.caoyu`（草鱼，`UNCOMMON`，`normal`）`2000g`（`NORMAL` 档 `1001..3000g`）：普通售价 `34` 金；
    - 另对照重复 `sp.jiyu`（`gold.crucian`，`firstColor=false`）：受 `protectSpecial:true` 保护。
  - 满仓后继续推进/操作、在途鱼缸移回、清位（售鱼/转出/扩容）与恢复（含未点恢复直接换区/换组对照）、离线截止同毫秒（`at === deadline`）及提前 1 ms（`at === deadline - 1`）。
- **期望**：
  - 29/30 下：`1999g` 普通鲤鱼与 `2000g` 普通草鱼均不入护，分别按普通价 `36` 金 / `34` 金记一笔 `AUTO_SALE / NEW_CATCH`，仓库保持 `29/30`，进入正常 `PREPARING`；`2000g` 普通鲤鱼（及重复金色鲫鱼）入护占满至 `30/30`，同笔建立 `prepare`，`phase='PAUSED'`、`pausedFrom='PREPARING'`、`pauseReason='WAREHOUSE_FULL'`、`mustCommit=true`、待处理鱼数 `0`，不产生第 31 条、不卖旧鱼。
  - 内层 `settle.ts` 与外层 `settlement.ts` 对“V2 合法末格暂停”保持完全一致校验，拒绝所有假造 `PAUSED`。
  - 满仓（30/30）后 `startOnCandidate` 在准入/补饵/扣饵/抽样前拦截，零新尝试、零扣饵、零买饵、零作钓随机数消耗。
  - 售鱼/转出/扩容均不自动解除满仓暂停；已清位仍停留在 `PAUSED(WAREHOUSE_FULL)` 是合法持续存档态；手动 `RESUME_FISHING` 校验所有阻断后接续原 `PREPARING`（不重结算上一竿）。
  - 离线截止同毫秒（`at === deadline`）：先执行该毫秒合法终态结算，若恰好占满则保持 `WAREHOUSE_FULL`（`pauseCandidate` 不覆盖既有 `PAUSED`），回归 `onShow` 不自动解开满仓；提前 1 ms（`at === deadline - 1`）占满时，剩余 1 ms 计入 `pausedMs`，额度外时间计入 `lostMs`，且不覆盖 `WAREHOUSE_FULL`；总计 `fishingMs + pausedMs === 额度内已补算区间`，额度外单列 `lostMs`。
- **满仓暂停腾出 1 格后的操作对照表（NB-04 / F07 与 `DEC-03`）**：

| 对比维度 | 显式手动 `RESUME_FISHING`（CMD03） | 未点恢复，直接 `CHANGE_SELECTION` / `CHANGE_REGION`（CMD04/05，含 CMD06 `RESTORE_PREFERRED_BAIT`） |
| --- | --- | --- |
| 起点状态 | `enabled=true, phase='PAUSED', pausedFrom='PREPARING', pauseReason='WAREHOUSE_FULL'`, 仓库 `29/30`, 保留 `fishing.prepare` | 同左 |
| 现行源码路径（`025718fb`） | `commands.ts:549-590`：校验 `warehouseHasSpace` 通过 → `phase='PREPARING'`、删暂停标记；因 `previous!=='IDLE'` **不调用 `tryStartNow`** | `commands.ts:592-605`（`applySelectionChange`）：`wasEnabled=true` → `cancelCandidate`（`state.ts:141-162`）**清空 `fishing.prepare`、暂停标记并置 `IDLE`** → **立即调用 `tryStartNow(tx)` → `startOnCandidate`** |
| 是否自动开竿/扣饵/补饵 | **否**（先完成原剩余准备时间，不立即扣饵或买饵） | **是**（因仓库已有 1 格空位，**未点「恢复」即自动解除满仓暂停、立即开新竿、扣 1 份鱼饵，必要时消耗金币自动补饵**） |
| 是否丢弃准备进度 | **否**（完整接续原 `PREPARING` 进度） | **是**（`cancelCandidate` 直接丢弃原 `fishing.prepare` 剩余准备进度；已结算上一条鱼不回退） |
| 文稿口径一致性 | 与已决 B、候选 §3、F07 完全一致 | **存在口径冲突**：已决 B（`EVENTS.md:1197`）强调“清位或扩容后玩家主动恢复”，候选 §3 仅写“售鱼、转出、扩容均不会自动解除满仓暂停……单纯变更预设不清仓、不重启”及“手动停钓、换组按原取消规则释放”，未写明满仓暂停腾位后未点恢复就换区/换组是否允许自动开竿与丢弃准备。**不默认沿用旧逻辑，交负责人按 `DEC-03` 裁决。** |

- **相邻反例（经源码核对发现的问题）**：
  1. **外层 `settlement.ts` 假造 `PAUSED` 绕过反例（BLK-04）**：核对 `settlement.ts:321-334` 与 `settle.ts:240-247`。如果外层仅放宽为 `V2 && outcome==='SUCCESS' && !pending && warehouseCount===capacity && phase==='PAUSED' && pauseReason==='WAREHOUSE_FULL' && mustCommit`，则当输入态被异常构造成 `30/30` 强行进入结算并自动售出新鱼时，终态同样满足 `warehouseCount===30 && !pending`，将骗过外层放行假造 `PAUSED`。**必须同时校验**：结算前仓库数 `=== capacity - 1`、结算后仓库数 `=== capacity`、`settled.fishId` 存在于 `candidate.fish` 且 `owner.kind === 'WAREHOUSE'`、`mustCommit === true`、版本为 V2。
  2. **跨原因暂停绕过满仓恢复反例（BLK-04）**：核对 `commands.ts:554-569` 与 `state.ts:110-133`。现有 `cmdResumeFishing` 仅在 `reason === 'WAREHOUSE_FULL'`（或通过 `startableNow` 的 `NO_BAIT`/`INVALID_CONFIG`）检查空位，**对 `reason === 'OFFLINE_LIMIT'` 不查仓库空位**；现有内部恢复 `resumeFishing`（`application.ts:1060` 回归调用）**只查 `PENDING`，不查仓库是否已满**。若玩家先因 `OFFLINE_LIMIT` 暂停（29/30，无在途），期间通过 `MOVE_FISH` 填满至 30/30，随后恢复就会在满仓状态下放行进入 `PREPARING`。V2 必须使所有恢复入口统一重查 `PENDING` 与满仓。
  3. **满仓腾位未恢复直接换区/换组口径冲突反例（NB-04 / DEC-03）**：见上方对照表；另核对 `commands.ts:928-950`（`cmdMoveFish`），当前既未计入在途预留格（`CASTING`/`WAITING`/`FIGHTING` 含暂停中尝试均预留 1 格，`PREPARING`/`IDLE` 预留 0 格），也未在无在途移入至满仓时将 `PREPARING` 置为 `PAUSED(WAREHOUSE_FULL)`。需明确若原本已因 `NO_BAIT` 暂停（无在途），移入至满仓不覆盖原 `pauseReason`；若由 `PREPARING` 转满仓暂停，是否在 `notices` 发 `PAUSED:WAREHOUSE_FULL`。
  4. **离线同毫秒提前 1 ms 与恰好截止对照核实**：经核对 `advance.ts:372-474` 与 `application.ts:1017-1064`，现行 `advance.ts` 顺序（先结算 `at <= deadline` 同毫秒组 → 再在 `at >= deadline` 调 `pauseCandidate(..., 'OFFLINE_LIMIT')` → `state.ts:98` 对已有 `PAUSED` 返回 `false` → 仅当 `at < deadline` 进入 `else if` 尝试开竿）在逻辑顺序上天然支持“同毫秒满仓不被 `OFFLINE_LIMIT` 覆盖”与“提前 1 ms 满仓后 1 ms 计入 `pausedMs`”。但须同步核实 `save-validation.ts` 与 `stages.ts:validateFishing` 不引入“处于 `WAREHOUSE_FULL` 时当前仓库必须仍满”的错误断言（否则清位后重开会被误判档损坏）。
- **来源依据**：`TRADE_CONTRACT_CANDIDATE_V0.1.md` §3；`TRADE_SCOPE_V0.2.md` §二.1；`docs/interfaces/17-应用指令与查询接口.md`（CMD03–06）；`packages/game-core/src/engine/settle.ts:196-256`、`settlement.ts:301-336`、`advance.ts:372-475`、`start.ts:122-199`、`commands.ts:475-629, 928-950`、`state.ts:96-162`、`stages.ts:53-91`、`packages/game-core/src/models/economy.ts:6-24`、`packages/game-application/src/application.ts:1017-1110`、`config/content/if-content-p1/content.json`。
- **待验证项**：补齐内外层双校验前置仓库计数/归属核验、全恢复入口满仓检查及按负责人 `DEC-03` 裁决补写换区/换组口径后，于 CP2/CP3 实测 F04、F06、F07、R01、R02。当前均为 `NOT_RUN`。

---

### 4.4 第 4 组：事务重放、序号/修订/物理提交与换档世代绑定

- **输入**：
  - 正常命令信封 `CommandEnvelope = { seq, expectedRevision, command }`；
  - 五类请求对照：① 最近同序同摘要（含跨时钟推进/已确认后重试）；② 同序异参；③ 更旧序号（`seq < lastClientCommandSeq`）及跳号（`seq > lastClientCommandSeq + 1`）；④ 陈旧业务修订（`expectedRevision !== state.stateRevision`）；⑤ 合法业务拒绝（如 `FILTER_VERSION_CONFLICT`、`CONFIRM_REQUIRED`、`LOCKED`、`NO_CHANGE`）；
  - 两类换档场景：A）同实例排队后换档；B）换档（删档+`startNewGame` 或切独立档）后重递旧确认（新档恰好具有相同 `seq`、`stateRevision`、`slot`、`version`）；
  - 两类持久化故障：写槽前失败（`tx` 未落盘或落盘后目标槽未写） vs 完整写槽后未返回（目标槽已写、历史未写或清标未完成/未返回调用方）。
- **期望**：
  - 逐项矩阵（经对照 `application.ts:671-773` 与 `save-repository.ts:322-412, 562-649` 核实）：

| 场景 | 预期返回码 | 消费 `lastClientCommandSeq` | 推进 `stateRevision` | 产生物理提交 | 校验前提 |
| --- | --- | --- | --- | --- | --- |
| 入队前结构错误（缺/多字段、非 Nat、空行等） | `INVALID_ARGUMENT` | 否 | 否 | 否 | `prepareCommand` 阶段拦截 |
| 最近同序同摘要重放（`seq === last`） | 返回已确认原 `reply` | 否（保持） | 否 | 否 | 须先经 `formalSave.load()` 核对 `epoch`、`generation` 与 `physicalRevision` 一致，否则冻结 `SAVE_UNCERTAIN` / `SAVE_EPOCH_CHANGED` |
| 同序异参（`seq === last`, hash 不同） | `COMMAND_CONFLICT` | 否 | 否 | 否 | 不修改状态 |
| 旧序号（`seq < last`） | `STALE_COMMAND` | 否 | 否 | 否 | 不修改状态 |
| 跳号（`seq > last + 1`） | `INVALID_ARGUMENT` | 否 | 否 | 否 | 不修改状态 |
| 陈旧业务修订（`expectedRevision !== stateRevision`） | `STALE_REVISION` | 否 | 否 | 否 | 在采样时钟与推进前拦截 |
| 正常业务拒绝（如 `CONFIRM_REQUIRED`/`FILTER_VERSION_CONFLICT`/`LOCKED`/`NO_CHANGE`） | 对应业务错误码 | **是**（记录失败回执） | 仅当推进阶段推进了状态时变化；过滤自身不变 | **是**（提交最新回执与推进态） | 失败回执须通过 V2 `save-schema.ts` 且重开可重新载入 |
| 排队后换档（场景 A） | `NOT_RUNNING (SAVE_EPOCH_CHANGED)` | 否 | 否 | 否 | `application.ts:704` `sessionEpoch !== this.currentEpoch` 拦截 |
| 换档后重递旧确认（场景 B） | **应拒绝（`CONFIRM_REQUIRED` / `SAVE_EPOCH_CHANGED`）** | 否（或仅按新档拒收且不激活） | 否 | 否（若拒绝不改过滤） | **当前候选无法证明，列为阻断 BLK-01** |

- **相邻反例（关键阻断证明 — BLK-01）**：
  - **换档后重递旧空方案确认反例（完整构造）**：
    1. 旧档 A（`generation="1", epoch="ep-A"`）在 `seq="1", expectedRevision="0"` 执行 `SAVE(slot=1, expectedVersion="0", body={protectSpecial:true, rules:[]}, activate=false)`，成功后旧档 A 状态为 `lastClientCommandSeq="1", stateRevision="1"`, 槽 1 为空方案 `version="1"`。客户端准备空方案确认请求 `REQ = { seq:"2", expectedRevision:"1", command:{ type:'SET_CATCH_FILTER', edit:{ op:'ACTIVATE', slot:1, version:"1", confirmEmpty:true } } }`。
    2. 在 `REQ` 发出前（或因 UI 弹窗滞留/重启后重试），玩家删除旧档 A 并 `startNewGame()` 创建新档 B（`generation="2", epoch="ep-B"`）。
    3. 新档 B 在 `seq="1", expectedRevision="0"` 执行 `SAVE(slot=1, expectedVersion="0", body={protectSpecial:false, rules:[]}, activate=false)`，成功后新档 B 状态恰好也为 `lastClientCommandSeq="1", stateRevision="1"`, 槽 1 为全售空方案（`protectSpecial:false`）`version="1"`。
    4. 此时旧确认 `REQ` 被递交给新档 B 的 `dispatch(REQ)`：
       - `application.ts:692` 采集 `sessionEpoch = "ep-B"`，`dispatchTask` 第 704 行 `sessionEpoch === this.currentEpoch` **通过**；
       - 第 733 行 `seq="2" === last+1` **通过**；
       - 第 734 行 `expectedRevision="1" === state.stateRevision` **通过**；
       - `FilterEdit['ACTIVATE']` 只有 `{ op:'ACTIVATE', slot:1, version:'1', confirmEmpty:true }`，无 `saveEpoch`、无 `generation`、无 `bodySha256`/`protectSpecial`，槽 1 版本 `"1"` 在新档 B 中也存在，**直接通过校验并激活新档 B 的 `protectSpecial:false` 全售方案**。
  - **结论**：候选 §2.1 #3 声明的“本次请求必须绑定同一世代、同槽、同版本并显式 `confirmEmpty=true`”在当前类型与分发协议下**不可证明且存在确定性反例**，构成 **BLK-01 阻断**。
  - **最小澄清项**：
    1. 在 `FilterEdit['ACTIVATE']`（或在 `confirmEmpty:true` 时必填）增加世代与内容绑定字段，最小方案为：`expectedSaveEpoch: Id`（或 `confirmBinding?: { saveEpoch: Id; generation?: Nat; bodySha256: Id }`），要求与 `state.saveEpoch`（及应用层 `identity.generation`、目标槽规范 `body` 哈希）严格一致，不匹配即拒绝且不激活。
    2. 明确 `R03` 必须将“场景 A（排队后换档）”与“场景 B（换档后新档同序同修订同槽版本重递旧确认）”拆为两条独立用例分别验证。
  - **写前失败 vs 完整写后未返回反例（BLK-05A）**：
    - 对照 `save-repository.ts:347-368, 615-649`：
      - 写前失败（`save_tx_state.json` 写失败，或 `tx` 已写但目标槽尚未写入）：`recoverScan` 验证目标槽未达 `targetRevision`，采用 `expectedRevision` 对应旧槽并写新 checkpoint → **唯一合法结果为完整旧态**；
      - 完整写后未返回（目标槽已写读回成功且通过 `validateSaveTransition`，无论 `save_history_meta.json` 是否已更新或 `save_tx_state.json` 清理失败/返回前崩溃）：`recoverScan` 核验 `targetRevision + tx.candidate` 通过后写入 `history` 并 checkpoint → **唯一合法结果为完整新态，已确认态严禁倒退回旧态**。
- **来源依据**：`TRADE_CONTRACT_CANDIDATE_V0.1.md` §2、§2.1 #1/#3/#5；`TRADE_STAGE1_TASK.md` §4 R03、R04；`packages/contracts/src/index.ts:136`；`packages/game-application/src/application.ts:671-773`、`save-repository.ts:322-412, 562-649`、`save-validation.ts:495-548`。
- **待验证项**：修补 BLK-01 与 BLK-05A 后，于 CP3 实测 R03（全 7 类分支）与 R04（3 业务动作 × 写前失败/完整写后未返回两子阶段）。当前均为 `NOT_RUN`。

---

### 4.5 第 5 组：V01–V04、F01–F08、R01–R06 逐项可执行性审查与验证边界

#### 4.5.1 必验矩阵 18 组逐项审查表

> 说明：下表“拟定执行人”按 `TRADE_STAGE1_TASK.md` §1 当前全部为 **`UNASSIGNED`**；括号内标注任务书建议的角色分工（实现者自测 / 机械回归优先 1017 / 独立审核者另任），不构成人员任命。全部 18 组当前实测状态均为 **`NOT_RUN`**。

| ID | 输入可构造性 | 真实入口 | 故障注入 / 反例 | 可观察证据 | 通过条件与现状缺口 | 拟定执行人 |
| --- | --- | --- | --- | --- | --- | --- |
| **V01** | 可构造（基于 `if-content-p1` 生成 V2 包；内存篡改身份/功能/摘要/限额） | `tools/if-trade-filter/pack/build-pack.mjs`、`validateConfig`、`ConfigVersionResolver` | 改身份/功能/摘要/缺限额；分别传 `DEVELOPMENT`、`AUTOMATED_TEST`、`RELEASE`、`SIMULATOR` | 两次规范生成字节 SHA-256、原包 7 项哈希、校验 issues 与退出码 | 双次哈希一致、原包 7 项不变、开发/自动测试通过、RELEASE 拒绝。**缺口（BLK-02）：漏列 `SIMULATOR` 用途拒绝 V2 的必验反例。** | `UNASSIGNED`（配置/实现者自测） |
| **V02** | 可构造（两个独立临时目录各放 6 文件；另构 symlink/别名目录） | `ThreeSlotSaveRepository`、`createPersistentGameApplication`、独立 `FilePort` | 两个不同域指向同一物理目录（含路径别名/大小写）；同名同域不同目录；删除后重开 | 旧域 6 文件前后 SHA-256/mtime/目录清单、操作日志、锁冲突/拒绝码 | 新域对旧域读写删为零，墓碑保持 `DELETED`。**缺口（BLK-03）：生产 `FilePort`/仓库无规范路径重叠检测载体，仅放测试目录不足以证明生产拒绝打开。** | `UNASSIGNED`（实现者自测） |
| **V03** | 可构造（白盒构造 V1/V2/V3 合法签名槽及缺包 resolver） | `ThreeSlotSaveRepository.load`、`createPersistentGameApplication.initialize` | V1 遇 V2、V2 遇 V1、未知高版本 V3 与低合法槽并存（分别置最高槽与较低槽）、缺原包 | `LoadResult`、`PersistenceView`、6 文件前后字节哈希 | 返回 `VERSION_UNSUPPORTED`，不回落、不清档、不建新世代。**缺口（BLK-03）：需补充高版本在较低 revision 槽混存与 V2 不触发 D04 的反例。** | `UNASSIGNED`（实现者自测） |
| **V04** | 可构造（白盒构造畸形 V2 槽及相邻提交篡改） | `decodeSlot`、`validateSaveStateWithIdentity`、`validateSaveTransition`、`recoverSave` | 删 V2 必填字段、重复槽、改在途 `filterAtCast`、伪造 `confirmedEmpty`、V1 混入 V2 回执/错误码；合法旧草案/已删槽在途副本 | 校验拒绝码、6 文件完整性、合法快照重开后结算结果 | 非法结构/相邻提交拒绝且原可信档可恢复；合法快照继续生效。**缺口（BLK-02/03）：需补“V1 携 V2 回执字段/错误码拒绝”与“V2 损坏账本不触发 D04”。** | `UNASSIGNED`（实现者自测） |
| **F01** | 可构造（真实 12 鱼 V2 包） | `ApplicationApi.dispatch(SET_CATCH_FILTER)`、`read.catchFilter()` | 保存不激活、激活、改草案不激活、删活动槽（拒 `LOCKED`）、删后同槽重建、旧版再激活、同内容 `SAVE(activate:true)` | 每次 `CommandReply`、`nextVersion`、`presets`、`active`、`inFlight`、`revision` | 草案/激活/在途三态可区分，版本严格递增不复用。**缺口（NB-02）：补“同空方案 `SAVE(activate:true)` 不得绕过确认”反例。** | `UNASSIGNED`（实现者自测） |
| **F02** | 可构造（真实 12 鱼包覆盖 5 种稀有度、4 种特殊色、重量区间） | `ApplicationApi.dispatch`、受控随机或白盒构造捕获 + `advanceUntil`/`settleAttempt` | 稀有度边界（按鱼种非个体档位）、`NORMAL`/`SPECIAL`/`ONLY`、多选交并、差 1g 外侧、多规则择一、无效行/倒置区间/不可见 ID/`ONLY` 填 `'normal'` | `CommandReply`、捕获档案、库存鱼列表、`AUTO_SALE` 流水 | 命中多行只保留 1 条；无效输入拒绝不退化全售。**缺口（BLK-04）：需先明确可行交集的可见性集合域与 `ONLY` 存在量词（∃s）。** | `UNASSIGNED`（实现者自测） |
| **F03** | 可构造（真实 12 鱼包含 `sp.jiyu` `gold.crucian`） | `ApplicationApi.dispatch(SET_CATCH_FILTER)`、`read.catchFilter()`、结算入口 | 空方案未确认、显式确认、改 `protectSpecial` 后复用旧确认、重复 `gold.crucian`、关闭保护但命中留鱼规则 | 拒绝码 `CONFIRM_REQUIRED`、鱼护与手锁前后对比、金币流水 | 未确认不启用；保护开留重复特殊色；保护关仍按规则留鱼；原库存和手锁不变。**缺口（BLK-01/NB-01）：空确认须绑定世代；明确普通手售特殊色保护预期（`DEC-02`）。** | `UNASSIGNED`（实现者自测） |
| **F04** | **完全可构造且数值已复算**（`wh.30` 29/30；`sp.liyu` 1999g=36金 / 2000g=36金估值；`sp.caoyu` 2000g=34金） | 真实 `ApplicationApi` + 受控随机/白盒准备 29/30 态 + 真实结算与后续 `tick` | 三条对照鱼 + 重复金色鲫鱼；另测 30/30 下无扣饵、买饵、尝试、随机数推进；白盒注入假造 `PAUSED` 验内外层双校验 | `inventory().count`、`fishing()`、`ledger`、`baitStock`、`rng`、物理提交日志 | 前后两例售出 36/34 金保持 29/30；中间例 30/30、`PAUSED(WAREHOUSE_FULL)`、零待处理、`mustCommit=true`；满仓零消耗。**缺口（BLK-04）：需加外层 `settlement.ts` 防假造 `PAUSED` 反例。** | `UNASSIGNED`（实现者自测） |
| **F05** | 可构造（受控时钟 + 真实应用重开） | `ApplicationApi.dispatch`、`tick`、重开 `initialize` | 本竿留鲤→途中换留草→删旧槽→重开；反向留草→换留鲤；同毫秒收鱼后切换 | `inFlight`、重开前后 `attempt.filterAtCast`、`baitStock`、两竿去留结果 | 本竿按旧快照、下竿按新方案，反向对称，不二次扣饵。**缺口（BLK-04）：同毫秒推进后若接 `tryStart` 补饵，需明确 `CommandReply` 对账断言。** | `UNASSIGNED`（实现者自测） |
| **F06** | 可构造（鱼缸已有鱼 + 仓库 28/30 或 29/30 + 在途/暂停在途/准备中） | `ApplicationApi.dispatch(MOVE_FISH)`、`read.catchFilter().reservedSlots` | 在途（含 `PAUSED` 在途）剩 1 格拒 `WAREHOUSE_FULL`、剩 2 格允许；无在途 `PREPARING` 转至 30/30 暂停；停钓态转至 30/30 保持停钓 | `reservedSlots`、`fish` 归属、`fishing()`、`notices` | 无越界、无自动腾位、无旧鱼消失。**缺口（NB-04）：补“已因 `NO_BAIT` 暂停时移入满仓不覆盖原因”反例与 `notices` 断言。** | `UNASSIGNED`（实现者自测） |
| **F07** | 可构造（30/30 满仓暂停态 + 售鱼/转出/扩容 + 时钟/存储故障注入 + 未恢复换区/换组对照） | `ApplicationApi.dispatch(SET_CATCH_FILTER / SELL_FISH / MOVE_FISH / EXPAND_WAREHOUSE / RESUME_FISHING / CHANGE_SELECTION / CHANGE_REGION)` | 满仓改方案、未清位恢复（拒）、清位不自启、手动恢复、时钟回拨/存储冻结下手动恢复；`OFFLINE_LIMIT` 叠加满仓恢复；**腾出 1 格未点恢复直接换区/换组** | `fishing()`、`prepare.work`、奖励/账本/饵量增量、拒绝码 | 改方案不清仓；清位不自启；恢复接续原准备不重复发奖；故障不可绕过。**缺口（BLK-04 / DEC-03）：补跨原因暂停叠加满仓恢复拒绝反例；并按负责人对 `DEC-03`（腾位未恢复直接换区/换组）的裁决补写预期与反例。** | `UNASSIGNED`（实现者自测） |
| **F08** | **按已批准口径可构造（非阻断，NB-08）**：预设 6/7、规则 8/9 可在真实 12 鱼包经 `ApplicationApi` 构造；4096/4097B 原任务书已允许用独立规范化单元向量（真实 12 鱼包 8 条满配约 2,534B） | `ApplicationApi.dispatch(SET_CATCH_FILTER / SET_POLICIES)` + 独立规范化字节单元向量 | 6/7 预设、8/9 规则、4096/4097B 独立规范化单元向量、最大合法样本落盘量测、V2 `SET_POLICIES` 的 `STOP` 改补饵 vs 旧溢出拒绝 | 拒绝码、原方案完整度、最大合法样本实际存储大小及完整存档字节/读写开销 | **已有必验成立（不判阻断）**。**真正缺项（NB-08）**：须绑定 `canonicalStringify`+UTF-8、明列含 `SaveEnvelope` 转义后单槽/三槽字节与耗时、如实标注 4096/4097B 为单元测试未在 12 鱼包经 `ApplicationApi` 触达。**新增建议（非已批准必验）**：可酌定增设缩小 `maxBodyBytes` 的 `AUTOMATED_TEST` 端到端用例。 | `UNASSIGNED`（实现者自测） |
| **R01** | 可构造（同初态、同随机流、可控时钟对比在线 vs 离线） | `ApplicationApi.tick` vs `onHide` + `onShow` + 重复 `onShow` | 离线回归后再切换过滤；重复 `onShow` | 在线/离线最终鱼护、经验、金币、账本、报告数、单次报告 ID | 同一可比作钓区间完全一致；新策略不倒用；重复 `onShow` 零新增报告与收益。无结构缺口。 | `UNASSIGNED`（实现者自测） |
| **R02** | 可构造（可控时钟 + 白盒精确控制 2h 满仓、恰好 `deadline` 满仓、`deadline - 1ms` 满仓） | `onHide`、`onShow`、`advanceUntil('OFFLINE' / 'WORLD_ONLY')`、`read.reports()` | 8h 额度 2h 满 12h 回归；恰好 `deadline` 满仓；`deadline - 1ms` 满仓；`deadline - 1ms` 自动售未满仓对照 | `acc.fishingMs` / `pausedMs` / `lostMs`、`fishing.pauseReason`、`reports()` | 有效 2h + 暂停 6h = 8h，额度外 4h；截止终态只结算一次且 `OFFLINE_LIMIT` 不覆盖 `WAREHOUSE_FULL`；提前 1ms 时 1ms 计 `pausedMs`。 | `UNASSIGNED`（实现者自测） |
| **R03** | **场景 B 当前不可证明（BLK-01）**；其余分支可构造 | `ApplicationApi.dispatch`、`requestDelete`、`confirmDelete`、`startNewGame` | 同序同摘要、同序异参、旧序、跳号、陈旧修订、正常拒绝、排队后换档、**换档后新档同序同修订同槽版本重递旧确认** | `CommandReply`、`lastClientCommandSeq`、`stateRevision`、`physicalRevision`、重开后回执 | 按 §4.4 矩阵逐项核对。**缺口（BLK-01）：须先补世代绑定字段再把场景 A/B 拆为两项必验。** | `UNASSIGNED`（实现者自测） |
| **R04** | 可构造（真实 `ThreeSlotSaveRepository` + 故障注入 `FilePort`） | `createPersistentGameApplication` + 故障注入 `FilePort` + `recoverSave` + 重开 | 过滤激活、末格入护、离线自动售 × （写槽前失败、完整写槽后未写历史、写历史后未清标/未返回） | 故障瞬间 6 文件快照、恢复结果、恢复后鱼/钱/回执/离线报告/物理修订 | **阻断缺口（BLK-05A）：必须分别锁定“写槽前失败→唯一完整旧态”与“完整写槽后未返回→唯一完整新态且严禁回退”，不得笼统写“旧态或新态”。** | `UNASSIGNED`（实现者自测） |
| **R05** | 可构造（含历史 `importantEventIds`/`acquiredSpecialRodIds` 缺失 `UNKNOWN` 样本与裁剪边界） | `ApplicationApi`、`trimSaveHistory`、`validateSaveTransition`、`read.reports()` | 自动售、普通手售、首捕/纪录、重复特殊色、手锁、流水/报告裁剪 | `ledger`、`archives`、`offlineGold`、`acc.fishValueGold`、`acc.newFishAutoSaleGold` | 自动售仅 `NEW_CATCH`；普通手售不入离线广告基数；估值与现金分列；历史 `UNKNOWN` 与永久引用不被裁剪破坏。 | `UNASSIGNED`（实现者自测） |
| **R06** | **存在未授权消费者断点（BLK-02 / NB-06）** | `npm run verify:be001..be009`、`npm run verify`、新增 V2 Node/Cocos 消费者与 `dist` 冒烟 | V1 旧满仓反例回归、V2 Node/Cocos 类型编译与构建产物实际调用、RELEASE 拒绝 V2 开发包 | 各脚本退出码、子项计数、`dist` 冒烟输出、消费者兼容清单 | 原映射与 V1 回归通过；新入口确实消费本候选构建产物。**缺口（BLK-02/NB-06）：`MockApplicationApi.ts` 断点未闭环；需明确 Node/Cocos 实际 `dist` 冒烟，且不得把旧样本或夹具标为新行为 PASS。** | `UNASSIGNED`（既有回归优先 1017，新消费者由实现者自测） |

#### 4.5.2 L3 受影响专项 vs 发行验收边界（PM-004 G6）

- **边界定位合理**：本任务涉及公共契约（`contracts`）、配置校验（`game-config`）、核心结算状态机（`game-core`）及三槽持久化恢复（`game-application`），属于 **PM-004 G6.1 的 L3 重大风险受影响专项（非发行验收）**。
- **严禁混淆**：
  1. 既有 `verify:be001..be009` 与 `CP2-A`/`CP2-B`/`CP2-B-R1` 仅能作为 **V1 受影响回归对照**（或经满足 G6.2 四条件的 `REUSED_EVIDENCE` 声明），**绝不能将旧样本或旧夹具的通过标为 V2 新行为 PASS**。
  2. Node 环境下的 `tsconfig.cocos-consumer.json` 与 `dist/cocos/index.mjs` 冒烟仅证明 ESM/类型消费者兼容，**绝不等于** Cocos Creator 真实构建、微信开发者工具、真机、真实多标签页锁或发行验收通过（BE-009 `DEFERRED_ITEMS.md` §4 全部继续 `NOT_RUN`）。

#### 4.5.3 纸面候选 vs 未来真实类型 diff 界线（`EVENTS.md` 范围 ⑥）

经逐字节核对 `docs/interfaces/contracts.ts` 与 `packages/contracts/src/index.ts`（`025718fb` 均为 `15f46a5d9db188cd9b3a5764a5bec8a6902b6b0a`）：
- 当前两稿候选**未触碰**任何正式契约或公共类型文件，不构成既成契约修改。
- 但在获批进入设计补充文档（`docs/interfaces/24-*.md`）与双类型同步映射前，纸面候选尚有 **5 处不能直接映射的差异**：
  1. §2 代码块缺少 `export` 与精确增量挂载点（`Command`、`CommandReply.filter?`、`ReadApi.catchFilter()`、`GameState.fishing.catchFilter?`、`Attempt.filterAtCast?`）；
  2. `ErrorCode` 新增 `'FILTER_VERSION_CONFLICT'` 漏出类型块；
  3. `GameConfig['inventory']` 在正式契约中为内联对象类型，无独立 `InventoryRules` 导出接口，需决定是内联追加可选 `catchFilterLimits?` 还是抽取导出接口（后者需确认是否影响既有类型导出测试）；
  4. `FilterEdit['ACTIVATE']` 缺失世代与内容绑定字段（BLK-01）；
  5. `ReadApi` 新增必填 `catchFilter()` 与 `apps/game-client/assets/scripts/testing/MockApplicationApi.ts` 的所有权/编译协调方案尚未明确（BLK-02 / DEC-01）。

#### 4.5.4 Node/Cocos 消费者、6/8/4096 边界量测与旧脚本隔离详判

1. **Node/Cocos 消费者缺项（BLK-02 / NB-06）**：任务书 §5 #2 只提编译 `tests/backend/if-trade-filter/` 内新增消费者，未覆盖 `packages/game-config`、`packages/game-core`、`packages/game-application` 三包各自的 `dist` 与 `dist/cocos` 构建产物冒烟，也未显式登记并处理 `apps/game-client/assets/scripts/testing/MockApplicationApi.ts` 编译断点。
2. **6/8/4096 边界量测（NB-08，非阻断）**：
   - **已批准必验**：预设 6/7、规则 8/9、允许独立的 `4096/4097` 规范化单元向量（禁止捏造不可达鱼种）、最大合法样本实际存储大小及完整存档字节与读写开销汇报，均已在原两稿写明，**不因真实 12 鱼包无法构造 4096/4097B 样本而判阻断**。
   - **真正缺项**：① 规范化序列化须唯一绑定 `@idle-fishing/game-config` 的 `canonicalStringify` + UTF-8 `TextEncoder`；② “完整存档字节与读写开销”须明列包含 `SaveEnvelope.payload` 外层转义（双引号转义膨胀）后的单槽字节、三槽合计字节与 `writeReadBack` 耗时；③ 经实算真实 12 鱼包单条最长合法规则约 312B、8 条满配约 2,534B（远低于 4,096B），因此报告须诚实标注 `4096/4097B` 仅由独立规范化单元向量验证、未在真实 12 鱼包经 `ApplicationApi` 触达上限。
   - **新增建议（非已批准必验）**：建议（仅供负责人酌定）可在 `F08` 增设一条缩小 `maxBodyBytes` 的 `AUTOMATED_TEST` 隔离配置夹具端到端用例，以补验 `ApplicationApi → commands.ts → save-schema.ts` 的超限拒绝链；未经批准不得视为既定必验。
3. **旧脚本隔离缺项（BLK-05B，独立维持阻断）**：核对 `025718fb` 源码，`cp2-a.test.mjs:144`、`cp2-b/helpers.ts:211`、`cp2-b/r1/helpers-r1.ts:23` 均基于 `fileURLToPath(import.meta.url)` 硬编码写回仓库内 `reports/content/IF-CONTENT-P1-CONFIG/evidence/`（且 `cp2-a.test.mjs` 无环境变量开关、直接覆写旧诊断文件）。任务书 §5 #3 必须细化为“仓库外独立临时副本运行 → 仅复制输出到新专项 `evidence/` → 核验主工作区 `reports/content/IF-CONTENT-P1-CONFIG/` 零 diff”，避免执行时直接污染受保护历史归档。

---

## 5. 审核结论建议与返修前待负责人裁决项

### 5.1 独立审核建议

- **建议结论**：**需要返修**（相对 v0.2 技术结论**完全维持不变**；不建议在当前两稿原样状态下直接批准契约变更、类型映射或启动阶段 1 开发）。
- **核心依据**：两稿整体分层（阶段 1 仅一写一读、在途快照、末格即停、三槽与独立域隔离、L3 受影响专项思路）与已决 A～E、T1～T3 方向一致，但仍存在 **6 项阻断缺口**（`BLK-01` 换档后重递旧空方案确认无世代绑定、`BLK-02` `MockApplicationApi.ts` 消费者编译断裂与 `SIMULATOR` 用途漏判及 V1 Schema 隔离、`BLK-03` 物理路径别名重叠缺乏生产载体与 BE-009 D04/OBS-02 耦合、`BLK-04` 外层伪造 `PAUSED` 守卫与跨原因恢复满仓检查及规则交集/分账、`BLK-05A` `R04` 故障恢复期望态未绑定唯一旧态/新态、`BLK-05B` 旧脚本硬编码写回受保护目录隔离规程缺失）；原 `BLK-05` 中 `F08` 已移出阻断改列非阻断 `NB-08`。
- **边界重申**：本结论仅为只读独立审核建议，**不等于项目负责人裁决，不批准开发、契约映射、建枝、验收、冻结、合并或发布**；`BD_R1_REWORK_REQUIRED`、R2 暂缓、旧 CP1、其余八条及 `BE-010` 暂停边界维持不变。

### 5.2 交付负责人裁决与返修清单

1. **交接门禁状态**：`2623e9e91a1d5d78fdfe721d761076261a618636 → Gemini 本次接手` 的 PM-002 §5 交接说明已由负责人于 `2026-12-17 09:35:52 +08` 事后补充确认为 `NONE`（如实留痕、不倒签），待唯一代归档人 1017 归档本报告并远端读回核验后，负责人可据此进入正式裁决。
2. **请设计起草方按 `BLK-01`、`BLK-02`、`BLK-03`、`BLK-04`、`BLK-05A`、`BLK-05B`（及 `NB-02`～`NB-08`）修订两稿候选**，形成新固定候选后再行复审；修订时明确给出可直接供双类型逐字节映射的精确契约增量。
3. **请项目负责人一并裁决以下 3 项产品/工程口径（维持 v0.2 不变，供返修定稿，审核者不代选）**：
   - **`DEC-01`（对应 BLK-02）**：`ReadApi` 新增 `catchFilter()` 时，是否同步授权前端责任人在同一集成窗口更新 `apps/game-client/assets/scripts/testing/MockApplicationApi.ts`，或先在契约阶段明确过渡协调方式；
   - **`DEC-02`（对应 NB-01）**：V2 环境下未手锁的特殊色鱼，通过原有普通出售 `SELL_FISH`（非鱼市/鱼商）出售时，是维持“空 retain 下以手锁为准（无需 `confirmProtected`）”，还是普通手售也对特殊色强确认；
   - **`DEC-03`（对应 NB-04 / F07）**：满仓暂停后腾出 1 格、玩家未点「恢复」就执行换区（`CHANGE_REGION`）或换组（`CHANGE_SELECTION` / `RESTORE_PREFERRED_BAIT`）时，是要求**严格不自动开竿、不扣饵**（并明确原 `prepare` 保留还是清除），还是**显式确认沿用 CMD04/05 清除准备并立即开竿扣饵语义**并同步补写契约 §3 与 `F07` 正反用例。

---

## 6. 归档交接指令（致唯一代归档人 DeepSeek 4.1 Flash 1017）

- **归档前提状态**：`IF-CONTENT-P1-SIM-TRADE-PRECHANGE-REVIEW-AUTH-01`（`2623e9e91a1d5d78fdfe721d761076261a618636`）已授权 1017 作为唯一归档写入者；`2623e9e9 → Gemini 本次接手` 的 PM-002 §5 交接说明已由负责人于 `2026-12-17 09:35:52 +08` 事后补充确认为 `NONE`（已在本报告 §1.1 完整原话留痕、不倒签），且截至 `09:35 +08` 远端零漂移。本稿现为**完整可归档终稿**。
- **目标分支与允许写入范围**：`dev/if-content-p1-sim`（预期父提交 `2623e9e91a1d5d78fdfe721d761076261a618636`；写入前须重新核实远端 HEAD，漂移或冲突即停）。仅新增 `reports/content/IF-CONTENT-P1-SIM/TRADE_CONTRACT_PRECHANGE_INDEPENDENT_REVIEW.md`（**原样保存本终稿正文，不修改、不摘要、不改写任何结论与时间线**），并在 `reports/content/IF-CONTENT-P1-SIM/EVENTS.md` 末尾追加本报告归档索引事件（注明事后补充确认时间 `2026-12-17 09:35:52 +08` 及报告结论建议「需要返修」）。
- **核验门禁**：单父正常提交并推送，推送后从 GitHub 独立读回远端 HEAD、提交差异及全文确认一致；任一步失败立即标记 `GITHUB_SYNC_PENDING` 并停报，不推进依赖裁决。

---

**尾注**：本最终可归档报告（v0.3）完整保留了初审（`2026-12-17 09:01 +08`）、补正（`2026-12-17 09:25 +08`）与负责人事后补充确认（`2026-12-17 09:35:52 +08`）的真实记录，未倒签、未修改技术审查与裁决项、未触碰 Git 或运行任何构建/测试。交付即停，待 1017 按授权原样归档并远端读回核验后，由项目负责人就返修与 `DEC-01`～`DEC-03` 作出最终裁决。

补记（`2026-12-17 09:36 +08`）：后台远端读回已完成，`dev/if-content-p1-sim` HEAD（`2623e9e91a1d5d78fdfe721d761076261a618636`）、`main` HEAD（`0aa69bb6def04c666a94092d2dec12091864bca7`）、`EVENTS.md`（blob `1445f2b80c63314a3efd56956b0acae666aa7e2e`，与已读回含第 1240 行 `IF-CONTENT-P1-SIM-TRADE-PRECHANGE-REVIEW-AUTH-01` 的全文逐字节一致）及固定两稿候选（`109fd78914893bc1806b29b0b88024618e98b8de`、`cd0cb91b5a3b9166d0708826b1ecc8892adce373`）均零漂移。上述 v0.3 最终可归档报告全文有效，已停止并等待 1017 原样归档与项目负责人裁决。
