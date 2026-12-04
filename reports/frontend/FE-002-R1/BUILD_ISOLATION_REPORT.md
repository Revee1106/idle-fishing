# FE-002-R1 构建产物隔离报告（BUILD_ISOLATION_REPORT）

## 1. 红证据（整改前失败复现）

在整改起点 `1d7e7e89145a3798fce03beed9ffad5b39eb9b6c` 生成的原始构建产物上运行 `tests/frontend/fe-002-r1/audit-build-isolation.mjs`，输出位于 `evidence/red/red-build-isolation-audit.json`（exit 1）：
- `web-mobile`（36 文件，2,783,014 bytes）与 `wechatgame`（41 文件，2,711,879 bytes）的 `assets/main/index.js` 中 `System.register("chunks:///_virtual/main", ...)` 均显式包含：`DevConfigFixture.ts`、`DevRuntimePorts.ts`、`Fe002DevBootEntry.ts`、`MockApplicationApi.ts`、`BootEntry.ts`、`FaultInjectingFilePort.ts`、`ExperimentalAdProvider.ts`、`PlatformVerificationSuite.ts`、`BrowserFilePort.ts`、`OverviewPage.ts`、`PlatformPage.ts`、`PageRouter.ts`、`ResponsiveCanvas.ts`、`FormalShellView.ts`、`SharedCoreBridge.ts`。
- 产物字节同时包含 `DevMemorySaveRepository`、`DevFakeAdCoordinator`、`DevControllableClock`、`DevIdentityProvider`、`__FE002_DEV_HARNESS__`、`__SPIKE_HARNESS__`、`DEV_INJECTED_UNCERTAIN`、`pack.fe002.dev.isolated`、`region.secret`、`species.hidden`、`achievement.hidden`、`rod.special`。

## 2. 整改方案（可审查构建时暂存隔离 + 生产文件剥离）

1. **生产时钟剥离**：新增纯生产 `apps/game-client/assets/scripts/platform/RuntimeClockProvider.ts`，仅保留 `RuntimeClockProvider`、`detectWxPerfMicrosecondUnit` 与 `MonotonicTimelineGuard`，彻底与包含 `VirtualClockProvider` 的 `WeChatClockProvider.ts` 物理分离；`FormalGameBootEntry.ts` 改用 `RuntimeClockProvider.ts`。
2. **测试展示标签剥离**：将 `GameTheme.ts` 内 `DEV_KEY_LABELS`（含测试隐藏地区/鱼种/成就/特殊竿键）移除，改为运行时 `registerDisplayLabels(...)` 注册；开发标签迁入 `testing/DevConfigFixture.ts` 并在 `Fe002DevBootEntry.ts` 启动时注册。
3. **分目标构建时独立暂存工程**：`apps/game-client/scripts/build-cocos.mjs` 每次构建前清空 `.build-staging/<target>/`，严格按照 `TARGET_ASSET_ALLOWLISTS` 复制该目标唯一允许的场景、脚本与资源（及 `.meta`），在调用 Cocos Creator 3.8.8 前执行 `FORBIDDEN_STAGED_FORMAL_PATTERNS` 断言，确保正式工程物理不存在任何测试/开发/故障注入脚本；构建完立即将输出移入 `apps/game-client/build/<outName>` 并清理 `.build-staging/<target>/`。

## 3. 重新独立构建顺序与产物指纹（先开发后正式）

本轮严格按 **`web-mobile-fe002-dev` → `web-mobile` → `wechatgame`** 顺序连续构建，验证后序正式构建零开发模块残留：

| 目标 | 唯一业务场景 | 文件数 | 总字节 | 整包清单 SHA-256 指纹 | `assets/main/index.js` 状态 | 审计判定 |
| --- | --- | ---: | ---: | --- | --- | :---: |
| `web-mobile` | `MainGame.scene` | 25 | 2,518,397 | `a588d68a629531d85192d1a74a5114b9e0fa616842e9b15f3a97cde9cb0308b4` | 0 禁用模块、0 禁用标记、0 `spike` 资产，保留真实 BE-008 + `FormalGameBootEntry` | **PASS** |
| `web-mobile-fe002-dev` | `Fe002Dev.scene` | 25 | 2,549,059 | `2d244c9d18c1fb77c7a7f0f67d475a4a1105234d40eea69bf8303429c634017e` | 包含 `Fe002DevBootEntry`、`__FE002_DEV_HARNESS__`、真实 BE-008 | **PASS** |
| `wechatgame` | `MainGame.scene` | 37 | 2,449,871 | `f6c90b4ba40d547df8e0a385b7ab0ec882c8371cfc72b3ffdd88655024cc9935` | 主包 0 禁用模块/标记；保留静态 S0 分包 `spike-pack`（0 JS 业务/开发脚本，通过 10 项微信内置审计） | **PASS** |

- BE-008 同步产物：`146` 文件 / `73` `.mjs` 模块，合并清单 SHA-256 `18e45170a07527915ed6707895a9c152a44c9e6f8b495bdcfee86e2853e60a0f`（与冻结基线完全一致），`script.loose=false` 保持不变。

## 4. 负向审计验证（防绕过证明）

使用同一审计脚本 `tests/frontend/fe-002-r1/audit-build-isolation.mjs` 对 Codex 归档的旧候选产物（`E:\idle-fishing-review-output\FE-002-R1\candidate\apps\game-client\build`）执行验证：
- 退出码：`1`（`OVERALL: FAIL`），准确检出旧候选 `web-mobile` 与 `wechatgame` 中全部 18 个禁用模块注册及 26 个开发/模拟/故障注入/隐藏测试标记（证据：`evidence/green/negative-old-candidate-audit.json`、`evidence/logs/09-build-isolation-negative.log`）。
