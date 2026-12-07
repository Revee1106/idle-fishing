# CODE_REVIEW（阶段 B 源码复核总览）

- 候选：`20f2e3746c14973dadb683ce8ee088670b2f3055`（相对 FE-002 归档 `3a3d2a5` 的增量）
- 范围：FE-003 新增/修改的前端源码与脚本（未审后端冻结代码逻辑，仅审其"被正确消费"）
- 结论：**代码质量与设计一致性均可接受**；未发现阻断缺陷；8 项非阻断观察（§4）

## 1. 变更面

新增（已核对 `git diff --name-status 3a3d2a5..HEAD`）：

| 文件 | 作用 |
|---|---|
| `apps/game-client/assets/scenes/Fe003Dev.scene`(+meta) | FE-003 dev 场景 |
| `apps/game-client/assets/scripts/platform/WebIndexedDbFilePort.ts`（844 行） | 正式 Web FilePort + 可用性探针 |
| `apps/game-client/assets/scripts/platform/WeChatFsFilePort.ts`（206 行） | 正式微信 FilePort（严格 ENOENT） |
| `apps/game-client/assets/scripts/platform/RuntimeIdentityProvider.ts` | 正式身份提供者（crypto-only） |
| `apps/game-client/assets/scripts/testing/Fe003DevBootEntry.ts`（321 行） | dev 装配（真实 BE-009 + 真实 IDB/锁 + 故障注入包装） |
| `apps/game-client/build-configs/buildConfig_web-mobile_fe003_dev.json` | dev 构建配置 |
| `apps/game-client/scripts/be009-frozen-fingerprint.mjs`（387 行） | 独立冻结指纹与共享校验原语 |
| `apps/game-client/scripts/sync-be009-runtime.mjs`（615 行） | 运行时同步 / provenance / 缓存门禁 |
| `tests/frontend/fe-003/`、`fe-003-r1/`、`fe-003-r2/` | 新测试与探针 |

修改（要点）：`FormalAppController.ts`（+约 700 行：销毁/所有权/重试上下文/投影）、`ProductionRuntimeAssembly.ts`、`FormalAppEntry.ts`、`FormalGameBootEntry.ts`、`BusinessRuntimeBridge.ts`、`ErrorMessages.ts`、`PlatformTypes.ts`、`SaveAndReportsPanel.ts`、`build-cocos.mjs`、`prepare-cc-declarations.mjs`、`audit-build-isolation.mjs`（+100 行 provenance 段）。

**未修改**：`packages/**`（契约/核心/配置/应用）、`config/**`、`docs/**`、`tests/backend/**`、`apps/simulator/**`、根 `package.json`/`package-lock.json`/`tsconfig*.json` —— 受保护路径 diff 为空。

## 2. 代码质量评估

### 2.1 优点

- **fail-closed 一致**：所有平台能力缺失路径都返回显式阻断原因并停在 `PRODUCTION_UNBOUND`，没有"降级到内存/localStorage"的分支。
- **显式状态机**：`FormalAppController` 用 owner token + `destroyed` + 重试 session 三层状态，避免了"取消后仍投影"的竞态；每个 `await` 之后都有 owner/destroyed 复核。
- **噪声隔离**：`try/catch` 只包住可能抛错的边界（unsub、close、listener），且注释说明为何忽略。
- **可测性**：探针/装配/端口均通过参数注入（clock、identity、files、lock），无隐藏单例。
- **构建安全**：`build-cocos.mjs` 先删输出、强制干净 sync、staging 物理隔离、构建后双审计、`finally` 清理。
- **自证约束**：`be009-frozen-fingerprint.mjs` 把可信常量与校验原语集中，`sync` 与 `audit` 共用同一套校验，避免两处实现漂移。

### 2.2 复杂度/可读性

- `FormalAppController.ts` 2571 行、`SingleWriterSaveCoordinator.ts` 105KB（后者已被正式包禁止，仅历史目标使用）：主控制器体积偏大，`initialize`/`dispatchCommand`/`recoverStandard` 都有 3–4 个阶段的分段逻辑。当前有清晰的分段注释与投影辅助函数（`publishProjectionFromSnapshot`/`settleOperationAndPublish`），可维护性尚可，但后续继续叠加命令类型会推高复杂度（**观察 O-1**）。
- `WebIndexedDbFilePort.probeAvailability()` 有 8 个分支返回值、字段较多（11 个），但每个分支都显式给出全部字段，避免"部分字段 undefined"的歧义（这点优于常见写法）。
- `sync-be009-runtime.mjs` 615 行线性流程 + 明确的 `syncError(exitCode)`，异常路径统一走 `cleanOutputsOnFailure()`，可读性良好。

### 2.3 错误处理

