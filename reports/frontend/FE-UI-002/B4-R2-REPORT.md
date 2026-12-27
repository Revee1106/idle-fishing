# FE-UI-002-B4-R2 交付报告（脱敏版）

- **状态**：`FE_UI_002_B4_R2_READY_FOR_OWNER_PREVIEW`（交付即停，等待主控预审及项目负责人试玩裁决）
- **规范分支**：`dev/fe-ui-002`
- **固定源码及测试候选**：`dc171782c2bd8671d3c11e39568cfbb5cfb85471`（根 tree `e7ab4f30aeaa31fa5bd3faffbc2108be0ebfaf2b`）
- **UI-001 第一版设计候选**：`027fe25b21d6c136c1bcf1c93102bc01a612556f`
- **BE-009 冻结核心候选**：`03c64fc6e1057c9cee8c813450d1b43b447384f4`
- **最近核验 `origin/main` HEAD**：`3845f911eab7eb7ee9e1163aa9ce63c12786900e`
- **最新正式授权**：`OWNER-B4-R2-PRECHECK-13 / B4-R2-AUTH-14`（提交 `b2b9b8bbcc1ff314da2a85bc54663c2537385ffd`，唯一父提交 `98322e0dedaa63771d9153f55cd9dda69a342b15`）
- **最新接手登记**：`HANDOFF-B4-R2-12`（提交 `55be5ec029ccda9a20aa69371bc9dad8488486af`，唯一父提交 `b2b9b8bbcc1ff314da2a85bc54663c2537385ffd`）
- **综合独立审核**：`UNASSIGNED`（双阶段内部复核不具独立审核效力）
- **无需离线包**；未启动 R3、综合独审、冻结、合并、tag、真机调试、上传、预览分发或发布。

---

## 1. 模型分工与执行纪律（`ROLE-B4-R2-02`）

- 宿主：Windows 11 Pro x64（新电脑环境，锁定工具链 Node.js `v24.20.0` / npm `11.4.2` / TypeScript `5.9.3` / Cocos Creator `3.8.8` / 微信开发者工具 `2.02.2612242 Nightly` / Python `3.13.18` / Pillow `12.2.0`）。
- 会话标识：`c62354b0-05da-4c37-8036-50519fb4dde5`。
- 双阶段分工（自 `AUTH-03` 生效）：
  - `gemini-4-neon-high`：仅依据脱敏材料负责规划及仓库外脚本完整静态复核与锁版，不操作终端、不读写文件、不取证。
  - `gemini-helium-high`：独占终端、文件读写、脚本编写、执行、取证、提交、推送及远端核验。
- 额度状态：双阶段选型已核对，额度可用，精确余额 `UNKNOWN`。
- 仓库写入严格限定于 `reports/frontend/FE-UI-002/`；全部隔离 Git 工作树在 `AUTH-10`～`AUTH-14` 期间未作任何操作（含检查状态）。

---

## 2. 授权与接手链完整记录

