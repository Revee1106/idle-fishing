# CONTRACT_AND_DESIGN_VERIFICATION（DEC-01…DEC-09 与 §2 逐条对照）

- 候选：`20f2e3746c14973dadb683ce8ee088670b2f3055`
- 设计依据：`reports/frontend/FE-003/DESIGN_DISPOSITION.md`（已批准）、`reports/frontend/FE-003-R1/TASK.md`、`reports/frontend/FE-003-R2/TASK.md`
- 结论：**全部符合**；无契约变更；附 3 项非阻断观察

## DEC-01 冻结基线以 `--no-ff` 合并

```
$ git rev-list --parents -n 1 1089e008012f0fadd776a48fccad1274a01faeaf
1089e008… 7e9748052a167fb4dd39a72638a7bae38c7a10b5 f152de61fd5a4adeba14991e5dc3489d92eb0105
```

- 合并提交 `1089e008` 有**两个父提交**（FE-003 分支侧 `7e974805` + 归档侧 `f152de61`），属真正的 `--no-ff` 合并（非 fast-forward）。
- `f152de61` 是 BE-009 冻结归档（其代码提交为 `03c64fc6`）。
- **判定：符合**。

## DEC-02 运行时同步与 provenance 分离

| 要求 | 实现 | 复核 |
|---|---|---|
| 新 `sync-be009-runtime.mjs` 写 `build/fe003-runtime-provenance.json` | `defaultProvenancePath = apps/game-client/build/fe003-runtime-provenance.json` | 实跑生成，字段完整（`C09-sync-build.log`、`obs04-artifact-provenance.json`） |
| `sync-be008` 保持原语义 | `sync-be008-runtime.mjs` 仍写 `build/fe002-runtime-provenance.json`，仍是 `146` 文件 / `73` `.mjs` | Control A 实跑得到 146/73 与 `18e45170…`/`5eca8b90…` |
| BE-008 命名报告绝不指向 BE-009 输出 | 两个 provenance 文件名、baseline 字段、指纹常量完全独立；`sync-be008` 无 BE-009 代码 | 源码 + Control A 产物核对 |
| 故障注入测试被适配而非删除 | `Fe003DevBootEntry` 保留 `createPassThroughFaultFilePort` + `armFault`（`THROW`/`WRITE_THEN_THROW_UNCERTAIN`/`PAUSE_BEFORE`/`PAUSE_AFTER`）；FE-002 系历史套件（含 fault 用例）仍全量运行 | `N02..N07` 全过；`H05` 漂移探针 PASS |

**判定：符合**。

## DEC-03 平台能力诚实边界

| 要求 | 实现 | 复核 |
|---|---|---|
| Web 用真实 IDB + `navigator.locks` | `WebIndexedDbFilePort` + `createWebSaveDomainLock(navigator.locks)` | 真实 Chrome 25 项 + R1 7 项 + OBS-01/02/03 |
| WeChat 保持 `BLOCKED` / `LOCK_UNAVAILABLE` / `PRODUCTION_UNBOUND` | `FormalGameBootEntry`：WeChat 固定 `lock = null`，追加 `WECHAT_RELIABLE_LOCK_UNSUPPORTED`、`WECHAT_CLOCK_UNIT_UNVERIFIED`；`WeChatFsFilePort` 仅做真实 FS 能力探测 | 源码 + `R1_03` 的 Node 模拟 |
| 禁止内存锁与自动过期租约 | 全仓无内存锁实现；`SingleWriterSaveCoordinator` 被列入正式包禁止清单；无 lease/TTL 逻辑 | 审计 `formal_zero_dev_modules_registered` 0 命中；grep 无 lease 实现 |

**判定：符合**（WeChat L5/L6 与真机锁仍属既定开放项）。

## DEC-04 三命名空间严格隔离

| 命名空间 | 数据库/目录 | 存储域 | 锁名 | 证据 |
|---|---|---|---|---|
| S0 遗留 | IndexedDB `idle_fishing_fs_v1`（`BrowserFilePort`，仅 S0/FE-001 目标） | `legacy.s0` 等 S0 自用域 | 无（S0 不使用 Formal lock） | S0 Web 40/40 PASS；正式包禁止 `BrowserFilePort` |
| FE-003 dev | IndexedDB `idle_fishing_fe003_dev_v1` | `dev.fe003.web.persistent` | `idle-fishing:save:dev.fe003.web.persistent` | `web-mobile-fe003-dev` 审计（真实持久化符号 + 零 RAM mock） |
| 生产（Web） | IndexedDB `idle_fishing_prod_v1` | `prod.web.main` | `idle-fishing:save:prod.web.main` | `R1_02_formal_maingame_zero_prod_db`、`P13_*` |
| 生产（WeChat） | 目录 `USER_DATA_PATH/idle_fishing_prod_v1/` | `prod.wechat.main` | 无（BLOCKED） | `FormalGameBootEntry` 源码 + 微信静态审计 |

