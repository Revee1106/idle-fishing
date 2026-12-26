# FE-UI-002-B4-R1 整改交付报告

- **任务状态**：`FE_UI_002_B4_R1_READY_FOR_OWNER_PREVIEW`（仅实现者自测、构建验证及平台实测交付；**非**综合独立审核通过、**非**最终接受/冻结/合并/发布）
- **规范分支**：`dev/fe-ui-002`（`origin/main` 最近核验 `3845f911eab7eb7ee9e1163aa9ce63c12786900e`）
- **执行角色**：新电脑 Antigravity `Gemini Neon High`（会话 `c62354b0-05da-4c37-8036-50519fb4dde5`，Windows 11 Pro x64），独占 UI/美术/交互/测试/交付写入；综合独立审核 `UNASSIGNED`
- **固定依赖基线**：
  - UI-001 第一版原始设计固定候选：`027fe25b21d6c136c1bcf1c93102bc01a612556f`（`06-offline-report.png` / `08-style-guide-sheet.png`）
  - BE-009 冻结核心候选：`03c64fc6e1057c9cee8c813450d1b43b447384f4`（`combinedManifestSha256=3353d7f4859fb780b06ecfa5082b434722ce42558b71e53ea7e2f4675173e0c9`）
  - FE-UI-001 约束基线：`82b483af38bfb80ff3e914a01440ab9105491c32`
- **工具链**（新电脑会话级隔离环境，未改系统全局配置）：Node.js `v24.20.0` / npm `11.4.2` / TypeScript `5.9.3` / Cocos Creator `3.8.8` / Python `3.13.18` / Pillow `12.2.0` / 微信开发者工具 `2.02.2612242 Nightly`（不推定与历史版本等效）

---

## 1. 治理与提交链（单父线性历史）

| 阶段 | 完整 SHA | 角色 / 说明 |
|---|---|---|
| 原 B4 源码候选 | `2b229b80cca74f16051b5d81e99b7f2b76bcbd25` | 改前基线；隔离复现 `B4-DEFECT-01` 反例 |
| 原 B4 交付 1（`DELIVERY-B4-01`） | `12c5ae62e01b1ab03bdad8502a528c67e12fbfdc` | 原报告、清单及首批证据归档 |
| 原 B4 交付 2（尾提交） | `6ec6ddb825cb18b91f28ca8d6b6a003cc853a070` | 补齐 6 份摘要、清单与报告引用 |
| `B4-R1-AUTH-01` / `ROLE-B4-R1-01` | `af53a9869a60dd62f717b60384d8b02745c97788` | 正式启动 R1，关闭 `B3-R1-OBS-02` 延期追踪（保留历史 `EVIDENCE_GAP`） |
| `HANDOFF-B4-R1-01` | `cf88f69a89cb3f734970e8bc616826c8f931cff0` | 首次正式接手登记 |
| 原 R1 候选（首次构建 FAIL） | `3573e337c1f9453e2662d330b606c35b4ff43e5e` | 15 个白名单文件；首次 `wx-v1-dev` 因 3 份 `.meta` 结构异常失败（现场已保留） |
| `B4-R1-BLOCK-01` / `PRECHECK-01` / `AUTH-02` | `2c195989ddd0455859fb8eea3f732a2af27a4692` | 停机预审及补充授权（允许 4 文件定点修正 + 追加 1 次 `wx-v1-dev` 构建） |
| `HANDOFF-B4-R1-02` | `8fe39c77b5c2b0b0876ea649309dbe9fe8850f84` | 补充授权续接登记 |
| `.meta` 修复与 T03/T04 补强 | `cbc915f1d4930a033d89f9b68b1fd6bc96cde404` | 修复 3 份 `.meta` 并严格补强 T03/T04 |
| T04 参数修正 | `6b69e9cf1de14b8b48a8c515c0fe192fd89f9ba0` | 修正 `queryFish` 参数签名 |
| **最终干净 R1 源码/美术/测试候选** | `8eaf75a9aa353264f407bee472516f0ad63b83c7` | 类型检查、82/82 测试、四目标构建及全部实测均绑定此 SHA |
| **最终 R1 交付提交** | 本提交（父提交 `8eaf75a9aa353264f407bee472516f0ad63b83c7`） | 仅含 `TASK.md` 追加、`B4-R1-REPORT.md` 与 `evidence/b4/r1/**` |

