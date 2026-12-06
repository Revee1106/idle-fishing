# FE-D07：历史回归策略与并行开发边界（Regression Strategy & Parallel Boundaries）

本文响应 `FE-003-PRE` §11（FE-D07），逐项梳理 FE-002 已冻结的 117 项 Node 测试、独立探针、Chrome/UI 与构建验收资产在 BE-009 升级后的继承策略，明确所有受影响断言并制定并行开发边界。

---

## 1. 历史验收资产分级回归矩阵

**铁律**：不得将 BE-008 基线结果与 BE-009 新集成基线结果混为同一组验收；不得擅自删除历史测试或放宽断言。

| 历史验收项 | 冻结规模 | 在 `dev/fe-002`（BE-008 基线） | 在 `dev/fe-003`（BE-009 集成基线） | 类别 |
| --- | --- | --- | --- | --- |
| `FE-000` Node 套件 | `36/36` | 原样保留可复验 | 零改动原样运行并全部通过 | A · 保持不变 |
| `FE-001` Node 套件 | `32/32` | 原样保留可复验 | 零改动原样运行并全部通过 | A · 保持不变 |
| `FE-002-R1` Node 套件 | `11/11` | 原样保留可复验 | 业务语义 100% 保留通过（仅运行器前置同步指向 BE-009，见 §2.3） | B · 语义不变 |
| `FE-002-R5` Node 套件 | `3/3` | 原样保留可复验 | 业务语义 100% 保留通过（20/100 轮等价句柄 + WeakRef GC + 1200/3000 有界性） | B · 语义不变 |
| 原独立探针 32 / 33 | `5/5`、`7/7` | 原样保留可复验 | 在 BE-009 运行时完整复跑通过（含 `290/1/1/2`、一次扣费、三种提交方式） | B · 语义不变 |
| 原 9 项真实应用重放探针 & 生命周期 L1～L7 & GC | `9/9`、`9/9`、`18/19`、`98/99`、`48/48`、`118/118` | 原样保留可复验 | 在 BE-009 运行时完整复跑通过 | B · 语义不变 |
| `FE-002` Node 套件（`fe002-controller-unit` + `fe002-real-engine-e2e`） | `19/19` | 19/19（含 BE-008 `B11` `OFFLINE_SETTLING` 门禁） | **18/19 语义不变；仅 `B11` 受 BE-009 正式离线结算启用影响**（见 §2.1，待 `DEC-07` 批准） | C · 需审批阶段断言 |
| `FE-002-R2` / `R3` / `R4` 套件（构建隔离与故障失败关闭） | `6/6`、`5/5`、`5/5` | 原样保留可复验 | 构建与故障清理语义不变；测试内对 `scripts/sync-be008-runtime.mjs` 的固定文件名引用需按 `DEC-02`/`DEC-07` 兼容处理（见 §2.3） | C · 同步脚本路径兼容 |
| Chrome FE-002 E2E（14 项）与真实鼠标操作（5 项） | `14/14`、`5/5` | 原样保留可复验 | 13/14 语义不变；仅正式入口 `blockedReasons.length >= 2` 需按 §2.2 核查（待 `DEC-07` 批准） | C · 需审批阶段断言 |
| S0 (`web-mobile-s0`) 与 FE-001 (`web-mobile-fe001-dev`) 历史 Web 回归 | `40/40`、`11/11` | 原样保留可复验 | 零改动继续通过 | A · 保持不变 |

---

## 2. 受 BE-009 正式升级影响的精确断言清单（待负责人批准 `DEC-07`）

以下为源码逐行核查确认的**全部**与 BE-008 阶段特征绑定的历史断言，**本轮未做任何修改**：

### 2.1 `tests/frontend/fe-002/fe002-real-engine-e2e.test.ts:602-627`（用例 `B11`）
- **原断言**：`onHide()` → 时钟前推 5000ms → `onShow()` 后断言：
  - `assert.equal(bundle.controller.getState().runState, 'OFFLINE_SETTLING')`（第 616 行）
  - `assert.equal(bundle.controller.getState().canDispatchBusinessCommands, false)`（第 617 行）
  - 随后 `START_FISHING` 返回 `NOT_RUNNING`（第 622 行）
