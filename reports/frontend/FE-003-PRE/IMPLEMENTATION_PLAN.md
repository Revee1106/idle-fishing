# FE-003 分阶段实施计划（Implementation Plan）

> [!IMPORTANT]
> 本计划仅在项目负责人评审通过 `FE-003-PRE`、对 [`DESIGN_DECISIONS_REQUIRED.md`](DESIGN_DECISIONS_REQUIRED.md)（`DEC-01`～`DEC-09`）作出正式裁决并下发 **FE-003 开发授权** 后方可执行。**本轮严禁启动任何代码实施。**

---

## 1. 工作包拆分与执行顺序

| 阶段 | 工作包 | 写文件范围（仅限前端所有权） | 核心交付内容 | 阶段门禁 |
| --- | --- | --- | --- | --- |
| **Phase 1** | `FE-003-A` 基线合并与 BE-009 运行时同步 | `apps/game-client/scripts/sync-be009-runtime.mjs`、`prepare-cc-declarations.mjs`、`build-cocos.mjs`（合并后 `packages/`、`docs/`、`package.json` 零修改） | 按 `DEC-01` 合并固定 BE-009 基线；实现 `sync-be009-runtime.mjs` 同步 `dist/cocos/` 并产出全新 `fe003-runtime-provenance.json` 与 `combinedManifestSha256`；核验 `git diff 03c64fc6 HEAD -- packages/ docs/ package.json` 为空 | `npm run verify:be009` 246/246 PASS；BE-009 ESM 静态审计 0 违规；`typecheck` PASS |
| **Phase 2** | `FE-003-B` 正式平台持久化端口 | `apps/game-client/assets/scripts/platform/WebIndexedDbFilePort.ts`、`WeChatFsFilePort.ts`、`RuntimeIdentityProvider.ts` | 实现零 `game-core`、零 `testing/` 依赖的正式 `FilePort`（Web IndexedDB + 微信 FS）与 `RuntimeIdentityProvider`；严格 fail-closed；无构造期磁盘写副作用 | Node 单元与 L4 微信模拟测试全绿；`FORBIDDEN_FORMAL_MODULES` 零混入 |
| **Phase 3** | `FE-003-C` 正式装配与控制器最小适配 | `apps/game-client/assets/scripts/app/{BusinessRuntimeBridge,ProductionRuntimeAssembly,FormalAppController,ErrorMessages}.ts`、`bootstrap/FormalGameBootEntry.ts`、`ui/panels/SaveAndReportsPanel.ts` | 桥接 `createPersistentGameApplication` / `createWebSaveDomainLock`；装配单权威生命周期（不传 `options.lifecycle`）与 `recoveryOwner`；控制器扩宽 `RecoveryFailureReason`、开启 `FROZEN` 态合法删档（`FE002-H02`）、强化 `onShow` 报告刷新；100% 冻结 FE-002-R5 重试内核 | `typecheck` exit 0；FE-002-R1/R5 控制器重试与探针 32/33、9 项重放、L1～L7 全绿 |
| **Phase 4** | `FE-003-D` 开发持久化入口与三环境构建隔离 | `apps/game-client/assets/scenes/Fe003Dev.scene`、`assets/scripts/testing/Fe003DevBootEntry.ts`、`build-configs/buildConfig_web-mobile_fe003_dev.json`、`scripts/build-cocos.mjs`、`tests/frontend/fe-002-r1/audit-build-isolation.mjs` | 建立 `web-mobile-fe003-dev`（直连真实 IndexedDB + Web Locks，不含内存假存档）；更新正式包允许列表与隔离审计（核验 BE-009 正式符号且禁止全部测试/S0 模块） | `web-mobile`、`web-mobile-fe003-dev`、`web-mobile-fe002-dev`、`wechatgame` 真实 Cocos 3.8.8 构建 + 隔离审计 `OVERALL: PASS` |
| **Phase 5** | `FE-003-E` 持久化、故障恢复与多标签页自动化验证 | `tests/frontend/fe-003/*`（新增） | 实现 [`ACCEPTANCE_MATRIX.md`](ACCEPTANCE_MATRIX.md) 全部 17 项场景（L1 Node、L2 Chrome 真实 IndexedDB + 跨刷新 + 真实鼠标、L3 Chrome 同源双标签页真实 `navigator.locks` 互斥与强关恢复、L4 微信模拟） | P-01～P-17 全绿（微信 L5/L6 如实标 `NOT_RUN` / `BLOCKED`） |
| **Phase 6** | `FE-003-F` 全量历史回归与验收归档 | `reports/frontend/FE-003/*`（新增） | 跑通全部历史 117 项 Node 套件（按 `DEC-07` 处理 2 处 BE-008 阶段断言并分列报告）、探针 32/33、9 项重放、L1～L7、GC、Chrome 14 项、5 项真鼠标、S0/FE-001 回归；输出完整报告与证据等待独立审核 | 全门禁 PASS，工作区干净，等待独立审核 |

---

## 2. 强制退出标准（不可放宽）

1. `git diff 03c64fc6 HEAD -- packages/ docs/ config/ package.json package-lock.json` 严格为空；
2. BE-009 运行时指纹独立生成并逐文件 SHA-256 校验通过，不沿用 BE-008 指纹；
3. 正式包 `web-mobile` 与 `wechatgame` 通过隔离审计，零 `testing/` / 零 S0 遗留端口模块，`MainGame.scene` 在 `ISS-005` 缺失下保持 `PRODUCTION_UNBOUND`；
4. Chrome 真实 IndexedDB 与双标签页真实 `navigator.locks` 实测留存日志、JSON 与截图证据；
5. FE-002-R5 重试弱映射身份校验、20/100 轮等价句柄与 1200/3000 有界性零回归；
6. 未验证的微信开发者工具、真机、微信锁与真实广告如实标记 `NOT_RUN` / `BLOCKED`，无任何伪造或降级绕过。