- `3573e337..8eaf75a9` 仅变更 `TASK.md` 及 `B4-R1-AUTH-02` 明确授权的 4 个工程文件（3 份 `.meta` 与 `fe-ui-002-b4-r1-remediation.test.ts`），其余源码、美术、后端、契约、构建/验证脚本与历史证据零改动。

---

## 2. 逐项关闭说明（B4-DEFECT-01 / B4-VIS-01 / B4-GAP-01～03）

### 2.1 `B4-DEFECT-01`（旧简报误提示）
- **原问题**：原 B4 跟踪器首次观察仅播种不预标记，未收下的旧报告 A 在 `ON_SHOW` 返回前台时仍返回 `true`。
- **改前反例 vs 改后复跑**（[b4-r1-defect01-repro-and-fix.txt](evidence/b4/r1/b4-r1-defect01-repro-and-fix.txt)）：
  - 隔离 `2b229b80`（`EXPECTED_PRE_FIX_FAIL`，`EXIT_CODE=1`）：跟踪器子项明确 **`FAIL`**（`true !== false`）。诚实说明：原 `2b229b80` 中 `MainGameShellView.ts` 在 `BACKGROUND` 曾清空 `lastIdentityKey`，故单次 `hide->show` 壳层子项未触发误弹，但普通 `ON_SHOW` 与跟踪器路径确实存在缺陷。
  - 固定候选 `8eaf75a9`（`PASS`，`EXIT_CODE=0`）：两项子测 **`2/2 PASS`**。
- **扩展回归与实测**：
  - `B4-R1-T01`（`312.3 ms` `PASS`）：覆盖仅播种不预标记、反复前后台/重绘/重开、同 ID 刷新、临时不可读再恢复、列表回退、换档、同 ID 跨世代、首份与后续新报告各弹一次、安全路由优先、销毁与迟到回调。
  - 隔离 Web 实测（[b4-r1-web-realtime-log.md](evidence/b4/r1/b4-r1-web-realtime-log.md)）：真实 `Page.reload` 后 `reportCount=5` 且 `welcomeVisible=false`（零误弹）；后续新报告 `report:20` 到达后正常弹出 `welcomeVisible=true`。

### 2.2 `B4-VIS-01`（恢复 UI-001 第一版 `06` 欢迎明信片）
- **设计原稿对照**（已通过 Git 对象读取 `027fe25b` 原图并高分辨率检视）：
  - [430×900 三列同宽对照](evidence/b4/r1/comparisons/compare_430x900_welcome.png)：`06` 原稿 | B4 改前 `2b229b80` | B4-R1 改后 `8eaf75a9`
  - [360×640 三列同宽对照](evidence/b4/r1/comparisons/compare_360x640_welcome.png)：B4 同态截图仅空态，如实标记 `EVIDENCE_GAP`（未冒充）
  - [320×568 三列同宽对照](evidence/b4/r1/comparisons/compare_320x568_welcome.png)：B4 同态截图仅空态，如实标记 `EVIDENCE_GAP`（未冒充）
  - [Web 副标题修复与明信片对照](evidence/b4/r1/comparisons/compare_web_summary_fix.png)：消除 B4 长 UUID 紧贴 `上一份` 的问题，短 ID `…:report:5` 间距清晰并新增 `明信片` 手动重开入口。
- **06/08 差异与实现核对**：