- **变更原因与正式依据**：第 615 行原注释已明确写明 `// BE-008 honestly holds OFFLINE_SETTLING gate until BE-009 offline settlement lands`。升级至 BE-009（`03c64fc6`）后，`onShow()` 正式执行分片离线补算并落盘 `OfflineReport`，完成后自动收口返回 `RUNNING` + `READY`（见 `docs/interfaces/22-BE-009补充设计决议.md` C01）。
- **建议新预期（待批）**：保留原 BE-008 冻结分支测试不动；在 `dev/fe-003` 上将 `B11` 对应 BE-009 预期明确更新或拆分为 BE-009 离线结算用例：验证 `onShow()` 完成后 `runState === 'RUNNING'`、`persistence.status === 'READY'`、产生真实 `OfflineReport` 且 `tick`/命令恢复可用（同时保留 `OFFLINE_SETTLING` 期间阻塞命令的独立可控测试）。

### 2.2 `tests/frontend/fe-002/verify-fe002-web.mjs:266-270`（正式入口阻断检查）
- **原断言**：在正式 `MainGame.scene`（`web-mobile`）上检查 `prodStatus.bindingMode === 'PRODUCTION_UNBOUND' && prodStatus.blockedReasons.length >= 2`。
- **变更原因与正式依据**：FE-002 时正式入口同时缺少 `ISS-005` 正式内容与 `BE-009` 真实持久化（`blockedReasons` 长度 ≥ 2）。FE-003 在 Chrome Web 上装配真实 `WebIndexedDbFilePort`、`createWebSaveDomainLock`、`RuntimeIdentityProvider`、`RuntimeClockProvider` 后，若仅剩 `ISS-005`（`versions: null`）未交付，`blockedReasons` 在 Chrome Secure Context 下长度为 `1`（即 `['FORMAL_CONTENT_CONFIG_MISSING (ISS-005: ...)']`），但仍保持 `PRODUCTION_UNBOUND`。
- **建议新预期（待批）**：正式入口仍严格断言 `bindingMode === 'PRODUCTION_UNBOUND'` 及包含 `FORMAL_CONTENT_CONFIG_MISSING`，将 `blockedReasons.length >= 2` 调整为 `blockedReasons.length >= 1`（或明确断言仅剩未交付项）。

### 2.3 运行时同步脚本文件名依赖（`run-fe002*-tests.mjs`、`fe002-r2/r3/r4-tests.mjs`、`build-cocos.mjs`、`prepare-cc-declarations.mjs`）
- **现状**：上述测试与构建脚本直接调用或在临时沙箱中 stub `apps/game-client/scripts/sync-be008-runtime.mjs`。
- **建议方案（详见 `DEC-02`）**：
  - 方案 1：新增 `sync-be009-runtime.mjs` 作为 BE-009 正式同步器，`build-cocos.mjs` / `prepare-cc-declarations.mjs` / FE-003 新套件调用 `sync-be009-runtime.mjs`，同时在 `dev/fe-003` 保留兼容桥接或经批准统一升级测试调用点（推荐保留 `fe002-r2/r3/r4` 故障注入对同步脚本缺失/失败的同等校验能力，避免静默跳过）。

---

## 3. 并行开发所有权边界与 BE-010 交接预留

依据根目录 [`AGENTS.md`](../../../AGENTS.md)：

| 域 | 唯一责任方 | FE-003 与 BE-010 并行期间约束 |
| --- | --- | --- |
| `packages/game-core/`、`packages/game-application/`、`packages/game-config/`、`tests/backend/`、`reports/backend/` | 后端 AI | FE-003 **零修改**；仅只读消费已冻结 BE-009 `03c64fc6` |
| `apps/game-client/`、`tests/frontend/`、`reports/frontend/` | 前端 AI | BE-010 **零修改**；FE-003 全部改动严格落在此范围 |
| `docs/`、`packages/contracts/`、`config/rules/`、`config/content/` | 设计方 | 前后端均不得擅自修改；任何契约增量须先提 `CONTRACT_BLOCKED` 经设计方批准后同步 |
| 根目录 `package.json`、`package-lock.json`、`tsconfig*.json` | 必须任务前指定唯一修改方 | FE-003 **不需要**修改任何根目录构建配置或锁文件（BE-009 已内置 `verify:be009` 与预构建命令），从而彻底避免与 BE-010 冲突 |

### 向后续 BE-010 广告接入的交接预留
FE-003 完成冻结后，向后续广告接入（`FE-004` / `IF-010` 联调）交付：
1. 已就绪的 `ProductionRuntimeAssembly` 可选 `ad?: AdCoordinator` 注入槽位（当前明确 `undefined` → 真实 `AD_UNAVAILABLE`）；
2. 已打通 BE-009 持久化后的真实 `OfflineReport` 与 `adRewardGold` 只读投影，供后续 `GOLD` 广告领取事务消费；
3. 零破坏的 FE-002 重试体系与 117+ FE-003 持久化回归门禁。