| 节点 | 提交 SHA | 备注 |
|---|---|---|
| 原 B4-R1 固定候选 | `8eaf75a9aa353264f407bee472516f0ad63b83c7` | R2 起点参考 |
| `B4-R2-AUTH-01` | `305c11be3c67ccafd21222c7b484378a1109360a` | 负责人批准启动 B4-R2 最小范围整改 |
| `B4-R2-AUTH-02` | `cd30798fa225e1a6beed76c34ab84d4b03475bb3` | 方案 2 改进版：增许定点修 `FormalAppController.ts` |
| 固定源码及测试候选 | `dc171782c2bd8671d3c11e39568cfbb5cfb85471` | 根 tree `e7ab4f30aeaa31fa5bd3faffbc2108be0ebfaf2b`，后续全程未改源码 |
| `B4-R2-AUTH-03` | `6330d19fe1f1657df3a38dba5e20a2fa3375baeb` | `ROLE-B4-R2-02` 双阶段分工生效 |
| `B4-R2-AUTH-04` | `4d4b12d8e60ee4eea49b2b73471a96f9b8bc064a` | 方案 A 改进版（隔离树 + 35 文件原始字节核验） |
| `B4-R2-AUTH-05` | `488acc49a62ad09bcfcc35b94d4bde3265d69738` | Step 2 修正版授权 |
| `B4-R2-AUTH-06` | `e766abe54daa018f6d4f4d5412698cec19918eb8` | 单条原生命令纪律 |
| `B4-R2-AUTH-07` | `b8b5dc4faf6ba3fa54436f4a542f1a11b84c7e00` | 方案 1 改进版（精确 35 路径 `git add`） |
| `B4-R2-AUTH-08` | `cc64daec8fd73556dce792c12ecac77556194fff` | `HANDOFF-B4-R2-07` = `c6dd2a846594d7c739d83562e6ab6111bd64205c` |
| `B4-R2-AUTH-09` | `7174b7bd673dab33a105b06353eac2b78d55bf6f` | 只读查因 `DIAG-01`（`HANDOFF-B4-R2-08` = `ceb59923...`） |
| `B4-R2-AUTH-10` | `d7fb0df7538159822714c7df283bf21ee9dd0c2f` | Web favicon 测试托管修复与完整验证（`HANDOFF-B4-R2-09` = `b2488c82...`） |
| `B4-R2-AUTH-11` | `a8e7ba9b7ff615c03d0dd00397baf300dc1e7138` | 只读查因 `DIAG-02`（`HANDOFF-B4-R2-10` = `804deed3...`） |
| `B4-R2-AUTH-12` | `19af0e3392150784456c439ae80214baca1513e1` | 方案 A + 正式确认 T2 委托（`HANDOFF-B4-R2-11` = `8a3fb6f7...`） |
| `B4-R2-AUTH-13` | `585321d5013eba158ea21e383a3c0ad17ec5e2bf` | 第十次推送停机与单次同步恢复归档（`GITHUB_SYNC_PENDING` 解除） |
| `B4-R2-AUTH-14` | `b2b9b8bbcc1ff314da2a85bc54663c2537385ffd` | 方案 2 改进版：`v3` 审计与唯一新增实测前 `T3` 补采 |
| `HANDOFF-B4-R2-12` | `55be5ec029ccda9a20aa69371bc9dad8488486af` | 本轮正式接手登记（推送并独立远端读回通过） |

---

## 3. 全部十一次停机、两次只读查因及流程偏差完整台账

| 序号 | 事件 | 核心事实与处置（保留原记录，不追溯授权） |
|---|---|---|
| 1 | `BLOCK-01` | 删除取消后旧挑战凭证仍可穿透控制器 -> `AUTH-02` 批准定点修复 `FormalAppController.ts` 并固定于 `dc171782`。 |
| 2 | `BLOCK-02` | `94a91098..dc171782` 期间测试超次（17 次调用）与 5 次宿主中断 -> `AUTH-03` 确立双阶段模型分工。 |
| 3 | `BLOCK-03` | `AUTH-03` GAP-04 `run1..6` + LF/CRLF 导致 `wx-v1-dev` 校验 `15/17` 失败 + 笔误（`fe-ui-003`→`fe-003`、`17 PASS`→`15/2`）-> `AUTH-04`。 |
| 4 | `BLOCK-04` | `AUTH-04` 4 次非零退出（导出缺失、PowerShell 反引号、`step2_audit_logs.mjs` 字段不匹配）-> `AUTH-05`。 |
| 5 | `BLOCK-05` | `AUTH-05` 组合命令接 `Select-Object -First 25` 退出 1 及规划阶段终端越界 -> `AUTH-06` 单条原生命令纪律。 |
| 6 | `BLOCK-06` | 二进制还原后 35 项 `' M '`、只读诊断、GAP-04 原位覆盖/恢复及 `HANDOFF-06` 脚本/结果 SHA 互换笔误 -> `AUTH-07` 方案 1 改进版 + `HANDOFF-07` 勘误。 |
| 7 | `BLOCK-07` | `phase4_pre_verify_inputs.mjs` v1（`48610E33...`）于 L38 退出 1（缺 6 行导入并回填工具链）-> `AUTH-08` 核实未消耗正式校验额度后，编写 `v2` 并通过 Neon 复核。 |
| 8 | `BLOCK-08` | `AUTH-08` Web `task-2490` 退出 1 于 L500，仅因测试托管 `GET /favicon.ico` 404 -> `AUTH-09` 只读 `DIAG-01`（同时记录 `+108` vs 单笔 `+76` 统计偏差及只读检查隔离工作树偏差）-> `AUTH-10`。 |
| 9 | `BLOCK-09` | 首次 `wechat_t3_audit.mjs`（v1 `99068502...`）于 L88 退出 1（仅根目录 `debug.log` 未入白名单，未生成 `t3-audit.json`，删除/修改及配置未评估，保留首次 `EVIDENCE_GAP`）-> `AUTH-11` 只读 `DIAG-02`（同时记录 `HANDOFF-09` `+144` 累计 vs 单笔 `+105` 勘误、`T2` 代填 AppID 未提前正式归档偏差，随后 `AUTH-12 §1` 正式确认接受）。 |
| 10 | `BLOCK-10` | `HANDOFF-B4-R2-11`（`8a3fb6f7...`）首次推送因 TLS 握手异常退出 1 -> `GITHUB_SYNC_PENDING` -> 负责人授权 `AUTH-13` 单次补推成功并由主控归档于 `585321d5`。 |
| 11 | `BLOCK-11` | `AUTH-12` `wechat_t3_audit_v2.mjs`（`1D21B2F1...`）于 `14:55:24.783Z` 退出 1：已先保存 `138,170 B` 脱敏 JSON（`bc02e97b...`），`591/591` 代码资源 0/0/0 差异，但误因 `replacementCharRatio = 0.012346 >= 0.01` 拒绝严格 UTF-8 的 Chromium 日志；同时诚实登记 **退出 1 后执行了 4 次主动 `read_file` 补读**（遵循旧计划 Step 1.4，但违反 `AUTH-12 §3.1` 且与回执首句措辞矛盾，无追溯授权）-> `AUTH-14` 批准 `v3` 并新增唯一一次实测前 `T3` 补采。 |

