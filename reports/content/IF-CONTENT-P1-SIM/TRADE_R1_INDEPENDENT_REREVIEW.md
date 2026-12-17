# IF-CONTENT-P1-SIM · 交易契约 R1 只读独立复审报告

- **拟归档路径**：`reports/content/IF-CONTENT-P1-SIM/TRADE_R1_INDEPENDENT_REREVIEW.md`
- **复审性质**：只读限定范围复审（依据 `IF-CONTENT-P1-SIM-TRADE-R1-REVIEW-AUTH-01`，仅审指定四项；不写仓库、不建枝、不改文稿/契约/源码/配置/存档/UI、不运行构建/测试/模拟）
- **实际确认与复审时间**：`2026-12-17 10:38:27 +08`（Asia/Shanghai；远端实时核验同步完成，不倒签）
- **总体复审建议**：**需要返修**（**原六项阻断 `BLK-01`、`BLK-02`、`BLK-03`、`BLK-04`、`BLK-05A`、`BLK-05B` 与 `DEC-01`、`DEC-02` 均已「文稿闭合」**，但 `DEC-03` 在两稿中共同引入 1 项实质性逻辑自相矛盾 **`R1-BLK-01`**——有 `prepare` 时将“兼容”定义为与 `prepare.cast.selection` 五项全同导致“有准备时的合法兼容切换”在现行状态机下为数学空集，使 `V0.2 §5.3` 自相矛盾且 `R1 F07` 正向必验不可构造；仅需针对该单点做最小定点修订，无需重开已闭合项。本建议**不构成项目负责人裁决、批准、冻结或开发授权**）

---

## 1. 开审门禁核验、固定基线与身份声明

### 1.1 开审门禁与远端实时核验（`2026-12-17 10:38 +08`）

开审前已逐项完成实测核对，全部前提满足、零漂移：

| 核验项 | 预期依据 / `10:38 +08` 实际远端实测值 | 状态 |
| --- | --- | --- |
| 仓库与规范分支 | `Revee1106/idle-fishing` · `dev/if-content-p1-sim` | 一致 |
| 实际接手远端 HEAD（授权事件所在提交） | `a154d86ef0dab783c5e37951fb017e77cd7d4d85`（`IF-CONTENT-P1-SIM-TRADE-R1-REVIEW-AUTH-01`） | 一致，零漂移 |
| 治理 `main` HEAD | `0aa69bb6def04c666a94092d2dec12091864bca7` | 一致，零漂移 |
| 固定送审候选提交（非授权提交） | `07839d99abebba3f849130bb8a5f01e9bf373f95`（`07839d99..a154d86e` 唯一改动文件仅为 `EVENTS.md`） | 一致，零漂移 |
| 固定送审稿 1：`TRADE_CONTRACT_CANDIDATE_V0.2.md` | `07839d99` 与 `a154d86e` 均实算 SHA-256 `5494c00650580d72b0964bc25d6169e765f1e50fcfd074759d41b3856bd38244`（32,903 字节） | 逐字节一致 |
| 固定送审稿 2：`TRADE_STAGE1_TASK_R1.md` | `07839d99` 与 `a154d86e` 均实算 SHA-256 `c50cee31f609d389cd3b013125867530d713c82a3c7e7ba5d8da55711a45b3cc`（26,323 字节） | 逐字节一致 |
| 历史对照基线 | 原候选 `639b90d2c141aa47937806547b2bcb0b76db4bd1`；原 Gemini v0.3 独审归档 `4dcdff72f66c8c2bcb0e7e6f5c89036cba3b8dd8`；负责人裁决 `659a69069a678f4f7a06478698da7f3210750d1f`；CONFIG 关闭点 `025718fb204b07dab2bcfeeaeb6399b07c9edc16` | 均已读回并核对 |
| PM-002 §5 本次交接确认 | 负责人于 **`2026-12-17 10:38:27 +08`** 亲笔确认：「从 `a154d86ef0dab783c5e37951fb017e77cd7d4d85` 到 Gemini 本次复审接手，未同步事项 `NONE`。沿用已归档的 `IF-CONTENT-P1-SIM-TRADE-R1-REVIEW-AUTH-01` 只读复审任命。不授权写 Git、测试或开发。」 | 已满足（开审前当次确认） |

