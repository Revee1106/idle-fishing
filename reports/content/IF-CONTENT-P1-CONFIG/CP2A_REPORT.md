# IF-CONTENT-P1-CONFIG · CP2-A 报告（CP2A_REPORT）

- 状态：**本地全部必验通过；最终状态以 K2 推送与独立远端读回后的同步回执为准**（完成前不宣称 CP2A_REVIEW_READY）。
- 任务：IF-CONTENT-P1-CONFIG · CP2-A 配置可信性专项验收（TASK-CP2A.md；A01–A12 / K0–K2）。
- 执行时间：2026-12-15 10:19–11:0x Asia/Taipei（具体时分秒 UNKNOWN）。
- 性质声明：本报告为**配置层**证据（Schema/语义/哈希/版本/解析器/复现/历史回归）；**不代表**实际玩法、概率、经济、捕获、存档、广告可用性、真机或发行通过。运行层验证属 CP2-B/SIM，未执行（NOT_RUN）。

## 1. 执行身份

| 项 | 记录 |
|---|---|
| 模型 | DeepSeek 4.1 Flash 1017（负责人当次确认选型符合；子档不可自省 = UNKNOWN） |
| 宿主 | Qoder Desktop 公司电脑会话（QoderCN，实例标识 UNKNOWN）；额度快照 UNKNOWN |
| 角色 | CP2-A 唯一事务执行者（专项测试、回归、复现、证据、Git）；实现者，不能自审 |
| 主控/独审 | GPT-6.2 主控预审；独审 UNASSIGNED 不变 |
| 工具链 | node v24.20.0 / npm 11.4.2（与 DECISIONS 一致）；固定锁 npm ci（added 7 packages，锁未变） |

## 2. 固定基线

| 项 | 值 |
|---|---|
| 仓库/分支 | https://github.com/Revee1106/idle-fishing · dev/if-content-p1 |
| 接手时远端 HEAD | 9c2442492f4a5b94ce6335ea578571e5a3ada1f1（任务书一致） |
| 负责人固定接手父基线 | c6f89438ff40b1c0c1f17948821a7ca5f75e59e0（= 9c24424 父提交） |
| CP1 固定产物候选 | 699846174aff8d575a96938cb094cefbbf226137；交付回执 9b4940df1b2c8ba19ec993ee915042faa12d8afd |
| main | 3c5e8c3dd9bd3ccee3f6b9d82e9da145923b0836（未变） |
| 技术/设计基线 | 7a634657e3d404ecef0137f70910b3de1aa7eea5 / 7e081c66757fc69a4359785bce5cf7a5f3f8c63e（v0.24） |
| 固定实验包 contentHash | c0c27879ecc365633dbc1fe62927a82f2a9f74cf9d518b39114e5bf9d793b6ab |
| CP1 指纹复核 | 三源 6e07f679…/ca1946f6…/426914218…；三产物 7b81ee77…/327448fb…/d15f6229…；工具 1f20139f…（全部与 CP1_MANIFEST 一致） |

## 3. 工作区状态

- E:\idle-fishing-content（公司电脑），接手时 clean、stash 0、HEAD 9b4940d；经 `git merge --ff-only` 快进至 9c24424（未 reset/rebase/force）；ahead/behind 0/0。
- 未触碰其他工作区；无存档/正式运行时操作。

## 4. 检查点与同步（K0/K1/K2）

| 检查点 | 本地提交 | 远端核验（ls-remote + fetch 读回） | 状态 |
|---|---|---|---|
| K0 接手声明+基线 | `b880bf03662f6fddf111cc925caca71de1a11071`（EVENTS HANDOVER-03；evidence/cp2-a/00/01） | 远端 = b880bf0；EVENTS 含 HANDOVER-03；01 证据读回一致 | PASS |
| K1 专项测试 A01–A10 | `75dbcd14fa6294b69d8efc0edba4e7e0051b7823`（测试入口 + 03 日志 + 75 份逐例诊断 + 迭代留痕） | 远端 = 75dbcd1；测试文件与 03 日志读回一致 | PASS |
| K2 回归/复现/报告 | 本报告所在提交（SHA 以外部 ls-remote 为准，见 EVENTS 同步回执） | 本提交推送后独立核验（回执事件记录） | 见回执 |

