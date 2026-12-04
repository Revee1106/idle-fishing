# FE-002 实现报告（IMPLEMENTATION_REPORT）

## 1. 任务概况与工程基线

- **任务编号**：FE-002（正式应用 API 接入与核心游戏表现层，IF-012 前置开发子任务）
- **任务性质**：真实业务 API 接入 + 竖屏 Code First 功能表现层（不含未批准美术稿/正式发行内容/BE-009 持久化/BE-010 广告发奖）
- **后端冻结基线 SHA**：`90fb179b029bbe3a894118bfe2fd93d53eacec3d`（BE-008_FINAL_PASS）
- **历史前端集成分支 SHA**：`dd0342da5ef850a6d4bcd0ba225b495fe7b03d03`（`integration/be-002-final`）
- **共同祖先 SHA**：`b820d85c1b1b7d800cb8d0534ae088555aaba9c5`
- **当前开发分支**：`dev/fe-002`（基于 `90fb179b029bbe3a894118bfe2fd93d53eacec3d` 创建，以 `--no-ff` 正常合并历史前端集成提交 `dd0342da5ef850a6d4bcd0ba225b495fe7b03d03`，合并基线提交 `f259ba9fede5f31fb6e3e88faa1280bedfd9b615`）
- **工作树所有权审计**：本次修改 100% 落在前端可写目录（`apps/game-client/`、`tests/frontend/`、`reports/frontend/`），对 `packages/`、`config/`、`docs/`、`tests/backend/`、`reports/backend/` 及根配置文件零改动。

---

## 2. 工作包实现明细（FE-002-A ～ FE-002-J）

### FE-002-A：真实业务产物装配
- **同步与校验脚本**：`apps/game-client/scripts/sync-be008-runtime.mjs`
  - 从 BE-008 冻结基线构建后的 `packages/{game-config,game-core,game-application}/dist/cocos` 同步未经修改的正式产物至 gitignored 目录 `apps/game-client/assets/scripts/runtime-dist/`，并自动剔除历史遗留 `spike/` 与 `acceptance/` 目录（共排除 29 个非正式文件）。
  - 逐文件执行 SHA-256 一致性核验、零裸模块名、零 Node 专有内置依赖、零 CommonJS 语法、零不可解析 `.ts` 引用与完整相对模块导入图校验。
  - 输出来源追踪证据：`reports/frontend/FE-002/evidence/runtime-provenance.json`（146 个文件、73 个 `.mjs` 模块，合并清单摘要 `18e45170a07527915ed6707895a9c152a44c9e6f8b495bdcfee86e2853e60a0f`）。
- **正式业务桥接层**：`apps/game-client/assets/scripts/app/BusinessRuntimeBridge.ts`
  - 统一导出真实 `createProductionFishingEngine`、`createGameApplication`、`configApi`、`validateConfig`、`inspectConfig`，所有业务类型严格来自 `@idle-fishing/contracts`（`import type`），前端未复制任何后端核心逻辑或公式。
- **Cocos 3.8.8 编译器兼容修复**：在 `apps/game-client/settings/v2/packages/project.json` 中显式设置 `"script": { "loose": false }`，解决 Cocos Creator 3.8.8 默认 Babel loose 模式将 BE-008 `dist/cocos` 中 `[...this.listeners]` / `[...configs.values()]` 错误编译为 `[].concat(...)` 导致的运行时故障（详见 `ISSUE_REPORT.md` 与 `BACKEND_HANDOFF.md`）。

### FE-002-B：开发测试端口隔离与正式入口阻断
- **正式装配门禁**：`apps/game-client/assets/scripts/app/ProductionRuntimeAssembly.ts`（`assembleProductionApplication`）与 `apps/game-client/assets/scripts/bootstrap/FormalGameBootEntry.ts`（`MainGame.scene`）
  - 零静态引用 `testing/` 目录下任何模块。
  - 当正式内容配置（ISS-005）或 BE-009 真实三槽 `SaveRepository` 缺失时，强制保持 `PRODUCTION_UNBOUND` 阻断态并明确展示缺失项清单，绝不静默回退至 `MemorySave`、`FakeAdCoordinator` 或开发夹具。
