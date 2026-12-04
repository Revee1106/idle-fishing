# FE-002 问题报告（ISSUE_REPORT）

## 1. 本轮新发现并已前置缓解的关键跨运行时问题

### FE002-ISS-01：Cocos Creator 3.8.8 默认 Babel `loose: true` 与 BE-008 `dist/cocos` 可迭代展开不兼容
- **严重级别**：High（若未配置将导致 Web/微信运行态静默崩溃）
- **状态**：**MITIGATED（前端侧已通过 Cocos 官方工程设置修复；同步建议后端在后续构建加固）**
- **复现现象**：
  - 在首次执行真实 Cocos Web Chrome 端到端测试时，发现 Cocos Creator 3.8.8 默认 `script.loose` 为 `true`。
  - 在 loose 模式下，Babel 将 BE-008 `dist/cocos/*.mjs` 中对 `Set` 与 `MapIterator` 的展开语法编译为 `[].concat(...)`：
    1. `packages/game-application/dist/cocos/application.mjs:206`：`[...this.listeners]` 被编译为 `[].concat(this.listeners)`，得到 `[Set]` 而非监听器数组，遍历调用 `u(event)` 抛出 `TypeError` 并被 `publish()` 内部吞掉，导致所有前端订阅更新归零。
    2. `packages/game-core/dist/cocos/engine/world.mjs:26`：`[...configs.values()]` 被编译为 `[].concat(configs.values())`，得到 `[MapIterator]`，读取 `.version` 为 `undefined`，导致 `START_FISHING` / `tick()` 失败并返回 `CONFIG_INVALID ("invalid or duplicate environment config version")`。
    3. 其他同类位置：`admission.mjs:65`（`[...reasons]`）、`rewards.mjs:275/318`、`settle.mjs:129`、`commands.mjs:1059..1061`。
- **前端侧合规修复（零后端改动）**：
  - 在前端可写文件 `apps/game-client/settings/v2/packages/project.json` 中显式设置 `"script": { "loose": false }`，清缓存重新构建全部 3 个 Cocos 目标（`web-mobile`、`web-mobile-fe002-dev`、`wechatgame`）。
  - 核验编译产物 `assets/main/index.js`：`this.listeners` 已正确编译为 `_toConsumableArray(this.listeners)`，全部 14/14 Chrome 真 Cocos Web E2E 断言通过，0 控制台错误。
- **给后端的建议（详见 `BACKEND_HANDOFF.md`）**：建议后端在后续 BE-009/BE-010/BE-008 维护中考虑将 `dist/cocos` 源码中的 `[...set]` / `[...map.values()]` 替换为 `Array.from(...)`，或将该工程设置写入前后端联合构建检查清单，避免新建 Cocos 工程因默认 `loose: true` 踩坑。

---

## 2. 阻塞项与未就绪外部依赖（明确标记 BLOCKED / OPEN / NOT_RUN）

| 编号 | 状态 | 类别 | 影响范围 | 说明与后续承接方 |
| :--- | :---: | :--- | :--- | :--- |
| **FE002-BLK-01** | **BLOCKED** | 真实持久化与离线结算 | 正式入口运行、跨重开真机存档、真实离线补算 | 依赖 **BE-009** 交付真实三槽 `SaveRepository`（IndexedDB/WeChatFS）与正式离线结算编排；当前正式入口按要求保持 `PRODUCTION_UNBOUND`，开发验证仅使用严格隔离的内存 `DevMemorySaveRepository` 与受控只读 `OfflineReport` 夹具。 |
| **FE002-BLK-02** / **ISS-001** | **BLOCKED** | 真实广告发奖与微信广告位 | 5 类广告实际发奖与真机激励视频展示 | 依赖 **BE-010** 交付真实 `AdCoordinator` 事务与已审批微信广告位配置；当前无协调器时保持真实 `AD_UNAVAILABLE`，隔离 `DevFakeAdCoordinator` 仅验证协议交接且绝不伪造 `REWARDED`。 |
| **ISS-005** | **OPEN** | 正式数值与发行内容包 | 正式发行入口（`MainGame.scene`） | `config/rules/` 与 `config/content/` 正式发行内容尚未由设计方交付；正式入口严格阻断并列出 `FORMAL_CONTENT_CONFIG_MISSING`，开发测试配置隔离于 `testing/DevConfigFixture.ts`。 |
| **FE002-ENV-01** | **NOT_RUN** | 微信开发者工具与真机运行验证 | 微信小游戏运行态（iOS/Android/DevTools） | 当前执行环境未安装微信开发者工具 CLI 且无真机连接；已完成 `wechatgame` 构建与 8/8 + 10/10 静态审计，真实微信运行态待具备 DevTools/真机环境后在 IF-012 阶段补跑。 |
| **FE002-H02** | **OPEN（已知后端约束）** | `FROZEN` 态下删档 | 冻结态用户尝试删档 | 依据 BE-008 `FRONTEND_HANDOFF.md`（H02），`FROZEN` 态下调用 `deleteAccount` 需待 BE-009 持久化接入后完成全链路复验，UI 面板已显式展示提示说明。 |

---

## 3. 非阻塞记录

- **Cocos CLI 退出码 36 与 Worker 警告**：Cocos Creator 3.8.8 CLI 构建成功时惯例返回原始退出码 `36` 且偶发 stderr 提示 `"Workers failed to exit gracefully"` 与默认插屏提示；`build-cocos.mjs` 已按 FE-000 基线校验构建产物完整性与时间戳，均实测通过。
- **FE-001 严格 TypeScript 配置适配**：由于 `Fe002DevBootEntry.ts` 为导入 `'cc'` 的 Cocos 组件并位于 `testing/` 目录下，在 `tests/frontend/fe-001/tsconfig.json` 中显式将其加入 `exclude`，保持纯 Node 的 FE-001 回归套件 32/32 零回归通过，而含 `cc.d.ts` 的 `apps/game-client npm run typecheck` 全量覆盖校验 `Fe002DevBootEntry.ts` 与全部 `ui/` 面板（0 错误）。