## 5. A01–A12 验收结果（摘要；逐子用例见 CP2A_MATRIX.md）

| 项 | 结果 | 关键证据 |
|---|---|---|
| A01 固定包正向 | PASS：ok=true、ERROR=0、唯一 CFG_WARN_EXPERIMENT_PACK；inspect=validate；快照深冻结；身份/22 摘要/总哈希/输入不可变 | diags/A01.json |
| A02 RELEASE 隔离 | PASS：CONFIG_INVALID + CFG_RELEASE_EXPERIMENT、无快照；RELEASE resolver 拒绝注册（size=0）；未生成 experiment=false 包 | diags/A02*.json |
| A03 严格解析/完整性 | PASS：JSON_DUPLICATE_KEY/JSON_PARSE、CONTENT/COLLECTION_HASH/COUNT_MISMATCH、缺集合/顺序、版本不一致、schemaVersion=2、feature、legacy 全部按预期拒绝；canonical 与 UTF-16 顺序正向。experiment mismatch 不新造（REUSED_EVIDENCE：be-001/config-manifest.test.ts:80 经 A11 通过） | diags/A03-*.json |
| A04 字段/引用 | PASS：REF_MISSING、CFG01_ID_KEY_MISMATCH、SCHEMA_REQUIRED/UNKNOWN_FIELD；**tanks.spaceUnits 数字 30→SCHEMA_TYPE、"30"→ok** 为本轮独立新实测（非 CP1 原始日志补造；CP1-OBS-02 保持 EVIDENCE_GAP） | diags/A04-*.json |
| A05 容量/成就 | PASS：链根/分叉/容量（真实路径由初始档派生）、stage 间隙/重复、鱼缸零空间/循环/降级；固定链与成就正向基线 | diags/A05-*.json |
| A06 初始免费路径 | PASS：FREE 唯一/零价、初始竿距/线长/位置、FREE 上架、重复商品（canonical 键序在 worm 处报告）、消耗饵价格；9 钓位实际捕获性 NOT_RUN（SIM/ISS-006） | diags/A06-*.json |
| A07 鱼类/重量/资源键 | PASS：档位错位/间隙、普通色权重/倍率/XP、shapeAlpha；设计断言（12 鱼档表、31 零档、池塘青鱼≤10000g、R5 青鱼 RECORD=0、R4 保留、65/19、12 独立普通色键、4 特殊键）；零档恢复受控反例=通用 API 合法（设计断言另证） | diags/A07-*.json |
| A08 事件/条件/保底 | PASS：条件作用域、奖励环、事件挂载/修改器范围、pity 指向普通竿/递减曲线、日相间隙、天气权重、事件时长；设计断言（沉湖 eligible 地区/成功/未拥有同构、claimKey、GOLD 50、传承无重复转换、成就条件结构）；运行语义 NOT_RUN（CP2-B） | diags/A08-*.json |
| A09 全局参数边界 | PASS：休眠广告全值断言；时区/广告时长/扩展上限/离线起止/自动保存/库存零值/时长顺序/三角均值/曲线顺序/STAGE_WORK（不可安全量化边界）/WAIT_RATE（1e11 溢出）/SUSTAIN 认证负向；真实广告与离线行为 NOT_RUN | diags/A09-*.json |
| A10 版本解析器 | PASS：未激活抛错、register 不激活、activate、同版同 hash 幂等、同版异 hash（先验证变体真合法）拒绝、size/current 不变、未知版本无回退、内存次级版本合法切换 | diags/A10-*.json |
| A11 历史回归 | PASS：npm run verify:be001 EXIT=0；tests=199 pass=199 fail=0 skipped=0；wall 59.45s；未改旧测试/fixture | evidence 04 |
| A12 固定复现 | PASS：build-pack.mjs --out evidence/cp2-a/repro（新隔离目录）EXIT=0；三产物逐字节一致；22 摘要/总哈希/源与工具指纹不变 | evidence 05、repro/ |