---

## 4. 整改项与原验收矩阵闭合情况

| 编号 | 结论 | 关键证据与说明 |
|---|---|---|
| `B4-R1-DEFECT-02` | **PASS** | 欢迎明信片与历史简报面板统一使用**「暂停时长」**，数值与 `完整明细` 对账一致；Web（`AUTH-10`）及微信三尺寸（`320×568`/`360×640`/`430×900`）真图均已核验。 |
| `B4-R1-GAP-04` | **PASS** | `dc171782` 于 `FormalAppController.ts` 实施当前有效删除挑战匹配校验（取消后旧凭证/无挑战/不匹配均被控制器拒绝、不转交应用层，不维护无界撤销集合）。`GAP-04` 固定脚本（`cdabcb9c...`，结果 JSON `c9cb7f3b...`）完成同域新世代生效后迟到回执隔离验证。**协议边界声明**：应用层 `ApplicationApi` 直接调用边界仍如实保留，未宣称已实现全局凭证撤销。 |
| `B4-R1-GAP-05` | **PASS** | 自动化及微信 `430×900` 实测完成受保护鱼单卖二次确认（`出售受保护鱼获确认`、`confirmProtected=true`、准确 `25 金币` 报值、`400 → 425 金`、`8/8 → 7/8`）。 |
| `B4-R1-GAP-06` | **PASS** | `AUTH-08` Web FAIL（仅 `/favicon.ico` 404）完整保留为 `auth08_web_gap06_fail_realtime.json` 及 3 PNG。`AUTH-10` 核实原包零 favicon 依赖后，仅在仓库外测试托管 `serve_web_auth10.py`（`F1D36241...`）对精确 `GET /favicon.ico` 返回固定候选已有 `favicon_source.png`（Git blob `f70f2c59...`，`5,342 B`，`200 image/png`）。唯一完整验证（`run_b4_r2_web_gap06_auth10.mjs`，`D9004262...`）`EXIT=0 / PASS`：`1,114` 条响应、0 控制台/运行时/日志/HTTP/网络错误、`fishIds=8`、`controlledDuplicateShow` 零新增零误弹、单次新报告弹出+确认、`firstClickHitFourth=true`（`report:5`）、停钓持续阅读 `13,885 ms`（`nextSeqDelta=0`, `resets=0`）、垂钓中持续阅读 `13,969 ms`（`nextSeqDelta=0`, `resets=0`, 金币 `613→799`, 等级 `7→8`）。 |
| `B4-R1-OBS-01` | **PASS** | 已完成历史日志、临时 tsconfig、实际 `fe-003` runner 路径（`tests/frontend/fe-003/run-fe003-tests.mjs`）及全部笔误勘误（见 `auth06_pre_reval_log_and_5records_audit.json` 与 `b4_r2_audit_and_deviation_summary.txt`）。 |
| `B4-01～B4-10` | **PASS** | 全部 UI、美术、存档安全、弹窗防穿透、策略脏态保存、BE-010 权益暂停说明、三尺寸、Web 持久化与微信隔离复核闭合。 |