### 1.2 复审者身份、独立性与额度声明（PM-002 §2 / §4.4）

- **事前任命模型**：`Gemini 4 Neon（High）`（见 `EVENTS.md:1292` `IF-CONTENT-P1-SIM-TRADE-R1-REVIEW-AUTH-01`）。
- **实际平台选型与会话依据**：本会话平台设置变更通知明确显示 `Model Selection` 为 `Gemini 4 Neon (High)`，与任命一致；沿用原只读独审会话（`bc2b6614-f66d-43c6-bb4c-d545cc7139d6`），未切换模型；底层推理实例/路由内部标识不可见，记 **`UNKNOWN`**。
- **独立参与史**：核对 `EVENTS.md:1264-1298`（`DECISION-01`、`R1-DRAFT-ARCHIVE-01`、`R1-REVIEW-AUTH-01`），R1 两稿均由主控起草、由 DeepSeek 4.1 Flash 1017 原样归档于 `07839d99`；本执行者未参与 R1 两稿的起草、改动或实现。（平台侧跨会话全局日志不可直接查询，结合权威台账与本会话零编辑史确认满足独立性。）
- **额度与材料访问**：当前会话额度可用并完整完成四项只读复审；精确剩余额度不可见，照实记 **`UNKNOWN`**。全部远端/本地只读材料可读，零写盘、零测试运行。

---

## 2. 项 1：原六项阻断逐项复审结论

