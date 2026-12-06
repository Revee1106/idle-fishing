# FE-003 待项目负责人裁决的设计决议清单（Design Decisions Required）

本文件汇总 FE-003 正式编码启动前**必须由项目负责人正式裁决**的 9 项设计问题。在获得明确书面批准前，任何建议方案均不得视为已批准正式设计，**不得启动 FE-003 生产代码实现**。

---

## 决议总览

| 编号 | 议题 | 推荐方案 | 当前状态 |
| --- | --- | --- | :---: |
| `DEC-01` | FE-002 与 BE-009 双分支集成方式 | 方案 A1：在 `dev/fe-003` 上 `--no-ff` 合并 `f152de61`（或 A2 合并 `03c64fc6`） | **PENDING_APPROVAL** |
| `DEC-02` | BE-009 运行时同步脚本与历史同步脚本处置 | 方案 A：新增 `sync-be009-runtime.mjs` + `fe003-runtime-provenance.json`，保留历史脚本兼容测试 | **PENDING_APPROVAL** |
| `DEC-03` | Web 与微信小游戏可靠 `SaveDomainLock` 支持边界 | 方案 A：Web 启用 `createWebSaveDomainLock` + 双标签页实测；微信保持 fail-closed (`BLOCKED`) 直至后续真机锁方案批准 | **PENDING_APPROVAL** |
| `DEC-04` | 正式、开发与 S0 遗留存档命名空间划分 | 方案 A：三套物理分库/分目录命名空间（`prod` / `fe003_dev` / S0 遗留只读忽略） | **PENDING_APPROVAL** |
| `DEC-05` | `ISS-005` 未交付时正式入口 `MainGame.scene` 行为 | 方案 A：保持 `PRODUCTION_UNBOUND`（仅剩 `ISS-005` 及微信锁阻断），单测/集成通过注入 `VersionResolver` 验证 `PRODUCTION_REAL` | **PENDING_APPROVAL** |
| `DEC-06` | BE-009 真实持久化集成测试入口设置 | 方案 A：新增独立 `Fe003Dev.scene` + `web-mobile-fe003-dev` 目标（直连真实 IndexedDB + Web Locks，不含内存假存档） | **PENDING_APPROVAL** |
| `DEC-07` | 受 BE-009 升级影响的 2 处历史测试断言处置 | 方案 A：冻结 `dev/fe-002` 原样保留 BE-008 117/117；`dev/fe-003` 批准更新 `B11` 与 `verify-fe002-web:269` 并单独记录对照 | **PENDING_APPROVAL** |
| `DEC-08` | 微信开发者工具与 Android/iOS 真机门禁阶段安排 | 方案 A：FE-003 范围完成 Web（Node + Chrome IDB + Chrome 双标签页）与微信 L4 适配/静态构建；微信 L5/L6 保持 `NOT_RUN` 留待 `IF-012` | **PENDING_APPROVAL** |
| `DEC-09` | 公共契约变更确认 | 方案 A：**0 项新增公共契约变更**（仅消费 BE-009 已批准的 `RecoveryFailureReason` 与 `CatchArchive` 增量） | **PENDING_APPROVAL** |

---

## 逐项详细评估

### `DEC-01`：FE-002 与 BE-009 双分支集成方式
- **实证依据**：`merge-base(3a3d2a5b, f152de61) = 90fb179b`，693 个前端改动文件与 453 个后端改动文件**重叠数为 `0`**。
- **备选方案**：
  - **方案 A1（推荐）**：授权在 `dev/fe-003` 执行 `git merge --no-ff f152de61fd5a4adeba14991e5dc3489d92eb0105`，一次性同步 BE-009 代码、契约、根 `verify:be009` 与冻结归档，保证单仓 clean checkout 100% 可复现且与 `dev/be-010` 隔离。
  - **方案 A2**：在 `dev/fe-003` 执行 `git merge --no-ff 03c64fc6e1057c9cee8c813450d1b43b447384f4`（仅合并冻结代码不含后端归档证据，减少仓库拉取增量，同样 0 冲突）。
  - **方案 B（不推荐）**：不合并分支，外挂 BE-009 worktree 同步 `dist/cocos`——会导致 `packages/contracts` 停留在 BE-008 与 `runtime-dist` 类型撕裂，破坏 clean checkout 可复现性。
- **需裁决**：批准 A1、A2 或 B。

### `DEC-02`：BE-009 运行时同步脚本与指纹策略
- **背景**：`apps/game-client/scripts/sync-be008-runtime.mjs` 硬编码 `EXPECTED_BE008_SHA = '90fb179b...'` 且被历史测试 `fe002-r2/r3/r4-tests.mjs` 与 `run-fe002*-tests.mjs` 直接引用。
- **备选方案**：
  - **方案 A（推荐）**：新增 `sync-be009-runtime.mjs`（锁定 `03c64fc6`，产出 `build/fe003-runtime-provenance.json` 与全新 `combinedManifestSha256`），`build-cocos.mjs`、`prepare-cc-declarations.mjs` 与 FE-003 套件切换调用 `sync-be009-runtime.mjs`；历史测试中依赖同步脚本故障注入的用例在 `dev/fe-003` 按批准指向新脚本或保留薄代理。
  - **方案 B**：将原脚本重命名/改造为参数化 `sync-backend-runtime.mjs --baseline=be-009`。
- **需裁决**：批准 A 或 B。