---

## 5. 额度台账与工程校验结果

- **类型检查与自动化（`Step 2 v2`，`b9d5d7e0...`）**：`01-tsc` `273` 文件 / `0` 错误；8 组自动化 **`85/85 PASS`**（`0 fail / 0 skip`）。后续未重跑。
- **隔离复核树与 35 文件方案 1 改进版（`AUTH-07`）**：根 tree `e7ab4f30...`，精确 35 路径 `git add` `1/1 PASS`（`auth07_phase3_precheck_before_add.json` / `auth07_phase3_postcheck_after_add.json`，无二进制索引文件入库）。
- **仓库外预核 `phase4_pre_verify_inputs_v2.mjs`（`3B1C2157...`，Neon PASS）**：`1/1 PASS`（`wx-v1-dev` `739/739` + `719` 暂存 `5,714,771 B` / `18b2bc44...`；`web-mobile-fe003-dev` `735`；`web-mobile` `733`；`wechatgame` `739`）。
- **四目标正式产物复核（新增构建额度全程为 0，各原剩余 `1/1 PASS`）**：
  - `wx-v1-dev`：`OVERALL: PASS`（`17/17`，静态 `12/12`，`592` 文件 / `6,742,788 B` / `07ea8295555738ba0291b4feee22b0751c478bed5a39c857241a681939ecf353`；`NEG-01～03` 均精确命中预期原因）。
  - `web-mobile-fe003-dev`：`PASS`（`12/12`，`587` 文件 / `6,821,862 B` / `f224adba...`）。
  - `web-mobile`：`PASS`（`12/12`，`587` 文件 / `6,800,084 B` / `75a9ccdf...`，`PRODUCTION_UNBOUND`）。
  - `wechatgame`：`PASS`（`13/13`，含 `wechat_static_audit: PASS`，`599` 文件 / `6,731,660 B` / `3428307f...`，`PRODUCTION_UNBOUND`）。
- **五份原始构建记录前后指纹（无重散列，前后精确一致）**：
  - `build-record.json`（`306,889 B`）：`cfe5b72556425ee8fea65908ffd2788e4741bff7d3973903d96dc4d0bf9b9bb6`
  - `verify-report.json`（`4,030 B`）：`142b4970f1d39c67ecb67c71aca5cdf4dd7cf21ae28193205ffb9673ad80a351`
  - `fe003-artifact-provenance-web-mobile-fe003-dev.json`（`127,684 B`）：`72b78dd61a4aa0f552342b4fd7b9ce756475360221fc2dc13b11853872e3c090`
  - `fe003-artifact-provenance-web-mobile.json`（`127,623 B`）：`8361fbaefe15f914e4e0a2c70fb075612812bc03ac9f4beae0b94edaf210dccf`
  - `fe003-artifact-provenance-wechatgame.json`（`132,690 B`）：`7e1f945af3d7cb979d6750750007715ab899a1046152666c1bd44b6034779e87`
  - **证据边界 (`EVIDENCE_GAP`)**：采集前时刻可证为 `2026-12-27T07:35:08.899Z`，采集后 SHA-256 来自 `AUTH-08` 会话 `Get-FileHash` 输出但精确毫秒时间戳 `UNKNOWN`。