| 元素（UI-001 `06` / `08`） | B4 改前（`2b229b80`） | B4-R1 改后（`8eaf75a9`） |
|---|---|---|
| 承载形态 | 压在存档卡片上半区 | 独立全屏 `WelcomePostcardOverlay`（`BlockInputEvents` 防穿透） |
| 环境背景 | 统一纯色底 | 新增 `b4_welcome_backdrop.png`（432×768 分层水彩柳树湖畔） |
| 顶冠与装饰 | 单顶徽章 | 浮漂湖面徽章 + 新增 `b4_leaf_sprig.png` 对称枝叶 |
| 收益摘要内框 | 无内虚线框 | 新增 `b4_inner_dotted_box.png`（96×96 九宫格四边 `20`） |
| 时长三格 | 有效/暂停/超限 | 保留真实 `有效垂钓 / 满仓暂停 / 超限弃置`（不伪造 8h 示例额度） |
| 收益与估值对账 | 并排文本 | 2×2 网格清晰分离 `实际入账 / 当前余额` 与 `鱼获估值 / 耗饵` |
| 本次亮点 | 单行文字 | 真实亮点卡片（无则诚实显示无新增，不伪造示例鱼种） |
| 收尾行动 | 与存档混排 | 独立绿色 `收下简报` 主按钮 + `收益已自动入账 · 激励视频加成暂未开放` + 次级 `查看完整明细` / `历史简报与存档` |

- **美术清单与 `.meta` 修复**：见 [b4-r1-art-inventory.md](evidence/b4/r1/b4-r1-art-inventory.md)（共 22 PNG，含 3 张新增 PNG `239,594 B`，全仓 345 份 `.meta` UUID 零重复；3 份新增 `.meta` 已按 `B4-R1-AUTH-02` 补齐 `vertices`/`pixelsToUnits`/`1.0.26`/`compressSettings`）。

### 2.3 `B4-GAP-01`（隔离 Web 真实 ≥10 秒持续阅读）
- 详见 [b4-r1-web-realtime-log.md](evidence/b4/r1/b4-r1-web-realtime-log.md)（`zeroClockOffset=true`、`zeroInjection=true`、全新 Chrome profile）：
  - 自然生成 4 份真实报告（`report:1`、`report:4`、`report:5`、`report:9`）。
  - `Page.reload` 持久化重开：`physicalRev=29→34`、`persistenceStatus=READY`、`reportCount=5`、`welcomeVisible=false`。
  - 首次点击「更早一页」直接命中第 4 份 **`a9fc5edf-e23f-4cf0-b09f-41cdb27c86a2:report:5`**（`firstClickHitFourth=true`）。
  - **停钓持续阅读 `11,123 ms`**：`tick 15→59 (+44)`、`rev 92→136 (+44)`、`gold=585`、`stoppedNextSeqDelta=0`，全程锁定 `report:5`，`staleReset=0`。
  - **垂钓中持续阅读 `11,098 ms`**：`tick 60→105 (+45)`、`rev 139→184 (+45)`、`gold 585→690`、`xpInLevel 231→277→42→95→140→203`（真实升级 Lv.6→Lv.7），全程锁定 `report:5`，`staleReset=0`。
  - 控制台仅 1 条本地静态服务 `favicon.ico` 404，零游戏/JS 异常。

### 2.4 `B4-GAP-02`（删除负向拒绝全路径）
- 详见 [b4-r1-test-and-tsc-summary.txt](evidence/b4/r1/b4-r1-test-and-tsc-summary.txt)（`B4-R1-T03`，`173.1 ms` `PASS`）：
  - 使用独立可丢弃测试档覆盖取消后旧挑战（UI 清空回调，`0` 次 `confirmDelete` 调用）、挑战过期、**时钟回拨 `rollbackWall(60_000)` 严格断言 `ok === false` / `CONFIRM_REQUIRED` / 原档 `READY` / 世代与资产不变 / 恢复时钟后旧 token 不可用**、挑战被替换、错档/跨世代、删除后重放、拒绝、连点确认与迟到回执。
  - **诚实实现边界说明（未改动只读 `FormalAppController.ts`）**：`FormalAppController.clearDeleteChallenge()` 仅清空 UI 侧 `activeDeleteChallenge` 投影，不在应用层主动撤销 BE-009 challenge token；UI 取消路径通过清空 `ConfirmDialog` 回调确保零 `confirmDelete` 派发，本报告如实记录该边界。