### `DEC-03`：Web 与微信小游戏可靠 `SaveDomainLock` 支持边界（关键平台门禁）
- **实证依据**：Web Chrome 在 Secure Context 下原生支持 `navigator.locks`（BE-009 已提供 `createWebSaveDomainLock`）；**微信小游戏无 Web Locks API 也无 OS `flock`**，且 BE-009 明确禁止以单实例内存锁冒充跨实例可靠锁。
- **备选方案**：
  - **方案 A（推荐，严格 fail-closed）**：FE-003 在 Web 启用真实 `createWebSaveDomainLock(navigator.locks)` 并以 Chrome 真实双标签页验证；微信平台在缺少经验证的跨实例锁机制前保持 `lock = undefined`（`PRODUCTION_UNBOUND` / `LOCK_UNAVAILABLE`），登记为 `BLOCKED`，不降低 BE-009 锁标准。
  - **方案 B（需设计方新决议）**：由设计方另行评估微信小游戏单实例进程模型是否允许定义经批准的平台互斥假设并补充至 `docs/interfaces/19`；未批准前不得实施。
- **需裁决**：确认采用方案 A，或是否启动方案 B 的设计方专项评估。

### `DEC-04`：正式、开发与 S0 遗留存档命名空间
- **方案 A（推荐）**：物理分库分目录隔离（详见 [`BUILD_AND_RUNTIME_ISOLATION_SPEC.md`](BUILD_AND_RUNTIME_ISOLATION_SPEC.md) §4）：
  - S0 遗留：`idle_fishing_fs_v1`（`idle_fishing_spike_fs:*`）/ 微信 `USER_DATA_PATH/idle_fishing/`（永不自动迁移）
  - FE-003 持久化测试：`idle_fishing_fe003_dev_v1`（`dev.fe003.web.persistent`）/ 微信 `idle_fishing_fe003_dev_v1/`
  - 正式生产：`idle_fishing_prod_v1`（`prod.web.main`）/ 微信 `idle_fishing_prod_v1/`（`prod.wechat.main`）
- **需裁决**：确认命名空间命名与物理分库策略。

### `DEC-05`：`ISS-005` 未完成时的正式入口（`MainGame.scene`）行为
- **方案 A（推荐）**：`MainGame.scene` 仍装配真实平台持久化端口，但因 `ISS-005` 正式配置（`versions: null`）尚未交付，**强制保持 `PRODUCTION_UNBOUND`**（Web 显示仅缺 `ISS-005`，微信同时显示缺 `SaveDomainLock`），绝不回退 `DevConfigFixture` 或内存存档；`PRODUCTION_REAL` 完整路径通过自动化测试注入合规 `VersionResolver` 实测。
- **需裁决**：确认该正式入口阻断行为与阻断理由展示口径。

### `DEC-06`：BE-009 真实持久化集成测试入口设置
- **备选方案**：
  - **方案 A（推荐）**：新增独立 `Fe003Dev.scene` + `testing/Fe003DevBootEntry.ts` + 构建目标 `web-mobile-fe003-dev`，直连真实 `createPersistentGameApplication` + `WebIndexedDbFilePort` + `createWebSaveDomainLock`（编译白名单物理不含 `DevMemorySaveRepository`）；保留 `Fe002Dev.scene` / `web-mobile-fe002-dev` 供 FE-002 Chrome 14 项及历史探针回归。
  - **方案 B**：直接改造 `Fe002Dev.scene` 为真实持久化（风险：可能扰动 FE-002 历史 E2E 与内存故障探针隔离）。
- **需裁决**：批准方案 A 或 B。

### `DEC-07`：受 BE-009 升级影响的历史测试断言处理
- **具体涉及 2 处实证断言**（详见 [`REGRESSION_STRATEGY.md`](REGRESSION_STRATEGY.md) §2）：
  1. `fe002-real-engine-e2e.test.ts:616`（`B11`）：BE-008 `onShow()` 停留在 `OFFLINE_SETTLING` → BE-009 正式完成离线结算回到 `RUNNING/READY`；
  2. `verify-fe002-web.mjs:269`：正式入口 `blockedReasons.length >= 2` → Web 装配真实持久化后仅剩 `ISS-005`（长度 `1`，仍为 `PRODUCTION_UNBOUND`）。
- **方案 A（推荐）**：`dev/fe-002` 冻结基线保持 0 改动；在 `dev/fe-003` 上经批准将 `B11` 更新为验证 BE-009 离线结算 + 补充独立 `OFFLINE_SETTLING` 门禁测试，将 `verify-fe002-web.mjs:269` 调整为验证 `PRODUCTION_UNBOUND` 且含 `FORMAL_CONTENT_CONFIG_MISSING`（`length >= 1`），并在报告中显式列明 BE-008 vs BE-009 对照，不混计结果。
- **需裁决**：批准上述 2 处阶段性断言的明确变更口径。

### `DEC-08`：微信开发者工具与真机门禁阶段安排
- **方案 A（推荐）**：FE-003 阶段完成 L1 Node、L2 Chrome 真实 IndexedDB、L3 Chrome 真实双标签页 Web Locks、L4 微信 `WeChatFsFilePort` 模拟适配与 `wechatgame` 构建隔离审计；微信开发者工具运行态（L5）与 Android/iOS 真机（L6）如实标记 `NOT_RUN`，纳入 `IF-012` 发行前置门禁（若负责人提供已开启服务端口的微信 IDE/真机环境，可在 FE-003 补充实测）。
- **需裁决**：确认 FE-003 放行门禁范围与微信真机阶段划分。

### `DEC-09`：公共契约变更确认
- **方案 A（推荐）**：确认 FE-003 **不申请新增公共契约修改**，仅消费 BE-009 已批准冻结的 `packages/contracts/src/index.ts`（含 `RecoveryFailureReason` 与 `CatchArchive` 内部字段）。
- **需裁决**：确认零新增契约变更边界。
