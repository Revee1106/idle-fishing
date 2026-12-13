# FE-UI-001 CHECKPOINT-C 完整功能覆盖交付报告

- **任务 ID**：`FE-UI-001` / `CHECKPOINT-C`
- **规范分支**：`dev/fe-ui-001`
- **接手起点 HEAD**：`7a4dc5e15f9543fd135d651c754dbf7a45912dfc`（`FE-UI-001-CODEX-CHECKPOINT-C-HANDOFF-01`）
- **正式授权事件**：`FE-UI-001-OWNER-CHECKPOINT-C-AUTH-01`（主控授权归档 `501c8794976b91af3c30edf0d9dd52cb37bdecd8`）
- **接受的前序代码基线**：`9eded8c2c387cdd62ff7a6d2bee498bb1259ca28`（Checkpoint B-R1）
- **实际执行模型**：Gemini Neon High（平台档位 `Gemini 4 Neon (High)`，会话 `169ea1b6-a633-4257-986d-ce402b8b66d4`，额度 `UNKNOWN`）
- **唯一前端/视觉实现者**：Gemini Neon High；**唯一 Git 提交与推送者**：Codex
- **本地交付状态**：`FE_UI_001_CHECKPOINT_C_LOCAL_READY / CODEX_SYNC_PENDING`

---

## 1. 六个剩余页面的完整实现说明

本轮延续 Checkpoint A/B 已建立的清新治愈水彩插画风、暖米白底板、原木/薄荷绿/暖杏点缀色、9-slice 图元与 `ConfirmDialog` 安全确认体系，在**零新增 PNG 资源（0 bytes 新增纹理）**前提下完成剩余 6 个业务页面重构。

### 1.1 水族馆 `AquariumPanel`（`C-V01`）
- **源文件**：`apps/game-client/assets/scripts/ui/panels/AquariumPanel.ts`
- **视觉与交互结构**：
  - **缸位页签条**（`BtnAqSlot_0..2`）：支持切换最多 3 个缸位，准确区分已购缸名与 `#k 未购置`，显示 `已拥有 X 缸`。
  - **水景展示舞台**（`AqWaterInterior`）：木框圆角水景箱，搭配双侧水草（`fg_reeds`）、暖沙底床与半透明顶栏 `AqStageHeader`（展示 `#槽位 缸名 · 空间 used/cap`、容量进度条与 `共 N 条 · 纯观赏` 提示），最多渲染 4 条入缸鱼立绘（`fish_*`）并附带纯视觉缓动游动 tween（严格不影响业务计时/规则，并在 `dispose()` 时安全停止）。
  - **鱼缸展示槽卡与调度**（`AqFishCard_0..2`）：展示缸内鱼获的真实物种名、重量、体重等级（`UI-R03` 不与稀有度混淆）与异色标记；空槽使用低透明鲤鱼轮廓提示「展示空位」；提供 `BtnMoveWarehouseFishToTank`（从鱼护挑选适配鱼获移入当前缸，展示由 `fishFilter.ts` 与后端约束的适配提示与实际 `MOVE_FISH` 校验）、`BtnMoveTankFishOut`（移回鱼护）及 `BtnAqGoExpandSlots`（导流至商店扩充缸位）。
  - **图录采购与升级区**：`BtnPrevTankCat` / `BtnNextTankCat` 浏览真实 `tankCatalog`（淡水/特殊/海水型号、容积、单鱼承重上限与真实金币价格），`BtnBuyTank` 与 `BtnUpgradeTank` 均经 `ConfirmDialog` 玩家手动确认后再派发 `BUY_TANK` / `UPGRADE_TANK`。严禁虚构观赏收益、装饰加成或挂机金币产出。