| 原阻断 | 复审结论 | 两稿具体位置 | 核验依据与相邻正反例 | 最小改动（若未闭合） |
| --- | --- | --- | --- | --- |
| **BLK-01** | **文稿闭合** | `V0.2` §2（L50–52）、§3.1（L95–108）、§3.2（L114, L119）；`R1` §4 `R03`（L69, L74）、§6（L97） | `FilterEdit['ACTIVATE']` 已补齐 `expectedIdentity: SaveIdentity`（`{generation,epoch}`）与 `bodySha256: Id`（`sha256HexCanonical(preset.body)`）并纳入 `requestHash`。串行队列内先核对入队会话、再核对 `expectedIdentity` 与当前可信身份/`state.saveEpoch`，早于序号、重放、修订与时钟检查。**相邻正反例**：① 排队后换档（会话不符）与 ② 换档后新档 `seq/expectedRevision/slot/version` 全同且将 `protectSpecial` 改为 `false` 重递旧确认（`expectedIdentity` 不符），两者均拒 `NOT_RUNNING / SAVE_EPOCH_CHANGED`，不消费序号、不推进、不提交；③ 同代同请求重放匹配身份与物理确认原样回旧回执；④ 同代摘要不符或空方案未传真返 `CONFIRM_REQUIRED`；⑤ 当前身份+正确摘要+`confirmEmpty:true` 作成功对照。 | 无（已闭合） |
| **BLK-02** | **文稿闭合** | `V0.2` §1（L20–25）、§2（L33–89）、§3.2 #1（L118）；`R1` §2（L34）、§3 `CP1`（L41）、§4 `V01/V04/R06`（L55, L58, L72）、§5 #2（L83） | ① 给出带 `export` 的完整类型增量与精确挂接表（含 `ErrorCode` 追加 `'FILTER_VERSION_CONFLICT'`、`CommandReply.filter?`、内联 `GameConfig.inventory.catchFilterLimits?`、无 `InventoryRules` 假定、`ReadApi.catchFilter()` 必填且不增旧 `ReadAccess` 必填回调）；② V2 用途在 `game-config`/应用/持久化三层贯通，仅允许 `DEVELOPMENT` 与 `AUTOMATED_TEST`，拒绝 `RELEASE`、`SIMULATOR` 及已验包换用途，保留 V1 实验包支持 `SIMULATOR`；③ V1 严格禁限额、过滤状态、快照、`reply.data.filter` 与 `FILTER_VERSION_CONFLICT`（配置拒 `CONFIG_INVALID`，存档拒 `SAVE_CORRUPT`，新命令返 `UNSUPPORTED_FEATURE` 不写 V2 字段）；④ `MockApplicationApi.ts` 已按 `DEC-01` 纳入同窗交接与阻断门禁。**相邻正反例**：V2 传 `DEVELOPMENT`/`AUTOMATED_TEST` 通过 vs `SIMULATOR`/`RELEASE`/换用途拒绝；V1 合法旧档与 `SIMULATOR` 通过 vs V1 混入 `reply.data.filter` 或 `FILTER_VERSION_CONFLICT` 拒 `SAVE_CORRUPT`。 | 无（已闭合） |
| **BLK-03** | **文稿闭合** | `V0.2` §6（L181–187）；`R1` §2（L29）、§4 `V02/V03/V04`（L56–58）、§6（L99） | ① 不改 V1 公共 `FilePort`，要求 V2 应用装配入口在接入 `ThreeSlotSaveRepository` 前强制绑定规范物理根/键命名空间、位置绑定 `FilePort`、唯一 `domain` 与锁（不仅在测试夹具检查），文件访问前拦截同址异名、同名异址、父子覆盖、别名/链接与路径逃逸，对旧域 6 文件零读/枚举/写/删；② 扫描所有未退役槽，任一不支持槽无论物理 revision 高于还是低于合法槽均拒 `UNSUPPORTED`/`VERSION_UNSUPPORTED`，禁回落、禁清档、禁自动迁移（并如实标注属未来读入器要求）；③ 明文限定 D04 历史账本兼容仅限 V1，V2 禁止触发 D04 重写，且所有加载/提交/恢复/新采纳入口遵循 BE-009 OBS-05 完整身份校验。**相邻正反例**：独立空域正常新建 vs 别名重叠拒开、旧域零访问；V3 槽高于 V1/V2 槽与低于 V1/V2 槽均拒不回落；V2 损坏账本不走 D04 兼容。 | 无（已闭合） |
| **BLK-04** | **文稿闭合** | `V0.2` §3.1（L110）、§4（L133）、§5.1–5.3（L143–171）；`R1` §4 `F02/F04/F05/F07/R02`（L60, L62, L63, L65, L68）、§6（L100） | 原 `BLK-04` 四项子缺口均已正面闭合：① 内层 `settle.ts` 与外层 `settlement.ts` 均须核验 V2 身份、结算前容量−1、结算后恰满、`filterAtCast` 判留、`fishId` 归 `WAREHOUSE`、零 `AUTO_SALE`、零 `pending`、合理 `prepare`、`phase=PAUSED/pausedFrom=PREPARING/pauseReason=WAREHOUSE_FULL`、`mustCommit=true`，拒绝已满入结/售新鱼/漏 `mustCommit` 伪造 `PAUSED`；② 手动与内部恢复共用门禁，统一重查时钟/存储、`pending`、实际容量、原原因与锁定引用，拦住 `OFFLINE_LIMIT`/`NO_BAIT` 叠加满仓绕过；③ 规则可行交集明确基于本档已披露可见集合（普通可见 + 已发现隐藏物种），`ONLY` 颜色明定存在量词（各自至少有一种符合其他条件的所选可见鱼种出现），`ONLY` 传 `normal` 入队前拒 `INVALID_ARGUMENT`；④ 同笔分账明定四边界（推进前/推进后/编辑后/开竿后），编辑净额 0 不与推进/补饵混账且不重复计入先前检查点。*注：`DEC-03` 中新增的“有 `prepare` 五项全同兼容”逻辑矛盾单列于项 2（`R1-BLK-01`）。* | 无（原四项子缺口均闭合；`DEC-03` 新引入的矛盾见 `R1-BLK-01`） |
| **BLK-05A** | **文稿闭合** | `V0.2` §6（L189–197）；`R1` §4 `R04`（L70, L76）、§6（L101） | 针对过滤激活、末格入护、离线新鱼自动售三种业务动作，按已证实故障切点严格绑定唯一允许业务结果：切点 A（标记未落盘或标记已落盘但目标槽未写且旧态可证）→ **唯一完整旧态**（不回滚先前已确认推进）；切点 B（目标槽完整写后读回且候选/相邻校验通过、历史未写）→ **唯一完整新态，不得回退**；切点 C（历史已确认、清标或返回前失败）→ **唯一完整新态，不得回退或补发**。明确排除“新旧皆可”，目标槽损坏/半写/冲突按原冻结协议阻断，保留六文件瞬间证据并逐项核对资产与回执。 | 无（已闭合） |
| **BLK-05B** | **文稿闭合** | `V0.2` §8（L223）；`R1` §4 `R06`（L72）、§5 #3（L84）、§6（L102） | 明文禁止在主工作区或仅靠换 `cwd`/环境变量/忽略规则运行旧 CONFIG 脚本（`cp2-a.test.mjs`、`cp2-b.test.ts`、`cp2-b-r1.test.ts`）；强制要求在**仓库外独立临时副本**核实实际路径/依赖/链接不回写主工作区后执行，`CP2-A` 诊断仅写副本、`CP2B_RUN`/`R1_RUN` 选副本内未占用 `runNN`，仅复制所需新证据至新专项 `evidence/`，并在前后核验主工作区原 `IF-CONTENT-P1-CONFIG` 跟踪/未跟踪文件、受保护清单与哈希均为零差异，越界即停报并保留现场。 | 无（已闭合） |