### 2.5 `B4-GAP-03`（共用 `ConfirmDialog` 全消费者零跳过）
- 详见 `B4-R1-T04`（`404.5 ms` `PASS`，零条件跳过）及微信实测：

| 消费者路径 | 覆盖方式 | 关键验证结果 |
|---|---|---|
| 鱼获档案详情（B1） | `B4-R1-T04` + 微信 `after_430x900_dialog_fish_archive.png` | 只读零业务派发，显示真实重量/估值/保护状态 |
| 单条出售 / 受保护鱼确认（B1） | `B4-R1-T04` + 微信 `after_430x900_wh_sell_confirm.png` | `SELL_FISH` 取消零派发、确认仅 1 次、精准 BigInt 差值 |
| 批量出售（B1） | `B4-R1-T04` | 实际控件链，校验命令名/参数/数量/精确金币增量 |
| 属性洗点 FREE / GOLD（Stats） | `B4-R1-T04` | 实际控件链，取消零派发、确认仅 1 次 `RESET` 与精确扣款 |
| 购缸（B3 `BtnBuyTank`） | `B4-R1-T04` | `BUY_TANK`（`slot: 1`），取消零派发、确认仅 1 次与精准扣款 |
| 升级鱼缸（B3 `BtnUpgradeTank`） | `B4-R1-T04` + `B3-R1-01` | 取消零派发、确认仅 1 次 `UPGRADE_TANK`（`tank.premium`）与精准扣款；与 `B3-R1-01`（升级拒绝/成功）分列 |
| 图鉴详情 / 纪录历史（B3） | `B4-R1-T04` | 实际点击 `ColEncCard_0` 与纪录入口，只读零派发、中文标题 |
| 新手垂钓小贴士（Ads） | `B4-R1-T04` + 微信 `after_430x900_dialog_tips.png` | 只读零派发 |
| 离线报告完整明细 | `B4-R1-T04` + 微信三尺寸 `dialog.png` | 显示完整未缩写报告 ID 与逐项对账，只读零派发 |
| 存档删除二次确认 | `B4-R1-T03` + 微信 `dialog_danger.png` / `scrim_blocked.png` | 危险警告明示、外层遮罩零穿透、取消零派发 |

---

## 3. 交付勘误

1. **`BtnRepAcknowledge` 真实行为勘误**：原 B4 报告曾称「已收下简报」为锁定态；核实实际源码（`SaveAndReportsPanel.ts` 第 1214–1218 行），`setVariant(true, isAcked ? 'NEUTRAL' : 'MINT', isAcked ? '已收下简报 · 返回垂钓' : '收下简报')` 保持可点击只读返回主页（零业务命令、零发奖）。另如实注明：`WelcomePostcardOverlay` 上的「收下简报」仅关闭弹层返回主页，不会替 `SaveAndReportsPanel` 内部按钮预先改写为「已收下简报 · 返回垂钓」（见 `after_430x900_reports_reopened.png`）。
2. **原 B4 测试范围与两笔交付提交勘误**：原 `B4-T01/02/04/06` 的证明边界已在 [b4-r1-test-and-tsc-summary.txt](evidence/b4/r1/b4-r1-test-and-tsc-summary.txt) 逐项单列；原 B4 完整交付由两笔提交构成（`12c5ae62` + `6ec6ddb8`），均保留原状不改写。
3. **首次构建失败日志精确误差说明**：停机口述曾摘引 `sprite-frame.ccc:initVerticesData`；读回原始 `build-wx-v1-dev.err.log` 的准确堆栈为 `TypeError: Cannot read properties of undefined (reading 'value') at DataManager.getValue ... Bundle.genPackedAssetsConfig`（`raw exit=34, missingClass=false`），已在 [b4-r1-builds-and-verify-summary.txt](evidence/b4/r1/b4-r1-builds-and-verify-summary.txt) 原样记录。
4. **`320×568` BE-009 统计透传说明**：`after_320x568_dialog.png` 中 `抛竿尝试: 7次 | 成功上钩: 8条` 为 BE-009 冻结引擎对切后台在途一竿的原样输出，前端 UI 如实展示未篡改。