### 1.2 收藏、图鉴、纪录及成就 `CollectionPanel`（`C-V02`）
- **源文件**：`apps/game-client/assets/scripts/ui/panels/CollectionPanel.ts`
- **视觉与交互结构**：保留并延续 Shell 层 `SubTabStrip`（「图鉴与纪录」/「水族馆」）下的 4 个独立子视图切换按钮：
  - **自然图鉴（`ENCYCLOPEDIA`）**：3×2 插画图鉴卡（`ColEncCard_0..5`，`limit: 6`），包含发现进度条、`BtnColEncRarity` 稀有度筛选（`ALL`/`COMMON`/`UNCOMMON`/`RARE`），严格分离稀有度标签与体重信息（`UI-R03`）；已解锁鱼种展示彩色插画与真实体色标记（含 `异色`），未解锁公开鱼种显示柔暗剪影及真实公开提示，不泄露隐藏鱼种；点击图鉴卡弹出详情弹窗（只展示真实公开统计与说明，不伪造规则）。
  - **钓鱼纪录（`RECORDS`）**：5 条可点击选中纪录行（`ColRecRow_0..4`，`limit: 5`），展示真实纪录维度（全局/地区/单种/体色）与最重/最轻克重及平手次数；点击历史按钮查询 `recordHistory` 与刷新详情；支持首页/下一页分页并在遭遇 `STALE_REVISION` 时清零游标回到第 1 页。
  - **成就探索（`ACHIEVEMENTS`）**：真实呈现 `achievements` 里程碑，仅当后端提供数值进度时显示 `progress/target`，复杂条件统一诚实显示 `进行中（复合条件 · 达成后自动解锁）`，不泄露隐藏成就、不虚构领奖按钮；底部展示 `水域探索日志`（`discoveries`）。
  - **生涯统计（`STATS`）**：玩家可读化呈现 `垂钓生涯总览`（总抛竿、上钩、空竿、主动收竿、搏鱼失利、累计重量/均值、金币收支、耗饵、清洗点与有效垂钓时长）及 `脱钩与断线原因分析`，保留所有既有 `getSummarySnapshot()` 字段兼容。

### 1.3 属性成长 `StatsPanel`（`C-V03`）
- **源文件**：`apps/game-client/assets/scripts/ui/panels/StatsPanel.ts`
- **视觉与交互结构**：
  - **垂钓者成长档案卡**（`StatsOverviewCard`）：左侧置入画框与 `char_angler_idle` 水彩人物立绘（`StatsPortraitArt`），右侧显示真实等级、当前经验/升级进度条与醒目的剩余可分配属性点徽章。
  - **五维属性加点表**（`力量 / 技巧 / 敏捷 / 感知 / 幸运`）：分别显示后端真实 `allocated` 与当前装备加成后的 `effective` 值及 `BtnAlloc_*` 按钮（实时受 `canDispatchBusinessCommands` 与 `unallocatedPoints > 0` 约束，严格不自行重算后端公式）。
  - **洗点操作区**：提供 `BtnResetFree`（新手免费重置）、`BtnResetGold`（显示后端真实 `paidResetCost` 报价与当前余额，并经 `ConfirmDialog` 玩家确认后才执行 `RESET { mode: 'GOLD' }`）与诚实禁用态 `BtnResetAd`（`广告重置（未开放）`）；底部回执卡实时显示金币变动与结果反馈。

### 1.4 挂机策略 `PoliciesPanel`（`C-V04`）
- **源文件**：`apps/game-client/assets/scripts/ui/panels/PoliciesPanel.ts`
- **视觉与交互结构**：
  - **实时生效 vs 未提交草稿对比栏**（`PoliciesSummaryCard`）：配 `icon_policy` 图标与 `PolDraftStateLabel`，清晰区分「✓ 当前显示与后端已生效策略完全一致」与「● 草稿已修改（尚未保存，不生效；可撤销或保存）」。
  - **鱼护满仓处置与捕获规则卡**（`PolCatchCard`）：提供 `BtnPolOverflow`（`满仓后暂停垂钓` / `满仓后新鱼自动出售`）、`BtnPolRetain`（保护新纪录鱼切换）与 `BtnPolSell`（自动售微小鱼切换），并明确说明自动出售仅作用于新捕获且未受保护的鱼获，不与「鱼护」手动批量出售混淆；提交草稿时**完整保留玩家既有自定义保留/自售规则数组中未在本页触碰的条目**，不误删已有规则。
  - **消耗鱼饵自动补充设置卡**（`PolReplenishCard`）：配 `icon_bait` 图标，提供 `BtnPolReplenish`、每次补货批量 `BtnPolBatch`、保留底金 `BtnPolReserve`、不足处理 `BtnPolInsuff`（`暂停垂钓` / `回退免费基础饵`）。
  - **草稿操作行**：`BtnPolDiscard`（撤销草稿更改恢复与后端一致）与 `BtnPolSubmit`（仅派发 `SET_POLICIES`）。

