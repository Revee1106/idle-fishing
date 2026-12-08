# FE-003 设计补充决议与实施基线（DESIGN_DISPOSITION）

- **状态**：`FE-003_IMPLEMENTATION_AUTHORIZED`
- **关联 PRE 基线**：`87498b57ab7e56f27278502bd674d65a341f5ae8`（`reports/frontend/FE-003-PRE/`）
- **目标冻结后端**：BE-009（代码 `03c64fc6e1057c9cee8c813450d1b43b447384f4` / 归档 `f152de61fd5a4adeba14991e5dc3489d92eb0105`）
- **前置前端基线**：FE-002（代码 `66b702425a41a7cd64be2f7a09eac131fb845e39` / 归档 `3a3d2a5ba2d3515b6b8845607a2a33bda38cedd6`）
- **实施分支**：`dev/fe-003`（`E:\idle-fishing-frontend`）

本文件记录项目负责人批准的九项正式决议（`DEC-01`～`DEC-09`）及五项强制设计补充规则（§2.1～§2.5）。凡本文件与 `FE-003-PRE` 表述存在细化或差异之处，**以本文件为准**；未涉及规则继续按 `FE-003-PRE` 及 `docs/interfaces/` 冻结文档执行。

---

## 1. 九项正式设计决议执行口径

| 编号 | 裁决结论 | 强制实施约束 |
| --- | --- | --- |
| **`DEC-01`** | **批准 A1** | 在 `dev/fe-003` 执行 `git merge --no-ff f152de61fd5a4adeba14991e5dc3489d92eb0105`，保留完整 BE-009 冻结代码、正式契约及归档证据；禁止合并移动分支 HEAD；遇到冲突立即停止并上报。 |
| **`DEC-02`** | **批准 A** | 新增 `apps/game-client/scripts/sync-be009-runtime.mjs`，生成独立 BE-009 运行时指纹及 `apps/game-client/build/fe003-runtime-provenance.json`；保留历史 `sync-be008-runtime.mjs` 原阶段语义；严禁名为 BE-008 的来源报告指向 BE-009 产物；对 `build-cocos.mjs`、`prepare-cc-declarations.mjs` 及历史故障注入测试做显式调用路径适配，保留全部原始故障覆盖能力。 |
| **`DEC-03`** | **采用 A + 微信专项** | Web 使用真实 IndexedDB + 真实 `navigator.locks`，完成真实同源双标签页验证；微信在缺少经验证的正式 `SaveDomainLock` 时维持 `BLOCKED` / `LOCK_UNAVAILABLE` / `PRODUCTION_UNBOUND`；严禁使用单实例内存锁、未经验证的单实例假设或自动失效租约；微信可靠锁可行性另设 `FE-003-WX-SPIKE`（不属于本轮代码授权）。 |
| **`DEC-04`** | **批准 A** | 实施三套物理隔离命名空间（S0 遗留 / FE-003 开发持久化 / 正式生产），存储域、物理数据库/目录、文件路径与锁名一一唯一映射；严禁自动迁移、采纳或删除 S0 实验存档；正式命名空间不随普通版本任意变更。 |
| **`DEC-05`** | **有条件批准 A** | `ISS-005` 未完成期间，正式 `MainGame.scene` 保持 `PRODUCTION_UNBOUND`；允许装配并核验正式平台端口能力，但缺正式配置时严禁启动真实 `initialize()`、严禁创建正式存档/世代/事务标记/写入探针；如实展示全部实际阻断原因，仅在全部平台端口真实就绪时断言仅剩 `ISS-005`，禁止为凑固定阻断数量而隐藏平台问题。 |
| **`DEC-06`** | **批准 A** | 新增独立 `Fe003Dev.scene`、`Fe003DevBootEntry.ts`、`web-mobile-fe003-dev`，装配真实 `createPersistentGameApplication` + 真实 IndexedDB + 真实 Web Locks + 隔离测试配置（`RELEASE` 校验不代表正式发行授权）；物理排除内存假存档与模拟 `ApplicationApi`；正式入口禁止静态或动态引入开发夹具。 |
| **`DEC-07`** | **限定范围批准 A** | 批准在 `dev/fe-003` 上迁移两处阶段性断言：① `fe002-real-engine-e2e.test.ts` `B11` 更新为 BE-009 `onShow()` 完成后恢复 `RUNNING/READY` 并产生真实可查询报告，同时**额外保留独立的 `OFFLINE_SETTLING` 进行中命令阻断验证**；② `verify-fe002-web.mjs` 正式入口在确定支持全部必要 Web 平台端口的受控环境下断言因 `ISS-005` 缺失保持 `PRODUCTION_UNBOUND`，同时**保留缺少文件系统/可靠锁/身份/单调时钟等必要端口的独立拒绝测试**。禁止仅靠放宽阈值取代验证；`dev/fe-002` 原测试保持不动。 |
| **`DEC-08`** | **修订 A** | FE-003 完成 L1～L4 验证；L5 微信开发者工具与 L6 真机保持 `NOT_RUN`；微信可靠锁单独登记 `FE-003-WX-SPIKE`（不得拖至 `IF-012` 才开始研究）；FE-003 通过不代表微信正式持久化或可发行通过。 |
| **`DEC-09`** | **批准 A** | FE-003 零新增公共契约修改；仅消费已冻结 BE-009 契约；不调整 `schemaVersion`、`engineVersion` 或正式配置。 |