---

## 3. 项 2：`DEC-01`、`DEC-02`、`DEC-03` 落实核对

| 裁决项 | 负责人裁决原文要点（`EVENTS.md` `659a6906` L1269–1271） | 复审结论 | 两稿位置与一致性核对 |
| --- | --- | --- | --- |
| **DEC-01** | 先定前端兼容和同窗交接；实际前端改动另批 Gemini，禁止空实现或跳验。 | **文稿闭合** | `V0.2` §2（L81, L87, L89）、`R1` §2（L34）与 §3 `CP1`（L41）：保持 `ReadApi.catchFilter()` 必填不改可选；先登记 `createReadApi`、代理、`MockApplicationApi.ts` 及 Node/Cocos 消费者责任人与编译入口；CP1 同窗落地真实 V2 读取与 V1 `UNSUPPORTED_FEATURE`（不改旧 `ReadAccess` 必填回调）；前端实改仅限另获授权的 Gemini，V1 专用 Mock 如实返 V1 不支持不造假；缺授权/责任人/编译入口则窗口 `BLOCKED`，严禁空实现、类型断言、跳验或放宽 `tsconfig`。无越权改写。 |
| **DEC-02** | V2 普通手售含特殊色鱼时整批先确认；不改变手锁、自动售或市场规则。 | **文稿闭合** | `V0.2` §4（L137）、`R1` `F03`（L61）：普通手售沿用 `SELL_FISH{fishIds,confirmProtected}`，V2 下 `PublicFish.protected` 与出售判定共用「原手锁保护或 `colorId !== 'normal'`」；含未手锁特殊色的混合批未确认时整批拒 `FISH_PROTECTED`（零删鱼、零入账），确认后以最新有效序号/修订/精确 `fishIds` 重验全批（不复用旧批确认换鱼）；不改变手锁原确认语义（不额外要求先解锁），不改变自动售与未来鱼市规则，也不受 `protectSpecial` 开关/预设/在途快照削弱。无越权改写。 |
| **DEC-03** | 满仓腾位后换区/换组/恢复首选饵不自启、不扣饵、不买饵；原准备仍适用则保留，不兼容则拒绝此次切换且原态不变，显式停钓后才另选。 | **仍阻断（`R1-BLK-01`）** | **已落实部分**：`V0.2` §5.3（L167, L171）与 `R1` `F07`（L65）均已覆盖三条切换入口（换区/换组/恢复首选饵），禁止 `cancelCandidate → tryStartNow` 自动开竿、扣饵、买饵与抽样，不兼容返回 `LOCKED` 且保留原配置/偏好/准备/暂停，显式 `STOP_FISHING` 后可另选，无 `prepare` 时合法切换仍保持暂停。<br>**未闭合矛盾（`R1-BLK-01`）**：两稿均将“有 `prepare` 时的兼容条件”写死为「**拟采用的完整有效选择（地区、位置、竿、线、饵）与 `prepare.cast.selection` 五项全同**、锁定版本仍适用」，同时紧接着写「目标不变为 `NO_CHANGE`；**合法兼容切换只改下一竿选择，原准备快照和工作量不变**；合法但不兼容为 `LOCKED`」，且 `R1 F07` 要求验证「兼容保留原准备、进度和暂停；不兼容 `LOCKED`」。<br>**源码反证（`025718fb`）**：经查全仓仅两处写入 `fishing.selection`（`packages/game-core/src/engine/start.ts:188` 写入开竿选型，随后由 `settle.ts:198-206` 原样复制进 `prepare.cast.selection`；`commands.ts:597` 仅在取消在途/准备后改写）。因此**在所有存在 `prepare` 的合法可达状态中，`fishing.selection` 必然与 `prepare.cast.selection` 五项全同**！由此产生数学空集：<br>• 若 `next` 与 `prepare.cast.selection` 五项全同 ⇒ `next` 必与 `fishing.selection` 五项全同 ⇒ 命中 `commands.ts:595` 返回 **`NO_CHANGE`**（且 `RESTORE_PREFERRED_BAIT` 仅在 `preferredBaitId !== fishing.selection.baitId` 时可执行，其 `next.baitId` 绝不可能与 `prepare.cast.selection.baitId` 相同）；<br>• 若 `next` 与 `fishing.selection` 至少有一项不同 ⇒ 必与 `prepare.cast.selection` 不同 ⇒ 100% 命中 **`LOCKED`**。<br>结果：**“有 `prepare` 时的合法兼容切换”在两稿共同定义下是不可达空集**，导致 `V0.2 §5.3` 自相矛盾且 `R1 F07` 的“兼容保留原准备、进度和暂停”必验分支在真实状态机中无法构造！ |