### 1.5 离线报告与存档设置 `SaveAndReportsPanel`（`C-V05` & `C-V06`）
- **源文件**：`apps/game-client/assets/scripts/ui/panels/SaveAndReportsPanel.ts`
- **视觉与交互结构**：
  - **上半区 — 离线垂钓简报卡**（`OfflineReportsCard`，配 `icon_report`）：
    - 分页控件：`BtnRepFirst`（最新首页）、`BtnRepNext`（更早一页，opaque cursor、`limit: 3`、`STALE_REVISION` 回第 1 页）、页内切换 `BtnRepPrevItem` / `BtnRepNextItem` 与 `BtnRepInspectDetail`（完整只读明细弹窗）。
    - 简报指标网格：3 张时长卡（有效垂钓时长、满仓/缺饵暂停、超出上限弃置）+ 4 张带图标（`fish_carp`、`prop_bobber`、`icon_coin`、`icon_bait`）的图文卡，清晰展示成功渔获/抛竿/空竿、离线经验与升级、报告入账金币 vs 当前实时金币余额（防止误解）、鱼获估值、耗饵与溢出明细，以及诚实标注 `激励视频加成（BE-010 未开放）`，严格只读不二次发奖。
    - 空态（`RepEmptyGroup`）：采用 `prop_bobber` 浮漂插画及非技术提示。
  - **下半区 — 设置与存档安全卡**（`PersistenceCard`，配 `icon_settings`）：
    - 将三槽运行态/物理版本/世代转换展示在状态卡中，并在全生命周期内完整保留：
      - `BtnSaveRecoverStd`（`recoverStandard`，仅非 `TX_STATE_CORRUPT` 且允许标准恢复时启用）；
      - `BtnSaveConfirmCorrupt`（原样绑定后端 `p.confirmation`，并在 `activeCorruptDialogPreviewKey` 发生状态漂移时自动关闭旧确认弹窗，不绕过预览与确认）；
      - `BtnSaveRequestDelete` -> `ConfirmDialog` 二次确认 -> `confirmDelete()` -> `DELETED` 与 `clearDeleteChallenge()` 取消路径；
      - `BtnSaveStartNewGame`（仅 `DELETED` 且 `canStartNewGame === true` 时可显式创建新世代，不自动建档）。

### 1.6 休闲权益（广告入口）与新手提示 `AdsPanel`（`C-V07`）
- **源文件**：`apps/game-client/assets/scripts/ui/panels/AdsPanel.ts`
- **视觉与交互结构**：
  - **橘猫伴侣说明卡**（`AdStatusCard`）：置入 `char_cat_sleep` 睡眠小猫插画，诚实展示「无强制广告」原则、`BE-010` 暂停状态、当前运行态与进行中请求状态，并提供非阻塞只读 `BtnGuideTips`（`查看新手垂钓小贴士`）。
  - **5 项真实广告入口卡**（`SPEED` / `EXTENSION` / `RESET` / `GOLD` / `BAIT`）：全部依据 `s.adOptions` 与 `s.adStatus` 渲染真实可用性与不可用原因（`formatErrorCode`）；BE-010 暂停时全部保持禁用态并标明 `暂未开放 (BE-010 暂停)` / 替代指引，绝不伪造成功、金币、加速、延时或洗点。

---

## 2. C-V01～C-V08 验收矩阵