- 域、DB/目录、路径、锁名**一一对应**：键 = `<domain>/<flatFile>`，锁 = `idle-fishing:save:<domain>`，DB/目录名与域分别常量硬编码且互不重叠。
- **无迁移/收养/删除 S0**：全客户端源码中 `idle_fishing_fs_v1` 仅出现在 `BrowserFilePort`（S0/FE-001 目标，正式包禁用）与其注释里；FE-003 代码路径不读取、不写入、不删除该库。`OBS-01/OBS-02` 亦以该库为"业务库"哨兵，实测未被触碰。
- **判定：符合**（附 O-1：FE-002 dev 目标仍使用历史的内存 `DevMemorySaveRepository`，属 FE-002 冻结基线，不在三命名空间之内，且被正式包与 FE-003 dev 包排除）。

## DEC-05 ISS-005 开放期间正式入口保持 `PRODUCTION_UNBOUND`

- `FormalGameBootEntry` 传 `versions: null` → `assembleProductionApplication` 收集阻断原因 → `createProductionAppShell(null, …)` → `bindingMode='PRODUCTION_UNBOUND'`，**不构造** `createPersistentGameApplication`。
- 真实 Chrome 实测：`blockedReasons` 仅 `FORMAL_CONTENT_CONFIG_MISSING (ISS-005…)`；`hasProdDb=false`（零建库、零写入、零世代/标记）。
- "仅在全部端口就绪时才断言只有 ISS-005"：本环境 Web 端口（IDB、Web Locks、单调时钟、crypto 身份）全部就绪，故断言成立；WeChat 场景仍显示 lock/clock 两条额外阻断。
- **判定：符合**。

## DEC-06 新增 `Fe003Dev.scene` / `Fe003DevBootEntry.ts` / `web-mobile-fe003-dev`

| 要求 | 实现 | 复核 |
|---|---|---|
| 新场景 + 入口 + 目标 | `assets/scenes/Fe003Dev.scene`(+meta)、`testing/Fe003DevBootEntry.ts`、`buildConfigs/buildConfig_web-mobile_fe003_dev.json`、`build-cocos.mjs` 目标映射 | 构建成功，`launchScene=db://assets/scenes/Fe003Dev.scene` |
| 真实 `createPersistentGameApplication` + IDB + Web Locks | 源码确认（`WebIndexedDbFilePort` + `createWebSaveDomainLock` + 真实 BE-009 装配） | 审计 `fe003_dev_bundle_has_real_be009_persistence` PASS |
| 禁止内存存档与 mock ApplicationApi | 无 `DevMemorySaveRepository`/`MockApplicationApi`/`DevFakeAdCoordinator` | 审计 `fe003_dev_bundle_zero_ram_save_or_fake_ad` PASS；正式包 marker 0 命中 |
| 正式入口不得静态/动态引用 dev 夹具 | `FormalGameBootEntry` 只 import `app/*`、`platform/*`、`ui/*`；审计对正式包 dev marker 0 命中 | 审计 PASS |

**判定：符合**。

## DEC-07 仅允许两处历史断言迁移

| 允许项 | 现状 | 复核 |
|---|---|---|
| `fe002-real-engine-e2e.test.ts` B11：BE-009 后 `onShow()` 期望 RUNNING/READY + 真实报告；保留独立 `OFFLINE_SETTLING` 阻塞用例 | 在 `fe-002` 套件中，19/19 通过 | `N02-fe002.log` |
| `verify-fe002-web.mjs`：正式入口因缺 ISS-005 为 `PRODUCTION_UNBOUND`；保留缺 fs/lock/identity/单调时钟的拒绝用例 | 14/14 通过（含 `web_prod_blocked`） | `H03-fe002-14.log` |

- 其余历史断言未被放宽：`git diff 3a3d2a5..HEAD -- tests/frontend` 的改动集中在新增目录、runner 适配与新场景场景配置；`fe-001/tsconfig.json` 仅新增 `Fe003DevBootEntry.ts` 的 exclude；`audit-build-isolation.mjs` 的改动是**加强**（新增 R2 provenance 段与 fe003-dev 检查）。
- 阈值未被下调：历史套件的 tests 数与 FE-002-FINAL 完全一致（36/32/19/11/6/5/5/3），本轮回跑全部通过。
- **判定：符合**（O-2：历史测试存在"依赖宿主绝对路径/前置产物"的可移植性问题，见 `DEFECT_CLOSURE_VERIFICATION.md` R2-04 观察）。

## DEC-08 仅 L1–L4，L5/L6 `NOT_RUN`

- 无真机/开发者工具执行记录；`DEFERRED_ITEMS.md` 明确 `NOT_RUN`；正式入口 WeChat 侧 fail-closed。
- **判定：符合**。

## DEC-09 零公共契约变更