---

## 4. 构建、来源隔离与副本审计汇总

- **构建额度使用**：`wx-v1-dev` **`2/2`**（首次 FAIL 原样保留于 `<EXT_RUN_ROOT>/b4-r1/run-20261226092443-c9f2f5`，补建 PASS 于 `<EXT_RUN_ROOT>/b4-r1-r2/run-20261226110049-80c216`），`web-mobile-fe003-dev` **`1/1`**、`web-mobile` **`1/1`**（`PRODUCTION_UNBOUND`）、`wechatgame` **`1/1`**（`PRODUCTION_UNBOUND`）。
- 全部数值、摘要、反例与相对 B4（`2b229b80`）的包体增量见 [b4-r1-builds-and-verify-summary.txt](evidence/b4/r1/b4-r1-builds-and-verify-summary.txt)：
  - `wx-v1-dev`（2/2）：`592` 文件（`+9`），`6,742,233 B`（主包 `2,862,716 B` / resources `3,879,517 B`），`digest=c68b0064e4dbec8a4fb26c6c2554ad3cd181fdc6721c5334b627db86ab3f1bde`，`12/12` 静态、`NEG-01/02/03 REJECTED`、`OVERALL: PASS`。
  - `web-mobile-fe003-dev`：`587` 文件（`+9`），`6,821,301 B`，`OVERALL: PASS`。
  - `web-mobile`：`587` 文件（`+9`），`6,799,518 B`，`PRODUCTION_UNBOUND`，`OVERALL: PASS`。
  - `wechatgame`：`599` 文件（`+9`），`6,731,111 B`（主包 `2,848,997 B` / resources `3,879,517 B` / spike-pack `2,597 B`），`PRODUCTION_UNBOUND`，`OVERALL: PASS`。
- **试玩副本 `T1 → T2 → T3 → T3-POST`**（[b4-r1-copy-audit.txt](evidence/b4/r1/b4-r1-copy-audit.txt)）：
  - `T1`：`592/592` 完全一致，`0` 修改/缺失/新增。
  - `T2`（**`ideOpenedYet=false`**，IDE 打开前独立采集）：`591/592` 一致，仅 `project.config.json` 顶层 `appid` 键变化（值已脱敏），`0` 缺失/新增。
  - `T3` & `T3-POST`：`591/592` 一致，仅 `project.config.json`（IDE 写回键）修改，新增 `project.private.config.json`（`664 B`）与 `debug.log`（`3,599,904 B`，Electron `archive.cc` 诊断警告日志）；游戏代码与资源 100% 字节一致。

---

## 5. 完整验收矩阵（`B4-01`～`B4-10`）