| 验收项 | 对应页面/模块 | 自动化与真浏览器实测证据 | 结果 |
| --- | --- | --- | --- |
| **C-V01 水族馆** | `AquariumPanel.ts` | `C-T01`（购缸确认/取消、移入移出、升级确认、非法拒绝）；Chrome `aquarium-buy-confirm-430x900.png`、`aquarium-stocked-430x900.png`（`#1 基础淡水缸 · 空间 4/5`、`共 1 条 · 纯观赏`） | **PASS** |
| **C-V02 收藏/图鉴/纪录/成就** | `CollectionPanel.ts` | `C-T02`（隐藏鱼种/成就排除、复合进度诚实提示、纪录历史、双游标 `STALE_REVISION` 复位）；Chrome `collection-{enc,rec,ach,stats}-430x900.png` | **PASS** |
| **C-V03 属性成长** | `StatsPanel.ts` | `C-T03`（真实 `ALLOCATE`、`FREE/GOLD RESET` 确认取消、广告重置禁用、回执核对）；Chrome `stats-430x900.png`、`stats-after-reset-430x900.png` | **PASS** |
| **C-V04 挂机策略** | `PoliciesPanel.ts` | `C-T04`（草稿/生效区分、撤销草稿、保留未修改自定义规则、`SET_POLICIES` 持久化）；Chrome `policies-draft-430x900.png`、`policies-saved-430x900.png` | **PASS** |
| **C-V05 离线报告** | `SaveAndReportsPanel.ts` | `C-T05`（空态、`OfflineReport` 只读不二次发奖、多页游标 `STALE_REVISION` 复位）；Chrome 重开后真实 BE-009 结算 `reports-save-430x900.png`（`共 1 份`、`有效垂钓时长 10秒`、`成功渔获：4 条`）与 `reports-360x640.png`（`共 2 份`） | **PASS** |
| **C-V06 设置与存档安全** | `SaveAndReportsPanel.ts` | `C-T06`（`FROZEN` 标准恢复、`TX_STATE_CORRUPT` 原样确认与漂移自关、二次确认删档与 `DELETED -> startNewGame`）；Chrome `save-delete-confirm-430x900.png`、`save-deleted-430x900.png` (`deleteLifecycle: PASS`) | **PASS** |
| **C-V07 广告及关键状态** | `AdsPanel.ts` | `C-T07`（5 项禁用态原因、非阻塞新手小贴士、隔离 `DevFakeAdCoordinator` 仅交接不发奖）；Chrome `ads-430x900.png`、`ads-tips-430x900.png` | **PASS** |
| **C-V08 一致性与回归** | 6 页 + 全客户端 | `fe-ui-001` **26/26 PASS**（保留 A 7 项 + B-R1 8 项 + B 4 项 + C 7 项）、历史 7 套回归 **120/120 PASS**、3 目标构建与隔离审计 **PASS**、微信 `mainKB=3883.7 < 4096`、Chrome 3 尺寸 `consoleErrors: []` | **PASS** |

---

## 3. 现有公开能力与实际 UI 操作对应关系

