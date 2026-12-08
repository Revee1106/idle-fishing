# FE-001 实施报告（IMPLEMENTATION_REPORT）

- **任务编号**：`FE-001`（最小正式应用框架与正式公共契约接入）
- **工作区**：`E:\idle-fishing-fe001`
- **开发分支**：`dev/fe-001`
- **交接基线（已核验进入历史）**：`250f377f9df3ce8d1a4312f097268a51f61965ec`（`handoff/be-001-contracts`，BE-001 工作包 A 公共契约固定交接提交）
- **工具链**：Node.js `v24.20.0` / npm `11.4.2` / TypeScript `5.9.3` / Cocos Creator `3.8.8` / Chrome `158.0.8127.37`
- **日期**：2026-11-29
- **Git 提交状态**：**未 commit、未 push、未 merge**（按指示停止，由公司 LLM 负责候选冻结及远程核验；未启动 `FE-002`）

## 1. 交付范围与文件清单（严格遵守 FE 所有权边界）

本轮工作区从交接提交 `250f377f` 起步（此前分支尚未包含工作包 A 实现），已完整交付工作包 A（页面容器、路由导航与视口安全区）与工作包 B（正式 `@idle-fishing/contracts` 接入与隔离 Mock 壳）：

| 文件路径 | 类别 | 职责说明 |
|---|---|---|
| `apps/game-client/assets/scripts/app/ViewportSafeArea.ts` | 新增（工作包 A） | 平台无关的竖屏/窄屏/横屏及安全区布局计算器（`computeViewportSafeAreaLayout`、`normalizeSafeAreaInsets`） |
| `apps/game-client/assets/scripts/app/ShellNavigation.ts` | 新增（工作包 A） | 最小页面注册、导航入栈、返回、替换、幂等重复进入、成对退订清理与销毁保护（`ShellRouter`） |
| `apps/game-client/assets/scripts/app/FormalAppController.ts` | 新增（工作包 B） | 正式 `@idle-fishing/contracts` 控制器（严格仅 `import type`），接入 `ApplicationApi` / `ReadApi` / `ApplicationUpdate` 订阅、命令回执消费、`BAIT_REWARD_OVERFLOW` 通知、`OfflineReport.acc.baitOverflow` 汇总、受控损坏标记确认凭证消费与 `CONCURRENT_RECOVERY_STATE_CHANGED` 重预览、`DELETED` 态 `startNewGame` 门禁、初始存档确认前命令门禁及销毁/迟到回调保护 |
| `apps/game-client/assets/scripts/app/FormalAppEntry.ts` | 新增（生产入口） | 正式入口 `createProductionAppShell(realApp)`；**零 Mock 模块引用**，真实后端 `ApplicationApi` 尚未接入时保持显式 `PRODUCTION_UNBOUND` 失败关闭，绝不静默回退 Mock |
| `apps/game-client/assets/scripts/ui/FormalShellView.ts` | 新增（Code First UI） | 最小正式壳 Cocos Creator 3.8.8 Code First 表现层，驱动双视口安全区渲染、状态横幅、路由切换、受控恢复确认、新建入口与溢出提示展示 |
| `apps/game-client/assets/scripts/testing/MockApplicationApi.ts` | 新增（隔离 Mock） | 严格隔离在 `testing/` 的可控合约 Mock（`createExplicitDevMockShell` 强制要求 `{ explicitDevMock: true }`），仅模拟合约响应、状态变化、通知与错误轨迹，不实现后端业务引擎 |
| `apps/game-client/assets/scripts/{app,testing,ui}/*.meta` | 新增（Cocos 资产元数据） | Cocos Creator 3.8.8 为新增脚本生成的配套 `.meta` 文件 |
| `tests/frontend/fe-001/tsconfig.json` | 新增（严格类型配置） | `strict: true` 独立编译配置，对 FE-001 全部新逻辑代码执行严格类型检查 |
| `tests/frontend/fe-001/fe001-shell.test.ts` | 新增（自动化测试） | 16 项严格测试，覆盖工作包 A、契约与 Mock 隔离、`CMD-T20`、`APP-T01～T04`、`SAVE-T13～T14`、`CMD-T22～T24`、`SAVE-T15` |
| `tests/frontend/fe-001/run-fe001-tests.mjs` | 新增（测试执行器） | 严格编译并运行 FE-001 Node 测试（失败非 0 退出） |
| `tests/frontend/fe-001/verify-fe001-web.mjs` | 新增（Web E2E） | 针对真实 Cocos 3.8.8 `build/web-mobile` 产物的 Chrome CDP 实测与竖屏/横屏双视口截图验证脚本 |
| `reports/frontend/FE-001/**` | 新增（正式交付报告与证据） | 实施报告、测试报告、问题报告、验收清单、日志、Web 截图及 `EVIDENCE_MANIFEST.sha256` |

### 明确未修改范围
- 未修改 `packages/contracts/`、`docs/`、`packages/game-core/`、`packages/game-config/`、`packages/game-application/`、根目录 `package.json`、`package-lock.json`、`tsconfig*.json` 或任何历史证据文件。
- 未修改 S0 既有 `BootEntry.ts` 与 `__SPIKE_HARNESS__` 只读契约；Cocos 构建产生的 `apps/game-client/settings/v2/packages/engine.json` 副作用已立即还原。
- 所有新增文本文件统一采用 `LF` 行尾，未做全仓库行尾转换。

## 2. 公共契约消费与隔离核验

- 消费包名：`@idle-fishing/contracts`（`npm run build:contracts` 已执行，`npm run verify:contracts` 3/3 通过）。
- 导入方式：全部 FE-001 代码严格仅使用 `import type { ... } from '@idle-fishing/contracts'`，编译期零运行时开销，零本地复制契约类型，零对公共契约的修改（`FE001-CONTRACT-01` 静态校验通过）。
- 生产与 Mock 隔离：`FormalAppEntry.ts`、`FormalAppController.ts`、`FormalShellView.ts`、`BootEntry.ts` 均无任何对 `testing/MockApplicationApi.ts` 的导入；`createProductionAppShell(null)` 在 Node 测试与真实 Cocos Web 编译包中均保持 `PRODUCTION_UNBOUND` 失败关闭状态。

## 3. 实现过程中发现并修复的真实平台兼容问题

1. **Cocos `tsconfig.typecheck.json`（`strict: false`）判别联合收窄**：`FormalAppController.ts` 中 `Result<T>` 的 `else` 分支在关闭 `strictNullChecks` 时未收窄为错误分支，改为显式 `if (res.ok === true) ... else if ('error' in res)` 后在 `strict: true` 与 `strict: false` 下均零错误通过。
2. **Cocos Creator 3.8.8 Web 构建 Babel loose 模式 `[...Set]` 兼容缺陷（由真实 Chrome Web E2E 捕获）**：在真实编译后的 Web 产物中，对 `Set` 使用展开语法 `[...this.viewListeners]` / `[...this.subscribers]` 会被 Babel loose 辅助函数转成空数组导致订阅回调不触发。已全部改为 `Array.from(...)` 并在真实 Chrome Web 构建产物上重新验证 6/6 全通。
3. **横屏（`844×390`）布局缩放裁剪**：首拍横屏截图检出 `applyViewport` 未同步重绘文本且未按 Cocos `view.getVisibleSize()` 适配纵高。已修正 `FormalShellView.applyViewport` 并在真机等效横屏视口重拍确认完整展示。