- **隔离开发装配**：
  - `apps/game-client/assets/scripts/testing/DevConfigFixture.ts`：构建通过真实 `validateConfig(..., 'RELEASE')` 校验的受控测试配置（`contentPackId: 'pack.fe002.dev.isolated'`），涵盖多地区（含隐藏地区 `region.secret`）、多钓位、多装备（含隐藏未获特殊竿 `rod.special`）、鱼种（含隐藏鱼 `species.hidden` 与常规/神秘鱼种）、鱼缸与商店货架、仓库扩容档位、简单/复合/隐藏成就与发现、5 类广告与鱼饵补给。
  - `apps/game-client/assets/scripts/testing/DevRuntimePorts.ts`：提供 `DevControllableClock`、`DevIdentityProvider`、`DevMemorySaveRepository`（支持 `SAVE_UNCERTAIN`、`TX_STATE_CORRUPT`、`CONCURRENT_RECOVERY_STATE_CHANGED` 等受控故障注入）、`DevDeleteEvidencePort`、默认关闭的隔离 `DevFakeAdCoordinator`（仅测交接，不伪造 `REWARDED`）及受控只读 `OfflineReport` 夹具；强制校验 `{ explicitDevAssembly: true }`。
  - `apps/game-client/assets/scripts/testing/Fe002DevBootEntry.ts` + `apps/game-client/assets/scenes/Fe002Dev.scene`：与正式入口完全分离，独立构建配置 `buildConfig_web-mobile_fe002_dev.json` 输出至 `build/web-mobile-fe002-dev/`；保留旧 S0 技术验证场景于 `buildConfig_web-mobile_s0.json`，正式 `buildConfig_web-mobile.json` 与 `buildConfig_wechatgame.json` 均仅包含 `MainGame.scene`。

### FE-002-C / D：应用外壳、生命周期、统一命令与订阅层
- **核心控制器演进**：`apps/game-client/assets/scripts/app/FormalAppController.ts`
  - 100% 兼容 FE-001 既有回归接口与不变量（共享 `initialize()`、同步重入防并发、旧世代迟到回执隔离、单在途命令串行化、非资产通知响应、`deleteAccount` 二次确认与 `DELETED -> startNewGame` 显式门禁）。
  - 新增 `EXPLICIT_DEV_REAL_ENGINE` 装配模式、`tick(deltaMs)`、保留原信封的 `dispatchCommandWithEnvelope()`（支持合法幂等重放与 `STALE_REVISION` 不消费新 `seq`）、`requestDelete()` / `confirmDelete()` / `clearDeleteChallenge()` 及完整只读查询透传（`queryFish`、`queryFishArchive`、`queryEncyclopedia`、`queryRecords`、`queryRecordHistory`、`queryReports`、`queryAdmission`）。
  - `ShellViewState` 完整暴露 `player`、`fishing`、`inventory`、`equipmentCatalog`、`regions`、`offers`、`aquarium`、`policies`、`achievements`、`discoveries`、`lifetimeStats`、`adOptions`、`adStatus` 等正式 ReadApi 投影。
- **前台单驱动器**：`apps/game-client/assets/scripts/app/GameForegroundTicker.ts`
  - 单一应用级驱动，仅在前台 + `RUNNING` + `READY` 且无在途命令时调用 `controller.tick(dtMs)`；切换页签不中断钓鱼；`onHide` / 非 `RUNNING` / 组件销毁立即暂停或清理；绝不自行在前端发放金币、经验或鱼获。
- **用户可读错误与状态映射**：`apps/game-client/assets/scripts/app/ErrorMessages.ts`
  - 覆盖全部 43 个 `ErrorCode`、17 个 `SaveFailure`、`RunState`、`FishingPhase`、`PauseReason`、稀有度、体格、水域、广告类型与时长格式化。