| UI 页面与控件 | 调用的公开 ReadApi / CommandApi / Persistence / 门禁 | 约束与边界说明 |
| --- | --- | --- |
| `AquariumPanel`: `BtnBuyTank`, `BtnUpgradeTank`, `BtnMoveWarehouseFishToTank`, `BtnMoveTankFishOut` | `ReadApi.tanks()`, `tankCatalog()`, `queryFish({ limit: 20, status: 'IN_WAREHOUSE' })`; `ConfirmDialog` 后派发 `BUY_TANK` / `UPGRADE_TANK` / `MOVE_FISH` | 空间、水域、承重与价格全部由后端校验并决定，纯观赏无产出 |
| `CollectionPanel`: 4 个子视图按钮、筛选与分页按钮、`ColEncCard_*`、`ColRecRow_*` | `ReadApi.encyclopedia()`, `records()`, `recordHistory()`, `achievements()`, `discoveries()`, `statistics()` | `limit <= 20`，opaque `nextCursor` 原样透传，`STALE_REVISION` 复位首页 |
| `StatsPanel`: `BtnAlloc_*`, `BtnResetFree`, `BtnResetGold`, `BtnResetAd` | `ReadApi.stats()`, `paidResetCost()`; `ALLOCATE_STATS`, `RESET_STATS { mode: 'FREE' | 'GOLD' }`, `BEGIN_AD { kind: 'RESET' }`（仅可调度且可用时） | 金币重置必须先经 `ConfirmDialog` 确认；不自行计算有效属性加成 |
| `PoliciesPanel`: `BtnPolOverflow`, `BtnPolRetain`, `BtnPolSell`, `BtnPolReplenish`, `BtnPolBatch`, `BtnPolReserve`, `BtnPolInsuff`, `BtnPolSubmit` | `ReadApi.policies()`; `SET_POLICIES` | 提交时合并原自定义规则数组中非本页管理的规则，不覆盖历史策略 |
| `SaveAndReportsPanel` 上半区: `BtnRepFirst`, `BtnRepNext`, `BtnRepPrevItem`, `BtnRepNextItem`, `BtnRepInspectDetail` | `ReadApi.reports({ limit: 3, cursor })`, `reportHistory()`, `inventory().gold` | 纯只读展示，`STALE_REVISION` 复位首页；绝不二次发奖 |
| `SaveAndReportsPanel` 下半区: `BtnSaveRecoverStd`, `BtnSaveConfirmCorrupt`, `BtnSaveRequestDelete`, `BtnSaveStartNewGame` | `controller.recoverStandard()`, `recoverCorruptMarker(p.confirmation)`, `requestDelete()` / `confirmDelete()` / `clearDeleteChallenge()`, `startNewGame()` | 严格保留损坏标记确认对象原样传递、漂移关闭弹窗及不可自动建档 |
| `AdsPanel`: `BtnAdSpeed`, `BtnAdExt`, `BtnAdReset`, `BtnAdGold`, `BtnAdBait`, `BtnGuideTips` | `ReadApi.adOptions()`, `adStatus()`, `s.runState`, `s.persistence`; 可用时 `BEGIN_AD`；`BtnGuideTips` 打开只读帮助弹窗 | `BE-010` 暂停下无正式广告发奖；不伪造任何奖励或广告成功状态 |

---

## 4. 实际修改文件及资源变化

### 4.1 工作区变更清单（`git status --short` 实测）
- **修改（6 个 Checkpoint C 面板，UI/表现层）**：
  - `M apps/game-client/assets/scripts/ui/panels/AquariumPanel.ts`
  - `M apps/game-client/assets/scripts/ui/panels/CollectionPanel.ts`
  - `M apps/game-client/assets/scripts/ui/panels/StatsPanel.ts`
  - `M apps/game-client/assets/scripts/ui/panels/PoliciesPanel.ts`
  - `M apps/game-client/assets/scripts/ui/panels/SaveAndReportsPanel.ts`
  - `M apps/game-client/assets/scripts/ui/panels/AdsPanel.ts`
- **新增 / 修改（Checkpoint C 专项测试）**：
  - `A tests/frontend/fe-ui-001/fe-ui-001-checkpoint-c.test.ts`
  - `M tests/frontend/fe-ui-001/run-fe-ui-001-tests.mjs`
  - `M tests/frontend/fe-ui-001/tsconfig.json`
- **本报告（计划步骤 4 写入）**：
  - `A reports/frontend/FE-UI-001/CHECKPOINT_C_REPORT.md`

### 4.2 美术资源变化
- **新增 PNG / 图集资源**：**0 个**（继续完整复用 `assets/resources/ui/` 既有 39 张 PNG：`char_angler_idle`、`char_cat_sleep`、`fg_reeds`、`prop_bobber`、`fish_*`、`icon_coin`、`icon_bait`、`icon_policy`、`icon_report`、`icon_settings` 及 9-slice UI Kit）。
- **新增 .meta 文件**：**0 个**。

---

## 5. 三尺寸真实 Chrome 截图与实机检查