---

## 2. 补充设计规则（强制落实）

### 2.1 单调时钟能力（补充 FE-D02 / FE-D03）
- 核实源码：现有 `RuntimeClockProvider` 在缺乏 `wx.getPerformance().now()` 与 `performance.now()` 时回退至 `Date.now()`（设置 `monotonicSupported = false`、`monotonicSource = 'UNSUPPORTED_WALL_FALLBACK'`），而 BE-009 `application.ts` 仅检查 `typeof options.clock.monotonicNowMs === 'function'`，**不会**自动检查前端附加字段 `monotonicSupported`。
- **强制规则**：
  1. 正式装配（`ProductionRuntimeAssembly.ts`）与开发持久化入口在调用 `createPersistentGameApplication` 前**必须显式验证单调时钟可用性**（如 `clock.monotonicSupported === true` 且采样返回非负安全整数）；
  2. **严禁**将 `Date.now()` 回退实现作为正式单调时钟传入 BE-009；缺乏可靠单调能力时必须 fail-closed（`MONOTONIC_CLOCK_UNSUPPORTED` → `PRODUCTION_UNBOUND`）；
  3. 微信小游戏 `wx.getPerformance().now()` 的真实设备单位（`ISS-003`）与可用性未经真机验证前，保留平台门禁并登记于 `WECHAT_PLATFORM_BLOCKERS.md`。

### 2.2 `RecoveryOwner` 的实际范围（基于 BE-009 冻结源码核实）
经逐行核查 BE-009 `packages/game-application/src/application.ts` 与 `save-repository.ts`：
- **仅 `recoverSave` 受 `RecoveryOwner`（`ThreeSlotSaveRepository.recover({ owner, ... })`）保护**：锁内扫描前、扫描后、首次持久化写入边界（`mutate()` 零 `await` 间隙）及收尾阶段核查 `owner.isDestroyed()`，区分返回 `CANCELLED_DESTROYED`（0 磁盘副作用）或 `COMPLETED_AFTER_DESTROY`（`mutationStarted: true`）。
- **`initialize`、`beginEpoch`、普通 `commit`、删除（`requestDelete`/`confirmDelete`）与新建（`startNewGame`）均未在 BE-009 仓库/应用层接入 `RecoveryOwner` 取消协议**：
  1. 前端控制器在调用后端前必须严格检查 `this.destroyed` 及 Phase 3 实时门禁，组件销毁后绝不发起任何新的后端持久化操作；
  2. 已进入后端的上述操作按实际正式契约完成收尾；若后端完成时前端已销毁，`FormalAppController` 与视图必须静默忽略迟到结果，**绝不重新激活控制器、派发通知或渲染已销毁 UI**；
  3. 严禁将 `recoverSave` 的 `CANCELLED_DESTROYED / COMPLETED_AFTER_DESTROY` 契约保证误宣传/泛化到所有持久化操作，亦严禁为此私自修改 BE-009。