### `R1-BLK-01` 最小修订与相邻对照（请负责人二选一拍板后定点修订，不扩围）

- **参考源码事实**：`packages/game-core/src/models/time.ts:86-96` 显示 `prepareWork(cast, outcome, failure, config)` 仅依赖 `cast.version`、`outcome`、`failure` 与 `cast.stats.agility`（来自 `rodId`），`commands.ts:579-584` 恢复时检查 `prepare.cast.selection` 的地区与钓位仍合法可用。
- **最小修订二选一**：
  - **方案 A（定义非空的“原准备仍适用”真兼容子集）**：在 `V0.2 §5.3` 与 `R1 F07` 将有 `prepare` 时的兼容条件修订为**允许不使已有 `prepare` 失效的字段变更**（例如：同锁定版本且同地区/同钓位，或仅更换鱼饵 / `RESTORE_PREFERRED_BAIT`（只检可用性不买饵）及不改变有效敏捷的竿/线，只更新 `fishing.selection` / `preferredBaitId` 供下一竿使用，保持 `prepare.cast`、`prepare.work` 与 `PAUSED(WAREHOUSE_FULL)` 不变，并明文说明 `save-validation.ts` 允许该状态下 `fishing.selection !== prepare.cast.selection`）；相邻正反例为：**正例**（有 `prepare` 时仅换饵或恢复首选饵 → 成功更新下一竿选型、原 `prepare` 进度与暂停保留、零扣饵/买饵） vs **反例**（换区/换钓位或换不兼容竿 → `LOCKED` 原态不变，须先 `STOP_FISHING`）。
  - **方案 B（坚持五项全同严格保守，同步删除自相矛盾表述）**：若负责人确认 `DEC-03` 本意即“只要存在 `prepare`，任何改变 5 项选型中任一项的切换均视为不兼容”，则在 `V0.2 §5.3` 与 `R1 F07` 删除“有 `prepare` 时合法兼容切换只改下一竿选择”的不可达分支，明确写死：① 存在 `prepare` 时，目标未变返 `NO_CHANGE`，任何实际改变 5 项之一的换区/换组/恢复首选饵均返 `LOCKED`（原态不变，须先 `STOP_FISHING` 放弃准备后才可切换）；② 无 `prepare` 时（如 `pausedFrom='IDLE'` 的满仓暂停），合法换区/换组/恢复首选饵成功更新选型并保持 `PAUSED(WAREHOUSE_FULL)`、零扣饵/买饵。

---

## 4. 项 3：两份 R1 文稿相互一致性核对

逐项对照 `TRADE_CONTRACT_CANDIDATE_V0.2.md`（`5494c006...`）与 `TRADE_STAGE1_TASK_R1.md`（`c50cee31...`），仅列影响授权范围内结论的核对结果：