### FE-002-E ～ FE-002-J：竖屏 Code First 表现层（10 模块面板）
- **通用主题、确认弹窗与主外壳**：
  - `apps/game-client/assets/scripts/ui/GameTheme.ts`
  - `apps/game-client/assets/scripts/ui/ConfirmDialog.ts`（保护鱼二次确认、不可逆删档二次确认、受控损坏标记恢复确认）
  - `apps/game-client/assets/scripts/ui/MainGameShellView.ts`（接入 `ViewportSafeArea` 竖屏安全区、`ShellRouter`、`RuntimeLifecycleProvider`、`GameForegroundTicker`、底部双排 10 入口导航栏）
- **10 个功能面板**（`apps/game-client/assets/scripts/ui/panels/`）：
  1. `FishingMainPanel.ts`：等级/XP/金币、离线额度、加速/广告概要、地区/钓位/装备、后端权威阶段与公开进度、开始/停止/继续/恢复首选鱼饵、待处理鱼提醒与最近结果/通知；严禁展示 `PlannedFish`/`FightPlan`/隐藏概率/保底。
  2. `GearAndRegionPanel.ts`：已拥有装备与公开目录（隐藏未获特殊竿）、草稿区选择与实时 `admission` 校验、解锁地区与切换配置（非法配置拒绝不自动替换）。
  3. `StatsPanel.ts`：等级/未分配点/生效属性展示、`ALLOCATE_STATS`、免费与金币 `RESET_STATS`，广告重置真实受 `AD_UNAVAILABLE` 阻断。
  4. `ShopPanel.ts`：消费 `offers` 展示价格/资格/拥有态/可负担态，通过真实 `BUY` 执行购买，支持鱼饵补给与装备购买及失败反馈。
  5. `WarehousePanel.ts`：消费 `fish()` 透明分页与不透明 `cursor`（`STALE_REVISION` 归首页）、待处理鱼 `PENDING`（`CLAIM_PENDING_FISH` / `SELL_PENDING_FISH`）、鱼获档案 `fishArchive()`、`SET_FISH_LOCK`、锁定/保护鱼 `FISH_PROTECTED` 二次确认出售、`EXPAND_WAREHOUSE`、`MOVE_FISH`。
  6. `AquariumPanel.ts`：展示 `aquarium()` 已有鱼缸与槽位、水体兼容性、容量占用、展示位与货架，支持 `BUY_TANK`、`UPGRADE_TANK`、`EXPAND_AQUARIUM_SLOTS`、`MOVE_FISH`。
  7. `PoliciesPanel.ts`：草稿与生效策略双视图，支持保留规则、出售规则、满仓溢出策略、自动补货配置，统一通过 `SET_POLICIES` 提交。
  8. `CollectionPanel.ts`：4 子页签（图鉴 `encyclopedia`、纪录 `records` + `recordHistory`、成就/发现 `achievements`/`discoveries`、生涯统计 `lifetimeStats`），严格遵守隐藏鱼种/隐藏成就/复杂成就白名单。
  9. `AdsPanel.ts`：基于 `adOptions()` + `adStatus()` 渲染全部 5 类广告（加速/离线延时/重置属性/离线金币加成/鱼饵补给），无 `AdCoordinator` 时真实展示 `AD_UNAVAILABLE` 且不伪造奖励，兼容可选字段缺失。
  10. `SaveAndReportsPanel.ts`：持久化状态、受控标准恢复、受控损坏标记恢复确认、两步删档（`requestDelete -> confirmDelete`）、仅 `DELETED` 可触发的 `startNewGame`、以及 `reports()` 只读离线报告展示（浏览不二次发奖）。

---

## 3. 明确尚未完成/边界声明

本轮严格遵循授权边界，**未伪装或声称以下待后续任务完成的能力已可发行**：
- 真实三槽持久化、跨重开真机存档与正式离线补算（由 **BE-009** 承接）
- 真实广告发奖事务与微信真机激励视频广告位（由 **BE-010** 承接，见 ISS-001）
- 正式数值与发行内容包（由设计方在 `config/rules/`、`config/content/` 交付，见 ISS-005）
- 正式美术资源、插画、字体与最终动效包装
- 微信开发者工具与真机（Android/iOS）FE-002 运行态验收（本机未安装微信开发者工具 CLI，本轮已如实标注 `NOT_RUN`）