- `packages/contracts/**` 相对 `03c64fc6` 与 `f152de61` 均**零差异**（受保护路径 diff 为空，见 `evidence/A-git-identity.log`、`F-final-cleanliness.log`）。
- `schemaVersion`/`engineVersion`/正式配置未变；包 `dist` 由冻结源码重建后与冻结指纹逐字节一致（`combined=3353d7f4…`）。
- 前端只通过 `@idle-fishing/contracts` 类型与 `runtime-dist` 消费 BE-009，无复制业务类型或算法。
- **判定：符合**。

## §2.1 单调时钟门禁

- `RuntimeClockProvider`：`wx.getPerformance()` → `performance.now()` → 否则 `Date.now()` 且 `monotonicSupported=false`；
- `ProductionRuntimeAssembly.isReliableMonotonicClock()`：`monotonicSupported === false` → 阻断；缺方法 → 阻断；样本非安全整数/负值 → 阻断；
- `MonotonicTimelineGuard` 在 `monotonicSupported === false` 时冻结前台推进（`CLOCK_ERROR`），不使用 Date.now 兜底。
- 真实 Chrome 用例 `P13_*`、`T08-MONO-PROBE`（S0）通过。
- **判定：符合**。

## §2.2 RecoveryOwner 语义

| 入口 | 是否传给后端 owner | 复核 |
|---|---|---|
| `recoverSave` | 是（`FormalGameBootEntry` / `Fe003DevBootEntry` / 测试装配均注入） | OBS-05 S1/S2/S3、`N09` Case 4B |
| `initialize` | 否（按设计） | `N09` Case 1/2 |
| `beginEpoch`/`commit`/`delete`/`startNewGame` | 否；前端在调用前后检查 `this.destroyed` 并丢弃迟到结果 | OBS-05 S4/S6 |

- 后端侧 `save-repository.ts` 在"锁内首行 / scan 后 / `mutate()` 前 / 结果返回前 / 锁不可用回调"五处检查 owner，返回 `CANCELLED_DESTROYED`（`mutationStarted=false`）或 `COMPLETED_AFTER_DESTROY`（`mutationStarted=true`）。
- **判定：符合**。

## §2.3 物理修订语义

- 观察到的物理 `revision` 在恢复/重开后单调推进（如 1→7/8→9），业务 `stateRevision`/`nextSeq` 独立；本审核不作绝对值断言（DESIGN §2.3 明确允许推进）。
- **判定：符合**（未发现"以物理修订代替业务修订"的错误用法：前端把 `persistence.revision` 与 `meta.revision` 分开投影）。

## §2.4 身份提供者

- `RuntimeIdentityProvider.newId()`：优先 `crypto.randomUUID()`，否则 `getRandomValues` 生成 v4 UUID；`seed32()` 用 `getRandomValues(Uint32Array(1))[0]>>>0`；**无时间戳兜底**；缺能力抛 `IDENTITY_PROVIDER_UNAVAILABLE`；`isSupported()` 以 `getRandomValues` 存在为准。
- `ProductionRuntimeAssembly.isReliableIdentityProvider()` 额外校验 `supported`、方法存在与构造器 `isSupported()`。
- **判定：符合**。

## §2.5 sync-be009 七项检查

| 检查 | 实现位置 | 复核 |
|---|---|---|
| 1. `03c64fc6` 是 HEAD 祖先 | `verifyBe009GitProvenance` | YES |
| 2. 与 `03c64fc6` 受保护路径零差异 | 同上（9 条路径） | 空 |
| 3. 受保护路径无未提交改动 | `git status -uall` | 空 |
| 4. 拷前清空 `runtime-dist` | `fs.rmSync(destRoot)` | 源码 + `C09` 日志 |
| 5. `packages/*/dist/cocos` 与 `runtime-dist` 逐文件 SHA | `verifyRuntimeDistDirectoryParity` | `C09`/`C10` PASS |
| 6. `index.d.ts` 与 `*.d.mts` 同源 | 同一次干净构建 + 独立指纹 | `N10` 场景 3 |
| 7. 文件数/combined 由真实文件计算 | `auditFilteredCocosRuntimeAndDeclarations` | 160/80/80 一致 |

**判定：符合**。

## 观察项（非阻断，汇总）

- **O-1**：FE-002 dev 目标仍为历史内存存档（`DevMemorySaveRepository`），不在三命名空间内，被正式包与 FE-003 dev 包排除；不构成 DEC-06 违反。
- **O-2**：历史测试对宿主绝对路径/前置构建产物有依赖（`NEW-06-02` 的归档路径、fe-002-r2/r3/r4 的 `build/web-mobile` 前置、fe-001 需先 sync BE-009 runtime）；影响可移植性与执行顺序，不影响候选正确性。
- **O-3**：构建产物内嵌运行时字节未与冻结指纹绑定（OBS-04 B2/B3），需在发布打包阶段补强。

## 结论

DEC-01…DEC-09 与 §2.1–§2.5 均可在源码与运行证据上逐条落实；零公共契约变更；平台边界（ISS-005 / WeChat L5-L6 / 真广告 / IF-012）如实保持开放且未绕过。**判定：CONTRACT_AND_DESIGN 符合**。