| 核对维度 | 一致性结论 | 差异 / 说明 |
| --- | --- | --- |
| 类型与字段 | **一致** | `ReadApi.catchFilter()`、`FilterEdit['ACTIVATE']`（`expectedIdentity`、`bodySha256`、`confirmEmpty`）、`GameConfig.inventory.catchFilterLimits?`、`FishingState.catchFilter?`、`Attempt.filterAtCast?`、`CommandReply.filter?`、`ReadAccess` 保持无新增必填回调，两稿一致。 |
| 错误码 | **一致** | `CONFIG_INVALID`、`INVALID_ARGUMENT`、`UNSUPPORTED_FEATURE`、`NOT_FOUND`、`FILTER_VERSION_CONFLICT`、`CONFIRM_REQUIRED`、`LOCKED`、`NO_CHANGE`、`NOT_RUNNING (SAVE_EPOCH_CHANGED)`、`STALE_COMMAND`、`COMMAND_CONFLICT`、`STALE_REVISION`、`FISH_PROTECTED`、`WAREHOUSE_FULL`、`VERSION_UNSUPPORTED`、`SAVE_CORRUPT` 两稿一致。 |
| 槽 / 身份 / 摘要 | **一致** | 槽 1～6、全档递增 `nextVersion`（不占 `nextObjectSeq`）、`SaveIdentity={generation,epoch}`、`sha256HexCanonical(preset.body)` 及规范 UTF-8 字节口径一致。 |
| 版本与用途 | **一致** | V1 `(1, ifp1.config.0.1.0, engine.v0.3)` 保留 `SIMULATOR`；V2 `(2, if.filter.0.1.0, engine.filter.0.1)`、`pack.if.filter.dev`、`enabledFeatures=["catch-filter-v1"]` 仅限 `DEVELOPMENT` 与 `AUTOMATED_TEST`，拒绝 `RELEASE` 与 `SIMULATOR`；`package.json` 所引 5 个构建脚本经核 `025718fb` 全部存在。 |
| 容量与 `F08` | **一致** | `{maxPresets:6, maxRules:8, maxBodyBytes:4096}`、32 KiB 纸面上界、`canonicalStringify` UTF-8 字节长、允许独立 4096/4097 向量且小限额端到端仅作可选建议（非必验），两稿一致。 |
| 阶段顺序（CP0–CP3） | **一致** | CP0 只核对（含 `03c64fc6 → 025718fb` 祖先与差异基线检查）→ CP1 落地版本/存档/同窗必填读取与真实投影 → CP2 落地过滤写入/末格/手售确认/恢复 → CP3 离线/重放/R04/消费者与旧包回归，两稿一致。 |
| 验收断言与逻辑可执行性 | **共同存在 1 处实质矛盾（`R1-BLK-01`）** | 两稿在 `V0.2 §5.3`（L167）与 `R1 F07`（L65）**共同写入**了“有 `prepare` 时以 `prepare.cast.selection` 五项全同判定兼容”与“目标不变为 `NO_CHANGE`、合法兼容切换只改下一竿选择并保留原准备”的矛盾条款（详 §3 `R1-BLK-01`）。另有一处微小表述差异：`V0.2 §5.3` L167 提“锁定版本仍适用且三元组完全一致”，`R1 F07` L65 简写为“以锁定版本及……为准”，在修订 `R1-BLK-01` 时一并统一即可。 |
| 非阻断细微观察（`R1-NB-01`） | **非阻断** | `R1` §1（L5）写有起草时刻字句“两份 R1 文稿无归档 SHA”，归档提交 `07839d99` 已在 `EVENTS.md` 固定两稿 SHA-256；此属正常起草前留痕，不影响内容结论（后续修订定稿时顺手更新引用即可）。 |

---

## 5. 项 4：既定验收保留、`NOT_RUN`、`F08`、预算与验收边界核对