构建目标 `web-mobile-fe003-dev` 在独立临时 HTTP 服务 + headless Chrome（`--window-size=430,900`、`360,640`、`320,568`，全部实测后 `consoleErrors: []`）下运行真实 BE-009 引擎并抓图至 `E:\idle-fishing-fe-ui-001-evidence\checkpoint-c\`：

- **430×900 主验证视口（全流程真实交互）**：
  - 成长页：`stats-430x900.png`、`stats-after-reset-430x900.png`（`Lv.3 · 垂钓成长档案`，水彩垂钓者立绘正常居中渲染，分配后 `FREE RESET` 成功）。
  - 水族馆：`aquarium-buy-confirm-430x900.png`、`aquarium-stocked-430x900.png`（确认购置 `#1 基础淡水缸` 并移入实钓鱼获，`空间 4/5`、`共 1 条 · 纯观赏`，空位展示柔和鲤鱼剪影）。
  - 收藏图鉴：`collection-enc-430x900.png`、`collection-rec-430x900.png`、`collection-ach-430x900.png`、`collection-stats-430x900.png`（3×2 图鉴、5 行纪录、复合条件诚实成就提示与探索日志/生涯总览无技术字段泄露）。
  - 挂机策略：`policies-draft-430x900.png`、`policies-saved-430x900.png`（清晰区分草稿脏状态与保存后完全一致态，`icon_policy`/`icon_bait` 图标正常显示）。
  - 休闲权益与新手引导：`ads-430x900.png`、`ads-tips-430x900.png`（睡眠小猫 `char_cat_sleep` 与 5 项图标清晰无压缩，右对齐按钮与说明文间距充裕无重叠，非阻塞引导弹窗正常开启/关闭）。
  - 离线简报与存档安全：`reports-save-430x900.png`（离开网页模拟挂机重开后，BE-009 真实结算生成 `共 1 份`、`有效垂钓时长 10秒`、`成功渔获：4 条`）；独立丢弃域 `dev.c.delete_test` 下 `save-delete-confirm-430x900.png`、`save-deleted-430x900.png`（取消保留、二次确认删除进入 `DELETED`、显式 `BtnSaveStartNewGame` 恢复 `RUNNING + READY`）。
- **360×640 窄屏视口**：`collection-360x640.png`、`aquarium-360x640.png`、`stats-360x640.png`、`policies-360x640.png`、`reports-360x640.png`（真实出现累计第 2 份离线简报）、`ads-360x640.png`（全按钮与文案完整可达无遮挡）。
- **320×568 极窄屏视口**：`collection-320x568.png`、`aquarium-320x568.png`、`stats-320x568.png`、`policies-320x568.png`、`reports-320x568.png`、`ads-320x568.png`（6 页全部实测到达，安全区与主交互完整可见）。
- **实机报告汇总 JSON**：`E:\idle-fishing-fe-ui-001-evidence\checkpoint-c\chrome-c-report.json`（`consoleErrors: []`，`deleteLifecycle: "PASS"`，两窄屏 `narrowPanelsReached: "PASS"`）。

---

## 6. 真实测试与构建结果（全部在末次编辑后重跑通过）

### 6.1 TypeScript 与 Cocos 类型检查
- `npm run typecheck:cocos` -> **exit `0`**（含合约与 `game-core` Cocos 编译及消费者类型检查）。
- `npm --prefix apps/game-client run typecheck` -> **exit `0`**（`VERIFIED_TRUSTED_BUILD_CACHE`，160 个 BE-009 dist/cocos 文件同步校验通过，`combinedManifestSha256=3353d7f4859fb780b06ecfa5082b434722ce42558b71e53ea7e2f4675173e0c9`）。

### 6.2 `fe-ui-001` 专项行为套件
- 命令：`node tests/frontend/fe-ui-001/run-fe-ui-001-tests.mjs`
- 结果：**26/26 PASS**（5 suites，0 fail，0 skip，`duration_ms 1248.46`）：
  - Checkpoint A：7/7 PASS
  - Checkpoint B-R1（Group 1 + Group 2 25/60 格实引擎跨分页）：8/8 PASS
  - Checkpoint B：4/4 PASS
  - Checkpoint C（`C-T01`～`C-T07` 实点击与命令校验）：7/7 PASS
- 原始日志：`E:\idle-fishing-fe-ui-001-evidence\checkpoint-c\fe-ui-001-tests.log`