- **微信审计额度台账**：
  - `T1` / `T1-work` / `T2`：`1/1 PASS`（不重做）。
  - 首次 `T3`（`v1`）：`FAIL`（L88，原时点 `EVIDENCE_GAP` 保留）。
  - `AUTH-12` `T3` 补采（`v2`）：`1/1 FAIL`（保留）。
  - `AUTH-14` `T3` 补采（`v3` `E9C77319...`）：**`1/1 PASS`**（累计补采 `2/2`）。
  - 独立 `T3-POST`（`v3` `E9C77319...`）：**`1/1 PASS`**。

---

## 6. 微信 `T1 → T2 → T3(v3) → 三尺寸 → T3-POST(v3)` 全链核验

### 6.1 `T3(v3)` 实测前与 `T3-POST(v3)` 实测后一致性（锁定脚本 `E9C773190EA86A2EA4642153FBD4632905D333AE3E8B1A1599D8559DA648A62D`）

- 两次均 **`EXIT_CODE=0`、`PASS`、`FAILURES=[]`**，且同进程内先写出完整脱敏 JSON 再直接向 stdout 输出安全摘要（**零失败后补读**）。
- **原 `T1` 完整性**：`592` 文件 / `6,742,788 B` / `07ea8295555738ba0291b4feee22b0751c478bed5a39c857241a681939ecf353`，`appidIsTourist = true`。
- **全部 `591` 个游戏代码与资源文件**：相对 `T1-work`、`T2` 及 `T3` 均 **`0 added / 0 deleted / 0 modified`**；`T3-POST` 相对 `T3` 同样 `debugChanged=false`、`cfgChanged=false`、`privChanged=false`。
- **`AUTH-12` v2 连续性**：`T3(v3)` 相对 `v2` 快照 `594/594` 零差异。
- **`debug.log` 核源（不采用单一解码或比例阈值放行）**：
  - `3,599,904 B`，`sha256 = 293f19fd23856f3a4bbaae33fb9b49632a3570d5c2ec4d9575d30c7241c1af7b`（与首次 `T3`、`v2` 一致，写于 IDE 首次打开窗口 `10:26:40.151Z–10:26:44.281Z`）。
  - 编码：`hasNullBytes = false`、`magicHeader = text_or_unknown`、`strictUtf8Valid = true`、`literalUtf8FFFDByteSeqCount = 40,908`、**`decoderFallbackReplacementCount = 0`**（全部 `U+FFFD` 为原文件合法 UTF-8 字节序列，零解码错误）。
  - 逐行与模板：`nonEmptyLines = 20,454`、`chromiumTimedLogLines = 20,454`、`devtoolsMarkerLines = 20,454`、`unrecognizedLineCount = 0`、`uniqueTemplateCount = 1`、`levels = {"WARNING": 20454}`（其余级别为 0）。
  - `U+FFFD` 分布：**`perLineHistogram = {"2": 20454}`**（全部 20,454 行无一例外每行恰含 2 个位于消息体内的字面 `U+FFFD`）、`fffdInsideChromiumHeaderCount = 0`、`fffdOnUnrecognizedLines = 0`、`possibleWxIdPatternLineCount = 0`。
  - 结论：**`IDE_RUNTIME_LOG_VERIFIED`**。
- **IDE 配置相对 `T2` 逐项核对（值全脱敏）**：
  - `project.config.json`（`1,294 B`，`60fdb873...`）：通过 SHA-256 重建密码学证实 **`appidMatchesAcceptedT2BySha256 = true`**，`coreKeysUnchangedVsT2 = true`（`compileType`、`miniprogramRoot`、`libVersion`、`projectname`）；相对 `T2` **`0 deleted / 0 modified / 20 added`**（均为 DevTools 默认字段：`editorSetting`、`isGameTourist`、`packOptions.{ignore,include}`、`setting.*`、`simulatorPluginLibVersion`）。
  - `project.private.config.json`（`664 B`，`f60d19b1...`）：合法 JSON，20 个标准 DevTools 私有配置键（`condition`、`libVersion`、`projectname`、`setting.*`）。
  - 历史委托声明：`T2` 测试 AppID 由项目负责人于 `2026-12-27 18:24+08` 明确指示复用原项目配置，已于 `AUTH-12 §1` 正式确认接受（保留未提前归档的流程偏差）。

### 6.2 微信三尺寸实测矩阵（`38` 张已脱敏目检 PNG，全程 **`Console Errors: 0`**）