| 核对点 | 核对结果 | 依据位置 |
| --- | --- | --- |
| 既定 18 组是否完整保留、未降级 | **通过**。`V01–V04`（4 组）、`F01–F08`（8 组）、`R01–R06`（6 组）共 18 组全部保留，未删减或降低断言（仅 `F07` 存在 `R1-BLK-01` 构造性矛盾待定点修订）。 | `R1` §4（L55–72） |
| 18 组实测状态是否全部标 `NOT_RUN` | **通过**。两稿多处明确声明 18 组实测均为 `NOT_RUN`，无任何伪造 PASS 或以旧样本替代新行为。 | `V0.2` §8（L216）；`R1` L3、§4（L51）、§5（L78）、§7（L110, L112） |
| `F08` 4096/4097 向量与小限额端到端边界 | **通过**。两稿均允许 `4096/4097` 使用独立规范化单元向量、要求按真实包报告最大合法样本及完整存档大小/读写成本、明确“小限额端到端仅可选 NB-08，不新增必验”。 | `V0.2` §1（L27）、§8（L224）；`R1` §4 `F08`（L66） |
| 时间与证据预算是否仅作提案 | **通过**。`R1` §5.1（L91）明确标注「**建议、待批：** 单命令硬上限 900 s，正式验证总墙钟 3,600 s，自动重试 0 次」，未冒称已获批准。 | `R1` §5.1（L87–91） |
| 本轮非阶段 1 工程验收或发行验收 | **通过**。两稿均明确区分文稿返修、CP0–CP3 实施与发行边界，显式保留真实浏览器多标签、跨进程锁、微信文件系统与开发者工具、真机、真实广告 SDK、24 h 性能与正式发行为 `NOT_RUN`。 | `V0.2` L3、§2（L89）、§8（L226）；`R1` L3、§5 #4（L85）、§7（L110, L112） |

---

## 6. 汇总与总体建议

### 6.1 阻断 / 非阻断 / 缺证汇总

- **仍阻断（1 项）**：
  - **`R1-BLK-01`（`DEC-03` 兼容判定逻辑自相矛盾，导致 `F07` 正向必验不可构造）**：`V0.2 §5.3`（L167）与 `R1 F07`（L65）同时要求“有 `prepare` 时与 `prepare.cast.selection` 五项全同才兼容”、“目标不变返 `NO_CHANGE`”以及“合法兼容切换只改下一竿选择并保留原准备”。由 `025718fb` 源码（`start.ts:188`、`settle.ts:198-206`、`commands.ts:595, 597`）可证 `prepare` 存在时 `fishing.selection === prepare.cast.selection` 恒成立，使“有 `prepare` 的合法兼容切换”为数学空集。需负责人就上文 §3 **方案 A（定义非空真兼容子集）** 或 **方案 B（确认有 `prepare` 时任意 5 项变更均 `LOCKED` 并删除矛盾分支）** 拍板后，对 `V0.2 §5.3` 与 `R1 F07` 做定点最小修订。
- **已文稿闭合（不重开）**：
  - 原六项阻断 **`BLK-01`、`BLK-02`、`BLK-03`、`BLK-04`、`BLK-05A`、`BLK-05B`** 全部**文稿闭合**；
  - 负责人裁决 **`DEC-01`、`DEC-02`** 全部**文稿闭合**；
  - 项 4（18 组保留、`NOT_RUN`、`F08` 口径、预算提案、工程/发行边界）全部**通过**。
- **非阻断（1 项）**：
  - **`R1-NB-01`**：`R1` §1（L5）“两份 R1 文稿无归档 SHA”为起草前表述，后续修订顺手对齐已归档 SHA 即可。
- **缺证 / 未运行（`NOT_RUN`）**：
  - 全部 18 组必验（`V01–V04`、`F01–F08`、`R01–R06`）、既有 `verify:be001..be009` / `npm run verify`、`CP2-A`/`CP2-B`/`CP2-B-R1` 隔离复跑、Node/Cocos 构建产物冒烟及全部平台/发行门禁均仍为 **`NOT_RUN`**。

### 6.2 总体复审建议与停点

- **总体建议**：**`需要返修`**（限定为对 **`R1-BLK-01`** 的单点最小修订；原六项阻断与 `DEC-01`/`DEC-02` 已在文稿层收口，无需重做整轮或扩大范围）。
- **边界与交接**：本报告为只读独立复审原文，**不代替项目负责人裁决，不批准契约映射、建枝、实施或新一轮返修**；不写 Git、不跑测试、不启动阶段 1。原文交回即停，由已获授权的唯一归档写入者 **DeepSeek 4.1 Flash 1017** 在 `dev/if-content-p1-sim` 原样归档为 `reports/content/IF-CONTENT-P1-SIM/TRADE_R1_INDEPENDENT_REREVIEW.md` 并追加 `EVENTS.md` 索引与远端读回核验（失败标 `GITHUB_SYNC_PENDING`），随后停待项目负责人裁决。

---

交付完毕，已停止。