### 6.3 历史前端回归套件（旧报告重定向至证据目录）
- 全部采用 `node -r "./tests/frontend/fe-003-r3/redirect-legacy-reports.cjs"` 配合 `REDIRECT_LEGACY_REPORTS_DIR=E:\idle-fishing-fe-ui-001-evidence\checkpoint-c\legacy-reports` 执行，**合计 120/120 PASS**：
  - `fe-000` (`run-node-tests.mjs`)：**36/36 PASS** (`FE000=0`)
  - `fe-001` (`run-fe001-tests.mjs`)：**32/32 PASS** (`FE001=0`)
  - `fe-002` (`run-fe002-tests.mjs`)：**19/19 PASS** (`FE002=0`)
  - `fe-002-r1` (`run-fe002-r1-tests.mjs`)：**11/11 PASS** (`FE002R1=0`)
  - `fe-002-r5` (`run-fe002-r5-tests.mjs`)：**3/3 PASS** (`FE002R5=0`)
  - `fe-003` (`run-fe003-tests.mjs`)：**6/6 PASS** (`FE003=0`)
  - `fe-003-r1` (`run-fe003-r1-tests.mjs`)：**13/13 PASS** (`FE003R1=0`，含隔离克隆与 `r1-01-provenance` 重建审计)
- 原始日志：`E:\idle-fishing-fe-ui-001-evidence\checkpoint-c\regressions.log`、`fe003-r1.log`

### 6.4 本地隔离三目标 Cocos Creator 3.8.8 构建与静态隔离审计
在仓库外暂存目录 `E:\idle-fishing-fe-ui-001-evidence\c-local-build\build\` 执行：
- `web-mobile-fe003-dev`：Cocos 退出码 `36` (`elapsedMs=97839`, `stagedFilesCount=347`)；`audit-build-isolation` **PASS**（`files=143`, `bytes=4089331`, `digest=0ce57863c2f8c73d39ace432d17601db2ce77eb24d50c5a381c4e39ae7f1e735`, `launch=db://assets/scenes/Fe003Dev.scene`）
- `web-mobile`：Cocos 退出码 `36` (`elapsedMs=81960`, `stagedFilesCount=345`)；`audit-build-isolation` **PASS**（`files=143`, `bytes=4067560`, `digest=397386a76d89a128ce184eda8ed995e6b3dd98bab42fed6d359754113a58af2f`, `launch=db://assets/scenes/MainGame.scene`）
- `wechatgame`：Cocos 退出码 `36` (`elapsedMs=80244`, `stagedFilesCount=351`)；`audit-build-isolation` **PASS**（`files=155`, `bytes=3979505`, `digest=b7c455f9873c70fc1a706255493b18346ca76ba04c53d90ad28ffde51a3810bd`, `launch=db://assets/scenes/MainGame.scene`）
- 原始日志：`E:\idle-fishing-fe-ui-001-evidence\checkpoint-c\local-build.log`、`build-audits.log`

---

## 7. 微信主包体积变化

来自 `node tests/frontend/fe-000/verify-wechat-build.mjs "E:\idle-fishing-fe-ui-001-evidence\c-local-build\build\wechatgame"` 实测结果（**10/10 checks passed**）：
- **totalFiles / totalKB**：`155` files / `3979505` bytes = **`3886.24 KB`**
- **mainFiles / mainKB**：`148` files / `3976908` bytes = **`3883.70 KB`**（微信小游戏主包上限 `4096 KB`，剩余空间 **`212.30 KB`**）
- **subpackage (`subpackages/spike-pack`)**：`7` files / `2597` bytes = **`2.54 KB`**
- **相对 Checkpoint B-R1 基线（`3826.8 KB`）变化**：**`+56.90 KB`**（全部为 6 页 UI TypeScript 编译产物增长，新增图片/音频资源为 0 B，包体安全充裕）。

---

## 8. 仍未覆盖的功能、接口限制及 NOT_RUN 项