| 视口 | 核心与专项截图 | 真实离线报告与关键核对 |
|---|---|---|
| **`320×568`**（8 张） | `home`、`fishing_active`、`reports_empty`、`policies`、`ads`、`welcome_postcard`、`settings`、`dialog` | 真实 `wx.onHide() → 25s → wx.onShow(1001)` 生成 `e62a1a3e-fbcd-46fc-bd34-a1fed75b2f7b:report:3`：明信片、简报面板与完整明细均显示**「有效垂钓 0秒 / 暂停时长 25秒 / 超限弃置 0秒」**，余额 `400 金`，无遮挡无错位。 |
| **`360×640`**（6 张） | `home`、`policies`、`ads`、`welcome_postcard`、`settings`、`dialog` | 真实活跃垂钓生成 `e5995f96-f904-42d1-b95d-f6904e92f8d2:report:2`：**「有效垂钓 15秒 / 暂停时长 18秒 / 超限弃置 0秒」**、`7 条 (尝试6)`（BE-009 切后台在途一竿原样透传）、`+574 XP (+3级)`、`+50 金`、估值 `360 金`、亮点鱼获 `5` 条、新成就 `2` 项；三处完全一致。 |
| **`430×900`**（24 张，`B4-08` 完整闭环 + B1/B2/B3 回归） | `home`、`reports_empty`、`settings`（诊断展开）、`dialog_danger`、`scrim_blocked`、`after_cancel_delete`、`policies`、`policies_dirty`、`policies_saved`、`ads`、`dialog_tips`、`reg_keepnet`、`reg_gear`、`reg_shop`、`reg_collection`、`welcome_postcard`、`after_ack`、`reports_reopened`、`dialog`、`welcome_reopened_manual`、`reg_keepnet_full`、`dialog_fish_archive`、`wh_sell_confirm`、`wh_after_sell` | 真实活跃垂钓生成 `d34caeaa-1412-4286-8c9b-76c67b744514:report:2`：**「有效垂钓 15秒 / 暂停时长 27秒 / 超限弃置 0秒」**、`7 条 (尝试5)`、`+456 XP (+3级)`、`+50 金`、估值 `248 金`、亮点鱼获 `7` 条、新成就 `2` 项。收下回主页 `Lv.5 · 400 金 / 8/8`（无重复发奖）；鱼获档案显示受保护新纪录；受保护单卖二次确认（`confirmProtected=true`、`25 金币`）后 `400 → 425 金`、`7/8`。 |

- **三向等宽对照图**（已目检）：`compare_430x900_welcome_ui001_vs_r1_vs_r2.png`、`compare_360x640_welcome_ui001_vs_r1_vs_r2.png`、`compare_320x568_welcome_ui001_vs_r1_vs_r2.png`（UI-001 第一版 `06` vs B4-R1「满仓暂停」 vs B4-R2「暂停时长」）。
- **脱敏声明**：全部微信 PNG 已在读取与入库前完整遮盖顶栏头像及项目名区域，未包含明文 AppID 或个人路径；未脱敏 `wx-raw/` 已删除。

---

## 7. 未测范围、平台边界与本机试玩副本

- **平台存储边界**：微信开发版使用临时开发档（`EXPLICIT_DEV_REAL_ENGINE`），不独立声称跨重开持久化或零 tick；持久化重开、同域无新增对照及 ≥10s 持续阅读由 `AUTH-10` 隔离 Web 验证证明。
- **未测 / 暂缓范围**：`BE-010` 广告真实发奖继续暂停（界面诚实标示不可用）；真机调试、体验版上传、预览分发及正式发布均不在本轮授权范围。
- **本机隔离试玩副本**：已完整保留 `<RUN_DIR_REDACTED>` 下的原始 `T1`（`touristappid` 未改动）及已完成 `T3-POST` 验证的微信工作副本 `devtools-project-work` 供项目负责人本机试玩（无离线包）。
- **交付证据清单**：`reports/frontend/FE-UI-002/evidence/b4/r2/`（纯平铺无 `logs/` 子目录，共 `70` 份证据文件 + 纯 LF `SHA256SUMS.txt`）。