| 编号 | 验收项 | 状态 | 证据路径与平台区分 |
|---|---|---|---|
| `B4-01` | 视觉对照与三尺寸（≥15 张原图） | **PASS**（待负责人预览裁决） | `evidence/b4/r1/comparisons/compare_{430x900,360x640,320x568}_welcome.png`、`compare_web_summary_fix.png`；微信 3 尺寸 × 5 类含真实新报告全齐（`Errors: 0`） |
| `B4-02` | 离线收益对账与旧报告零误提示 | **PASS** | `evidence/b4/r1/b4-r1-defect01-repro-and-fix.txt`、`b4-r1-web-realtime-log.md`、微信 3 尺寸 `welcome_postcard.png` / `dialog.png` |
| `B4-03` | 历史简报分页与实时持续阅读 | **PASS** | `evidence/b4/r1/b4-r1-web-realtime-log.md`（隔离 Web 真实 4 报告 + `11,123 ms` 停钓 + `11,098 ms` 垂钓中）+ `FE-UI-001` `C-T05`/`CR1-T01..07` |
| `B4-04` | 存档状态、冻结保护与受控恢复 | **PASS** | `b4-r1-test-and-tsc-summary.txt`（`FE-003` `6/6`、`B4-T04`）+ 微信 `after_430x900_settings.png` |
| `B4-05` | 删除负向拒绝、二次确认与世代隔离 | **PASS** | `B4-R1-T03`（含严格 `rollbackWall` → `CONFIRM_REQUIRED`）+ 微信 `dialog_danger.png` / `scrim_blocked.png` / `after_cancel_delete.png` |
| `B4-06` | 挂机策略草稿/生效与权益不可用 | **PASS** | 微信 `after_430x900_policies{,_dirty,_saved}.png`、`after_{430x900,360x640,320x568}_ads.png` + `C-T04`/`C-T07` |
| `B4-07` | 共用 `ConfirmDialog` 全消费者回归 | **PASS** | `B4-R1-T04`（零跳过全控件链与精确指令/BigInt 校验）+ `B3-R1-01` + 微信鱼获档案/受保护卖鱼/小贴士/明细/危险删除 |
| `B4-08` | 同档完整闭环与相邻回归 | **PASS** | `evidence/b4/r1/b4-r1-wx-runtime-log.md`（`430×900` 单一自然档全流程）+ 八组自动化 `82/82` |
| `B4-09` | 类型检查、四目标构建与来源隔离 | **PASS** | `b4-r1-test-and-tsc-summary.txt`（`tsc` 161 文件 0 错、`82/82`）+ `b4-r1-builds-and-verify-summary.txt`（四目标全部 `PASS`） |
| `B4-10` | 微信副本 `T1/T2/T3/T3-POST` 审计 | **PASS** | `evidence/b4/r1/b4-r1-copy-audit.txt`（`T2` 早于 IDE 打开独立采集；历史 `B3-R1-OBS-02` `EVIDENCE_GAP` 不追改） |

---

## 6. 状态分类汇总

- **`PASS`**：`B4-DEFECT-01`（改后）、`B4-VIS-01`（工程与三尺寸实测齐备，视觉最终裁决待负责人预览）、`B4-GAP-01`、`B4-GAP-02`、`B4-GAP-03`、交付勘误、`B4-01`～`B4-10`、真实 `cc.d.ts` `tsc`（161/0）、8 组自动化 `82/82`、补建 `wx-v1-dev` 与其余三目标构建验证、新包 `T1/T2/T3/T3-POST`。
- **`EXPECTED_PRE_FIX_FAIL`**：原候选 `2b229b80` 跟踪器反例（`EXIT_CODE=1`，证实 `B4-DEFECT-01`）。
- **`FAIL`**：本轮最终候选 `8eaf75a9` 零失败项（注：首次 `wx-v1-dev` 构建 `run-20261226092443-c9f2f5` 在旧候选 `3573e337` 失败并已原样保留，后经 `B4-R1-AUTH-02` 补建通过）。
- **`BLOCKED`**：`NONE`。
- **`EVIDENCE_GAP`**：
  1. 历史 B3 原批次缺独立 `T2`（见 [new-pc-copy-diff.txt](evidence/b3/r1/supplement-01/new-pc-copy-diff.txt)），原状保留不追改；
  2. 原 B4 在 `360×640` / `320×568` 缺有报告同态截图，对照图已明确标缺未冒充。
- **`REUSED_EVIDENCE`**：`B3-R1-01`（升级拒绝/成功场景）、原 B4 `evidence/b4/SHA256SUMS.txt` 与历史冻结 `BE-009` / `FE-UI-001` 证据保持原状引用。
- **`NOT_RUN`**：微信真机调试、代码上传、预览分发、正式发布、真实广告 SDK、微信本地永久持久化（已由隔离 Web 验证替代区分）、综合独立审核（`UNASSIGNED`）。

---

## 7. 证据清单

全部脱敏证据位于 `reports/frontend/FE-UI-002/evidence/b4/r1/`（扁平根目录 + `before/`、`after/`、`comparisons/`，**无 `logs/` 子目录**避开 `.gitignore`），完整文件摘要见 [SHA256SUMS.txt](evidence/b4/r1/SHA256SUMS.txt)（纯 LF，推送后将基于远端 Git blob 逐项复算验证）。