- 平台层错误统一为 `PlatformFileIoError(code, targetPath, message)`，`code` 区分 `INVALID_*` / `*_IO_ERROR` / `QUOTA_EXCEEDED` / `READ_TYPE_ERROR` / `STORAGE_UNAVAILABLE`，使上层能区分"不可用"与"缺失"。
- 控制器错误码使用契约既有 `ErrorCode`（`NOT_RUNNING`/`BUSY`/`STALE_COMMAND`/`SAVE_UNCERTAIN`/`NO_CHANGE`…），未新造契约外错误码。
- 一个细节：`dispatchCommand` 捕获后端异常后包装为 `BUSY` + `DISPATCH_EXCEPTION:` 前缀，并由 `isUncertainCommandOutcome()` 识别为"不确定"（保留重试记录）。语义上前端把"未知结果"当 `BUSY` 略微反直觉，但有 `detail` 前缀可判别，且行为正确（**观察 O-2**）。

### 2.4 并发/竞态

- `probeAvailability()` 的 `settled` 守卫覆盖 `onblocked → onsuccess`、`onerror → onsuccess`、abort → onsuccess 等迟到路径；`deleteOwnedProbeDatabase()` 的 `finish()` 幂等；`openOwnedNewProbeDb()` 用 `oldVersion === 0` 判定归属，配合 `idb.databases()` 双重防误删。
- 独立探针 OBS-02 用**两个真实标签页**验证了同名并发下的"唯一所有者 + 拒绝方零触碰"，未发现双删/双写。
- `FormalAppController` 的重试上下文用 `WeakMap`（句柄/信封对象为键），跨实例天然不可识别。

### 2.5 安全/边界

- 无 `eval`/动态代码执行；无 `process.env` 进入正式 bundle（审计 `formal_zero_node_builtins` 0 命中）。
- 路径/域校验拒绝式，无 `..` 逃逸可能；WeChat 路径用 `${USER_DATA_PATH}/${namespaceDir}/` 拼接且两段均受限字符集。
- 无凭证/密钥；微信 appid 为 `touristappid`（测试号）。

## 3. 与设计文档的对应

| 设计条目 | 代码位置 | 复核 |
|---|---|---|
| DEC-02 provenance 分离 | `sync-be009-runtime.mjs` / `sync-be008-runtime.mjs` | `RUNTIME_PROVENANCE_REVIEW.md` |
| DEC-03 平台边界 | `FormalGameBootEntry` WeChat 分支 | `BUILD_ISOLATION_REVIEW.md` §4 |
| DEC-04 三命名空间 | `WebIndexedDbFilePort`/`WeChatFsFilePort` 常量 | `CONTRACT_AND_DESIGN_VERIFICATION.md` DEC-04 |
| DEC-05 ISS-005 零副作用 | `ProductionRuntimeAssembly` + `FormalAppEntry` | 同上 DEC-05 |
| DEC-06 dev 真实持久化 | `Fe003DevBootEntry` | `BUILD_ISOLATION_REVIEW.md` §5 |
| §2.2 RecoveryOwner | `FormalAppController` + `FormalGameBootEntry` | `CONTROLLER_LIFECYCLE_REVIEW.md` §1.3 |
| §2.4 身份 | `RuntimeIdentityProvider` | 同上 §2.4 |

## 4. 观察项（非阻断，全部已在对应专项报告展开）

| ID | 观察 | 位置 | 影响 |
|---|---|---|---|
| O-1 | `FormalAppController.ts` 体积大、命令类型继续扩张会推高复杂度 | `app/FormalAppController.ts` | 可维护性 |
| O-2 | 未知结果被包装成 `BUSY` + `DISPATCH_EXCEPTION:` 前缀 | `dispatchCommand` catch | 语义可读性 |
| O-3 | `read()` 在库不存在时会创建空库（容器级） | `WebIndexedDbFilePort.read` | 首次读副作用口径 |
| O-4 | `deleteOwnedProbeDatabase` 超时文案含两个时间量 | 同上 | 可读性 |
| O-5 | 探针默认 `cleanupTimeoutMs=250` 在慢设备可能偏紧 | 同上 | 慢设备下保守报告 BLOCKED |
| O-6 | dev 入口 `recoveryOwner` 未绑定 controller | `testing/Fe003DevBootEntry.ts` | dev 无法复现"控制器销毁即取消后端" |
| O-7 | 构建产物内嵌运行时字节未哈希绑定 | `audit-build-isolation.mjs` | 需打包阶段补强 |
| O-8 | 历史测试依赖宿主绝对路径/前置产物 | `fe-002-r2` `NEW-06-02`、`fe-001` runner 等 | 可移植性/执行顺序 |

上述 8 项均不影响本轮任何强制门禁，也未发现"猜测需求 / 硬编码绕过 / 降低验收标准"的痕迹（DEC-07 允许的两处迁移之外，未发现阈值放宽）。

## 5. 未覆盖/不可覆盖

- 未审后端业务算法正确性（属 BE-009 冻结基线，由 BE-009-FINAL 审查覆盖；本轮仅验证"前端正确消费、契约零变更"）。
- 未审微信真机行为（L5/L6 NOT_RUN）。
- 未审历史 `SingleWriterSaveCoordinator.ts` 内部逻辑（正式包禁用；FE-002 dev/历史目标仍用，属已冻结的 FE-002 范围）。

## 6. 结论

代码结构、错误处理、并发守卫与设计条目对应关系均清晰；无重复实现公共类型/算法、无越权修改其他角色文件、无降低验收标准的证据。**代码质量可接受（PASS）**，8 项观察项为非阻断跟进建议。