### 2.3 存档重开与真实时间推进（修订 `ACCEPTANCE_MATRIX.md` P-02 / P-03 / P-04 口径）
- 核实 BE-009 `application.ts`：已有存档在 `initialize()` 重开时，若存在未完成 `offline` 会话或检测到非正常关闭（合成离线会话），后端会锁定目标执行真实离线补算与检查点提交；若历史槽位需零收益兼容/恢复检查点也会推进物理版本。
- **修订后验收口径**：
  - P-02 / P-03 / P-04 通用持久化重开场景验证：**已确认资产不得丢失、物理与业务版本不得非法回退、历史交易不得重复执行、任何新增业务变化必须具有正式时间推进及结算依据**（不得将合法恢复检查点或离线报告生成误判为缺陷）；
  - 当测试需要精确断言 `gold=290`、`bait=1`、`stateRevision=1`、`nextSeq=2`（如等价句柄重放与 P-03 定点购饵断言）时，必须在**受控确定性测试环境**（关闭无关自动定时器、在未开启钓鱼或确定性暂停/同步周期下）运行，排除并发自动垂钓结算等其他合法业务变化。

### 2.4 身份生成（补充 FE-D02 `RuntimeIdentityProvider`）
- Web 正式 `RuntimeIdentityProvider`（`assets/scripts/platform/RuntimeIdentityProvider.ts`）：
  - `newId()`：优先使用 `crypto.randomUUID()`，或使用 `crypto.getRandomValues(new Uint8Array(16))` 构造 RFC 4122 v4 格式唯一字符串；
  - `seed32()`：必须来自可靠的 `crypto.getRandomValues(new Uint32Array(1))[0] >>> 0`（严格 `[0, 2^32 - 1]` 无符号整数）；
  - **废除 `FE-003-PRE` 中关于“缺失 `crypto` 时回退时间戳+局部计数器”的建议**：正式装配禁止使用未经论证的时间戳+局部计数器兜底；若当前运行环境缺乏可靠身份/随机生成能力（`!RuntimeIdentityProvider.isSupported()`），`ProductionRuntimeAssembly` 必须 fail-closed（`IDENTITY_PROVIDER_UNAVAILABLE` → `PRODUCTION_UNBOUND`）；
  - 微信身份生成能力需在后续平台专项（`FE-003-WX-SPIKE` / 真机）核实；本地身份不宣称具备服务端权威认证或完整防作弊能力。

### 2.5 运行时来源核验（补充 FE-D01 `sync-be009-runtime.mjs`）
新同步脚本 `sync-be009-runtime.mjs` 执行强制多维核验：
1. `git merge-base --is-ancestor 03c64fc6e1057c9cee8c813450d1b43b447384f4 HEAD` 为真；
2. 受保护后端源码与共享构建文件相对 `03c64fc6e1057c9cee8c813450d1b43b447384f4` 零改动（`packages/`、`docs/`、`config/`、根 `package.json`、`package-lock.json`、根 `tsconfig*.json`、`tests/backend/`）；
3. 上述受保护路径无未提交本地修改；
4. 同步前彻底清空 `assets/scripts/runtime-dist/`，并按 `--build` 或存在性检查从干净 BE-009 构建产出拷贝，防止任何陈旧 BE-008 产物混入；
5. `packages/*/dist/cocos/` 与 `assets/scripts/runtime-dist/` 逐文件 SHA-256 完全一致；
6. 正式类型声明 `packages/contracts/dist/index.d.ts` 与运行时 `dist/cocos/*.d.mts` 来自同一次 BE-009 冻结构建；
7. 全部文件数、`.mjs` 数与 `combinedManifestSha256` 严格按实际生成文件计算，写入 `apps/game-client/build/fe003-runtime-provenance.json`。