### 8.1 接口与功能边界
- **`BE-010` 激励广告暂停**：所有 5 项广告入口在正式运行态下保持禁用；仅在 `fe-ui-001-checkpoint-c.test.ts` 与 `DevFakeAdCoordinator` 下验证过协议交接 (`BEGIN_AD`) 且严格校验无前端发奖/资产变化。
- **`GAP-01`～`GAP-05` 延续延期**：不新增设计文档外的本地缓存/排行榜或未授权接口；`CollectionPanel` 中 `recordHistory` 仅当后端已产生历史记录条目时展示刷新轨迹；成就面板当后端为 `COMPLEX`/无 `progress` 时不伪造百分比数字。
- **独立 `TX_STATE_CORRUPT` 实机浏览器注入**：`SaveAndReportsPanel` 对损坏标记确认与状态漂移关闭弹窗已通过真实 `BE-009` 单元测试 `C-T06` 验证，Chrome 实机下验证了 `RUNNING -> delete confirm -> DELETED -> startNewGame -> RUNNING`。

### 8.2 诚实列明 `NOT_RUN`（交由 Codex 或后续阶段执行）
1. **Codex 干净 detached 工作树构建**：本轮构建在外部工作区暂存目录 `c-local-build` 完成，待 Codex 提交/生成干净候选后执行正式构建。
2. **Layer-3 产物可信来源校验**（`verify-build-artifacts.mjs` / `--verify-artifact-provenance`）：当前仅运行结构隔离审计（`scope=STRUCTURAL_ISOLATION_ONLY`），未在仓库内正式构建记录上执行 Layer-3 SHA 溯源核验。
3. **`fe-002-r2` / `fe-002-r3` / `fe-002-r4` 真机浏览器探针脚本**：本次已在 3 视口执行 Checkpoint C 专项 Chrome 验证 `verify-chrome-c.mjs`，上述早期独立 Chrome probe 未重跑。
4. **正式 `web-mobile`（`PRODUCTION_UNBOUND`）浏览器加载运行验证**：本次仅检查静态打包与隔离通过（`status=PASS`, `launch=MainGame.scene`），未用 Chrome 打开 `web-mobile` 无开发绑定包。
5. **微信开发者工具导入与真机小游戏运行**：无真机/微信开发者工具自动化环境，微信 CAPSULE/文件系统行为仅通过 Node 模拟与 `verify-wechat-build.mjs` 静态结构验证。
6. **历史 6 目标兼容性 / `favicon` 等非本轮交付脚本**：未重跑与本轮无关的历史兼容脚本。

---

## 9. 受保护路径差异检查

通过 `git diff --stat HEAD -- ...` 核验以下全部受保护路径，**输出均为空（0 修改）**：
- `packages/**`（含 BE-009 冻结运行时、contracts、game-core、game-config、game-application）
- `config/**`、`docs/**`
- `apps/game-client/scripts/build-cocos.mjs`、`apps/game-client/assets/resources/**`
- `apps/game-client/assets/scripts/testing/DevConfigFixture.ts`
- `apps/game-client/assets/scripts/application/FormalAppController.ts`
- 已接受的 Checkpoint A / B / B-R1 UI 文件：`MainGameShellView.ts`、`FishingMainPanel.ts`、`WarehousePanel.ts`、`ShopPanel.ts`、`GearAndSpotsPanel.ts`、`ui-kit/*`
- 历史测试（`fe-ui-001-checkpoint-a/b/b-r1.test.ts`）及既有历史报告均保持零改动；无 `git commit`、`push`、`merge` 或 `tag` 操作。

---

## 10. 移交 Codex 的本地证据路径

- 构建暂存与三目标产物：`E:\idle-fishing-fe-ui-001-evidence\c-local-build\build\`（含 `web-mobile-fe003-dev`、`web-mobile`、`wechatgame`）
- Chrome 3 视口实机截图与 JSON 报告：`E:\idle-fishing-fe-ui-001-evidence\checkpoint-c\chrome-c-report.json` 及同目录 `*-430x900.png`、`*-360x640.png`、`*-320x568.png`
- 专项测试与历史回归日志：`E:\idle-fishing-fe-ui-001-evidence\checkpoint-c\fe-ui-001-tests.log`、`regressions.log`、`fe003-r1.log`、`build-audits.log`、`local-build.log`
- 历史报告重定向隔离目录：`E:\idle-fishing-fe-ui-001-evidence\checkpoint-c\legacy-reports\`