**CFG01–CFG10 覆盖**：每项均有本包真实正向（A01 及设计断言）与至少一项实际语义负向（映射表见 CP2A_MATRIX）。

## 6. 配置层与运行层的区别

- 本轮仅证明固定实验包在真实 ConfigApi（SIMULATOR）下的结构/语义/哈希/版本可信性，以及历史配置回归与产物可复现。
- 捕获取率、概率分布、经济曲线、软保底累计与关闭、成就现场触发、事件原子结算、广告真实不可用与拒绝、离线/存档实际行为、9 钓位实际可捕获性：均 **NOT_RUN**，移交 CP2-B/SIM，不冒称通过。

## 7. 版本隔离与 RELEASE 拒绝

- 同一实验字节在 RELEASE 用途返回 CONFIG_INVALID + CFG_RELEASE_EXPERIMENT（无快照）；默认 RELEASE resolver 拒绝注册该快照；SIMULATOR 正向对照通过。
- 未生成任何 experiment=false 的 IF-P1 包；正式版合法正向仍 NOT_RUN（未授权）。历史回归自带的 RELEASE 夹具用例原样通过，不构成新的非实验发布包。

## 8. 固定配置复现与零差异

- 复现产物与 CP1 固定候选 `cmp` 逐字节一致；contentHash=c0c27879…；三源与工具 SHA-256 与 CP1_MANIFEST 全同。
- 保护路径（config/**、tools/**、packages/**、apps/**、docs/**、tests/backend/**、根构建/锁/CI）相对 CP2-A 基线 9c24424 零差异；本轮新增仅 tests/content/if-content-p1/config/cp2-a/**、reports/content/IF-CONTENT-P1-CONFIG/{CP2A_REPORT.md,CP2A_MATRIX.md,evidence/cp2-a/**,EVENTS 追加}。

## 9. 失败、观察与未完成事项

- 必验失败：无。
- 测试脚本迭代（按任务书保留原始失败）：首跑 6 项失败为脚本对固定契约的表述错误（canonical 排序键导致的 offers 迭代顺序、checkChain 派生路径、stage-work 量化 clamp 语义、wait-rate 溢出量级、A06/A08/A09 null 原型与字面量 deepEqual），修正仅限测试白名单；原始输出与修正前诊断保留于 evidence（02-k1-node-test-run1-pre-fix.txt / run2-pre-fix.txt / diags-run1-pre-fix/）。
- CP1-OBS-01～03 原样保留（历史同步门禁偏差、首次 Schema 失败原始证据缺口 EVIDENCE_GAP、工具加固观察）；未删除、未关闭。
- GAP-04/05/06 资料缺口、GAP-07/08/09/13 运行验证、GAP-10/11/12、ISS-005（PRODUCTION_UNBOUND）/ISS-006 全部保留；BE-010 保持暂停。
- 未完成：CP2-B、CP3、SIM、P2、正式独审、冻结、合并、tag（均未授权）。

## 10. 候选与远端

- 固定实验产物候选：CP1 `699846174aff8d575a96938cb094cefbbf226137`（本轮只读引用，未变更）。
- 本轮交付提交：K0 `b880bf03662f6fddf111cc925caca71de1a11071`；K1 `75dbcd14fa6294b69d8efc0edba4e7e0051b7823`；K2 提交 SHA 与同步回执见 EVENTS 追加（提交不能自引用）。
- 实际远端 dev/if-content-p1 HEAD 以每次门禁的 `git ls-remote --heads origin` + fetch 读回为准；main 保持 3c5e8c3。

## 11. 待同步事项与下一道门禁

- 待同步项：NONE（K2 提交经推送并读回后由同步回执事件确认；若网络中断则按 GITHUB_SYNC_PENDING 停止）。
- 下一道门禁：GPT-6.2 主控预审 → 负责人裁决与 CP2-B 单独授权。CP2-A 通过不代表 CP2 整体关闭；不得自行开始 CP2-B、CP3、SIM、P2、BE-010、独审、冻结、合并或 tag。
