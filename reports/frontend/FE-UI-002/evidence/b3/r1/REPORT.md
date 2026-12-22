# FE-UI-002-B3-R1 专项整改与复验报告

> 本报告仅记录 `FE-UI-002-B3-R1` 针对 `DEFECT-B3-SUPP-01` 的定点修复、自动化回归、四目标真实构建与微信开发者工具三尺寸实测结果。全部历史报告、`evidence/b3/` 原件及补证 `FAIL` 记录完整保留，未被修改或删除。本文件不包含任何测试 AppID、凭证、个人路径或绝对盘符路径。

---

## 1. 权威基线与提交链

| 项 | 完整 SHA / 值 | 说明 |
|---|---|---|
| 仓库 / 规范分支 | `origin/dev/fe-ui-002` | 普通非强制推送 |
| `origin/main` | `3845f911eab7eb7ee9e1163aa9ce63c12786900e` | 已只读恢复 `PROJECT_CONTEXT.md` |
| 原固定 B3 游戏源码 | `12dd6666c23eb57f7d326798a6d055134a3d1f28` | 原 B3 交付基线（保留历史记录） |
| 上一轮补证测试 / 交付 | `a73e2d86790b7942550a71411faacd5e2a7a7528` / `75ecc23a855a024bdff1a679c1d64cf44b0fe580` | `B3-SUPP-03` 复现 `DEFECT-B3-SUPP-01` (`12/13`, `EXIT_CODE=1`) |
| R1 授权 HEAD | `c0fc1c5060db26e5cb81f60a8327beca7c9ea73a` | `OWNER-B3-SUPPLEMENT-01` / `B3-R1-AUTH-01` / `ROLE-B3-R1-01` |
| R1 接手提交 (`HANDOFF-B3-R1-01`) | `4bfccce414eb1bcbb4ec219c8ff53ee807d54a93` | 父提交 `c0fc1c50` |
| **R1 固定修复源码候选** | **`032a76972058225c391a597c6665d89cbe4591c8`** | 父提交 `4bfccce4`；仅修改白名单内 2 文件 |
| 宿主机 / 工具链 | Windows 10 x64, Node.js `v24.20.0`, TS `5.9.3`, Cocos Creator `3.8.8`, 微信开发者工具 `2.01.2510280`（已获负责人批准） | 与 `B3-ENV-01` 一致 |
| 执行者 | 原公司机 Gemini Neon High (`ROLE-B3-R1-01`) | 综合独审仍 `UNASSIGNED` |

### 源码与测试变更范围

相对原固定 B3 游戏源码 `12dd6666c23eb57f7d326798a6d055134a3d1f28`：
- **`apps/`、`packages/`、`config/` 唯一修改文件**：`apps/game-client/assets/scripts/ui/panels/AquariumPanel.ts`（`+16/-3`，共 19 行变更）。
- 相对 `4bfccce4` 唯一新增测试文件变更：`tests/frontend/fe-ui-002/fe-ui-002-b3-aquarium-collection.test.ts`（`+304/-0`；保留全部 13 项原测试与未削弱的 `B3-SUPP-03`、`B3-SUPP-03-DIAG` 断言，仅追加 `B3-R1-01` 与 `B3-R1-02`）。
- 零修改：其他游戏源码、UI 视觉、美术资源、业务规则、公共控制器、定时器、公共壳层、契约、经济、配置、存档机制、测试入口脚本及构建验证链。

---

## 2. `DEFECT-B3-SUPP-01` 根因与定点修复

- **根因**：`FormalAppController.dispatchCommand()` 在返回的 Promise 完成并进入 `AquariumPanel` 的 `.finally()` 之前，即已同步清除 `commandInFlight` 并通知活动面板刷新。此时 `AquariumPanel.localCommandInFlight` 仍为 `true`，导致 `render()` 将操作按钮渲染为禁用；随后 `.finally()` 仅把 `localCommandInFlight` 置回 `false`，却未触发重绘（对比 `WarehousePanel.ts:728-734` 与 `ShopPanel.ts:395`）。
- **定点修复**（`apps/game-client/assets/scripts/ui/panels/AquariumPanel.ts`，`+16/-3`）：
  1. 新增 `syncAfterCommandSettled()`：先检查 `if (this.disposed) return;` 及 `if (!this.isRouteActive || !this.node.active) return;`，再读取 `this.ctx.controller.getState?.() ?? this.lastState` 并调用 `this.render(latest)`。
  2. 在 `runGuardedCommand` 的 `catch`、`p.finally(...)` 及同步 `else` 三个分支中，清除 `this.localCommandInFlight = false` 后立即调用 `this.syncAfterCommandSettled()`。
  3. `runGuardedCommand` 门控校验与路由重入刷新均优先读取 `this.ctx.controller.getState?.() ?? this.lastState`，避免使用过期快照。
  4. 未新增轮询、定时器或强制启用逻辑，未削弱防重或业务禁用条件。

---

## 3. 修复前后专项对比（保留原 `FAIL`，区分自动刷新开/关）

| 维度 | 修复前（`a73e2d86` / `75ecc23a`） | 修复后（`032a7697`） | 证据文件 |
|---|---|---|---|
| 原始 `B3-SUPP-03`（`SAVE-B3-SUPP-03-LOOP`，`autoTicker=false`，购缸后零手动 `tick`/`render`/切页/等待） | **`FAIL`**（`BtnMoveWarehouseFishToTank` 卡禁用，`EXIT_CODE=1`） | **`PASS`**（原用例及全部断言零修改直接跑通全闭环） | 修复前：[../supplement-01/b3-supplement-01-test-run.txt](../supplement-01/b3-supplement-01-test-run.txt)；修复后：[r1-tests-run.txt](r1-tests-run.txt) |
| `B3-SUPP-03-DIAG`（独立诊断，模拟前台 `tick()` 刷新后验证步骤 4～9） | `PASS`（仅作诊断，不抵消原 `FAIL`） | `PASS`（继续独立保留） | [r1-tests-run.txt](r1-tests-run.txt) |
| `B3-R1-01`（`SAVE-B3-R1-01`，真实 BE-009，`autoTicker=false`，零手动 `tick`/`render`） | 不存在 | **`PASS`**（覆盖 `BUY_TANK`、`UPGRADE_TANK`、双向 `MOVE_FISH` 成功与拒绝后自动恢复及不合资格禁用保持） | [r1-tests-run.txt](r1-tests-run.txt) |
| `B3-R1-02`（UI 桩延迟回执、并发防重、生命周期与前后台恢复） | 不存在 | **`PASS`**（`canDispatch=false` 门控、离页重进读取最新状态、销毁后安全、`hide/show` 在 `autoTick=false` 与 `autoTick=true` 下均不回退） | [r1-tests-run.txt](r1-tests-run.txt) |
| B3 专项套件总计 | `12/13 PASS`, `1 FAIL`, `0 skipped` (`EXIT_CODE=1`) | **`15/15 PASS`, `0 fail`, `0 skipped` (`EXIT_CODE=0`)** | [r1-tests-run.txt](r1-tests-run.txt) |

---

## 4. 类型检查与五组前端测试回归（干净 `032a7697`）

### 4.1 TypeScript 项目检查（[r1-tsc-run.txt](r1-tsc-run.txt)）
- 命令：`node node_modules/typescript/bin/tsc -p apps/game-client/tsconfig.typecheck.json --noEmit --listFiles`
- 结果：**`EXIT_CODE=0`**，耗时 `16.1s`；清单共 `268` 个文件（含 `68` 个非 `.d.ts` 的 `.ts` 源码文件），已确认覆盖 `AquariumPanel.ts`（`HAS_AQUARIUM=True`）。

### 4.2 五组前端测试套件（[r1-tests-run.txt](r1-tests-run.txt)）

| 套件 | 通过 / 总数 | 失败 | 跳过 | 耗时 | 退出码 | 缓存状态 |
|---|---:|---:|---:|---:|---:|---|
| `tests/frontend/fe-ui-001/run-fe-ui-001-tests.mjs` | `33 / 33` | `0` | `0` | `22.8s` | `0` | `VERIFIED_TRUSTED_BUILD_CACHE` |
| `tests/frontend/fe-ui-002/run-fe-ui-002-tests.mjs` | `3 / 3` | `0` | `0` | `18.4s` | `0` | `VERIFIED_TRUSTED_BUILD_CACHE` |
| `tests/frontend/fe-ui-002/run-fe-ui-002-b1-tests.mjs` | `5 / 5` | `0` | `0` | `13.9s` | `0` | `VERIFIED_TRUSTED_BUILD_CACHE` |
| `tests/frontend/fe-ui-002/run-fe-ui-002-b2-tests.mjs` | `9 / 9` | `0` | `0` | `19.2s` | `0` | `VERIFIED_TRUSTED_BUILD_CACHE` |
| `tests/frontend/fe-ui-002/run-fe-ui-002-b3-tests.mjs` | `15 / 15` | `0` | `0` | `21.2s` | `0` | `VERIFIED_TRUSTED_BUILD_CACHE` |
| **合计** | **`65 / 65`** | **`0`** | **`0`** | **`95.5s`** | **`0`** | 全部通过 |

---

## 5. 四目标真实构建、来源隔离与 R1 副本核对（干净 `032a7697`）

完整脱敏摘要见 [r1-builds-summary.txt](r1-builds-summary.txt)。全部四目标均绑定同一 R1 干净候选 `032a76972058225c391a597c6665d89cbe4591c8`（`BE009_FROZEN_SHA=03c64fc6e1057c9cee8c813450d1b43b447384f4`、`BE009_COMBINED_MANIFEST_SHA256=3353d7f4859fb780b06ecfa5082b434722ce42558b71e53ea7e2f4675173e0c9`）。

| 目标 | 文件数 | 主包 / 总体积 | 分包体积 | `bundleDigest` SHA-256 | 构建 / 校验 | 关键结果 |
|---|---:|---:|---:|---|---|---|
| `wx-v1-dev` | `526` | 主包 `2,824,336 B` (`2.694 MiB`, 较 `12dd6666` `+545 B`)；总计 `6,202,309 B` | `resources` `3,377,973 B` (`0 B` 增量) | `07e4f55daafaf44502b9510b04e635fb900bcbc2b0968113912ad589973ab0cb` | `499.3s (EC=0)` / `34.9s (EC=0)` | **`OVERALL: PASS`**；静态 `12/12 PASS`；反例 `NEG-01/02/03 REJECTED (PASS)` |
| `web-mobile-fe003-dev` | `521` | 总计 `6,300,912 B` | — | `419d3121c114be6ff68d4b8b043327f7fe555c5b8914eb5daf03d7d8a6da5387` | `438.8s (EC=0)` / `5.4s (EC=0)` | **`OVERALL: PASS`**（`Fe003Dev.scene`） |
| `web-mobile` | `521` | 总计 `6,279,135 B` | — | `533cba80e4e557423d54442549cd2f0eb44b0cee350e678534b558958dafb9c1` | `388.9s (EC=0)` / `4.3s (EC=0)` | **`OVERALL: PASS`**；保留 **`PRODUCTION_UNBOUND`**（`MainGame.scene`） |
| `wechatgame` | `533` | 主包 `2,810,627 B` (`2.680 MiB`, 较 `12dd6666` `+555 B`)；总计 `6,191,197 B` | `resources` `3,377,973 B` + `spike-pack` `2,597 B` | `93ac39c6d0bad89c0df4a566fdefb8092643d089aa7380aac13e8712ac9259b6` | `383.7s (EC=0)` / `7.2s (EC=0)` | **`OVERALL: PASS`**；微信审计 `10/10 PASS`；保留 **`PRODUCTION_UNBOUND`**（`MainGame.scene`） |

### R1 仓库外试玩副本一致性核对（`<EXT_RUN_ROOT>/b3-r1/run-20261222064756-75220c`）
- **T1（复制前 / 替换测试配置前）**：`526/526` 文件 SHA-256 完全匹配（`0` 差异）。
- **T2（仅向仓库外 `devtools-project` 替换测试配置后）**：`output` `526` 文件（`project.config.json` `463 B`，`touristappid` 未变）；`devtools-project` `527` 文件（`525/526` 匹配，`1` 项预期差异 `project.config.json` `1,338 B`，`1` 项预期新增 `project.private.config.json` `622 B`）。

---

## 6. 微信开发者工具 `2.01.2510280` 三尺寸实测（新隔离 R1 副本）

全部 **15 张**原图均来自本次 `032a7697` 新构建 `wx-v1-dev` 副本，右上角开发者头像均已涂抹脱敏，控制台均为 **`0 Errors`**（`Warnings: 3` 为引擎既有提示）。

### 6.1 截图清单（`wx/`，均大于等于要求的 9 张）

| 尺寸 / 会话 | 文件名 | 大小 | 时间（Asia/Taipei） | 实测内容与核验结论 |
|---|---|---:|---|---|
| `430×900` / `R1-S1` (`4172ddc7...`) | `wx/r1-wx-430x900-encyclopedia.png` | `237,574 B` | `15:27:48` | `Lv.5 / 400 金`，`1/3` 公开种，`池塘鲤鱼` 已发现，隐藏种未泄露 |
| `430×900` / `R1-S1` (`4172ddc7...`) | `wx/r1-wx-430x900-records.png` | `233,189 B` | `15:27:50` | 全部 5 类中文范围标题（全局/鱼种/地区/地区·鱼种/体色），无原始 JSON |
| `430×900` / `R1-S1` (`4172ddc7...`) | `wx/r1-wx-430x900-aquarium-01-empty.png` | `318,173 B` | `15:27:51` | 未购缸空槽态，橡木水景框与图录信息完整 |
| `430×900` / `R1-S1` (`4172ddc7...`) | `wx/r1-wx-430x900-records-history.png` | `219,535 B` | `15:29:15` | 历史详情：`范围：池塘鲤鱼 · 普通体色（体色 · 共 4 条刷新历史）`，无 JSON/内部字段 |
| `430×900` / `R1-S1` (`4172ddc7...`) | `wx/r1-wx-430x900-aquarium-02-buy-confirm.png` | `237,275 B` | `15:29:54` | `购买观赏鱼缸确认` 弹窗（`30 金`） |
| `430×900` / `R1-S1` (`4172ddc7...`) | `wx/r1-wx-430x900-aquarium-03-owned-empty.png` | `345,596 B` | `15:33:23` | `Lv.5 / 370 金`，`✓ 购买鱼缸成功（金币变动 -30）`，`#1 基础淡水缸 · 0/5`，`移入:池塘鲤鱼 170g` 可点 |
| `430×900` / `R1-S1` (`4172ddc7...`) | `wx/r1-wx-430x900-aquarium-04-moved-in.png` | `343,782 B` | `15:33:24` | `Lv.5 / 370 金`，`#1 基础淡水缸 · 4/5`，`共1条 · 纯观赏`，`池塘鲤鱼 170g · 纪录级` 游动中，`✓ 鱼获移动成功（金币变动 0）`，`移入:池塘鲤鱼 153g` 与 `移回鱼护` 均可点 |
| `430×900` / `R1-S1` (`4172ddc7...`) | `wx/r1-wx-430x900-aquarium-05-returned.png` | `345,529 B` | `15:34:16` | `Lv.5 / 370 金`，`#1 基础淡水缸 · 0/5`，`共0条 · 纯观赏`，`✓ 鱼获移动成功（金币变动 0）` |
| `430×900` / `R1-S1` (`4172ddc7...`) | `wx/r1-wx-430x900-home-after-return.png` | `661,239 B` | `15:34:18` | **严格位于移回之后**：`Lv.5 / 370 金`，`鱼护 8/8`，满仓停钓提示正常 |
| `360×640` / `R1-S2` (`360c3a7f...`) | `wx/r1-wx-360x640-encyclopedia.png` | `211,868 B` | `15:46:50` | `Lv.5 / 400 金`，`1/3` 公开种，`池塘鲤鱼` 已发现，排版清晰无裁切 |
| `360×640` / `R1-S2` (`360c3a7f...`) | `wx/r1-wx-360x640-records.png` | `208,484 B` | `15:46:51` | 5 类中文范围标题完整展示，无原始 JSON |
| `360×640` / `R1-S2` (`360c3a7f...`) | `wx/r1-wx-360x640-aquarium.png` | `272,026 B` | `15:46:53` | 橡木空缸态，`移入:池塘鲤鱼 123g`、`购买(30金)` 排版完整 |
| `320×568` / `R1-S3` (`995985ab...`*) | `wx/r1-wx-320x568-aquarium.png` | `280,644 B` | `15:55:01` | `iPhone 5`，`Lv.5 / 400 金`，`调试器 - Errors: 0, Warnings: 3`，橡木空缸、`移入:池塘鲤鱼 55g`、`购买(30金)` 清晰无重叠 |
| `320×568` / `R1-S3` (`995985ab...`*) | `wx/r1-wx-320x568-records.png` | `216,976 B` | `15:55:02` | `iPhone 5`，`Lv.5 / 400 金`，`已建立公开纪录总数：5 条`，5 类中文范围标题（体色/全局/地区/地区·鱼种/鱼种）全部无截断无 JSON |
| `320×568` / `R1-S3` (`995985ab...`*) | `wx/r1-wx-320x568-encyclopedia.png` | `217,704 B` | `15:55:04` | `iPhone 5`，`Lv.5 / 400 金`，`已发现 1/3 公开种`，`池塘鲤鱼`（最大 `153g` · 8 条 · 最小 `55g`），`0` 报错 |

> *说明：`320×568` 自然垂钓初始在 `sessionId=8e259f87...`（`15:54:12`）完成满仓 `8/8`（`Lv.5 / 400 金`），切换回 `调试器 -> Console` 选项卡重拍时模拟器控制台显示的当前 `sessionId` 为 `995985ab-466b-4374-879a-c3608cfd5eb2`（`INITIALIZED level=1 gold=300` -> 实时画面维持 `Lv.5 / 400 金` 且 `0` 报错）；全部 3 张 `320×568` 图均为同一 `15:55:01–04` 连续截图。*

### 6.2 `430×900`（`R1-S1`）时序闭环账目
- 初始 `300 金` → 自然垂钓升至 `Lv.5`（`+50` + `+50` = `400 金`，鱼护 `8/8` 满仓停钓）。
- `15:29:54` 购缸确认（`30 金`）→ `15:33:23` 购缸成功（`400 - 30 = 370 金`，`#1 基础淡水缸 · 0/5`，`移入:池塘鲤鱼 170g` 立即可用）。
- `15:33:24` 移入 `170g` 池塘鲤鱼（金币变动 `0`，缸内 `1` 条 `4/5` 游动中，`移入:池塘鲤鱼 153g` 与 `移回鱼护` 立即可用）。
- `15:34:16` 移回鱼护（金币变动 `0`，缸内 `0` 条 `0/5`）。
- `15:34:18` 返回主页（**严格晚于移回**）：`Lv.5 / 370 金`，`鱼护 8/8`，满仓停钓状态一致。

---

## 7. `B3-01～09` 与 R1 验收矩阵（严格区分证据层级）

| 编号 | 验收项 | 结论 | 微信真实实测（`032a7697`） | 真实 BE-009 自动化（`032a7697`） | UI 桩 / 历史 G6.2 复用 | 平台 `NOT_RUN` 边界 |
|---|---|---|---|---|---|---|
| `B3-01` | 三尺寸（`320×568` / `360×640` / `430×900`）三页呈现与可读性 | **`PASS`** | 15 张原图全部实测通过，`0` 报错，无裁切重叠 | — | 视觉与美术未改（承自 `12dd6666`） | — |
| `B3-02` | 私人水族馆视觉与购缸/升级/展示交互 | **`PASS`** | `430×900` 购缸→移入→移回实测通过；三尺寸空缸实测通过 | `B3-SUPP-01B` + `B3-R1-01` 全通过 | `B3-SUPP-01A` + `B3-R1-02` 覆盖防重/取消/禁用 | `UPGRADE_TANK`、余额不足等需特定条件分支在微信手工侧为 `NOT_RUN`（已由真实 BE-009 自动化覆盖） |
| `B3-03` | 自然图鉴与隐藏鱼种保护 | **`PASS`** | 三尺寸实测仅显 `1/3` 公开种，隐藏鱼种未泄露 | B3 专项套件 `15/15 PASS` | — | — |
| `B3-04` | 钓鱼纪录 5 类 scope 标题与历史详情修复（无原始 JSON） | **`PASS`** | 三尺寸列表及 `430×900` 历史详情均无原始 JSON/内部字段 | B3 专项套件全 5 类键覆盖通过 | — | — |
| `B3-05` | 鱼获归属唯一、锁定保护、双向移动安全 | **`PASS`** | `430×900` `170g` 鱼获移入→移回金币变动 `0`，鱼护 `8/8` 归还一致 | `B3-SUPP-02` + `B3-R1-01` 通过 | `B3-R1-02` 覆盖离页/重进/销毁/并发 | 固定 `DevConfigFixture` 超重（`199g < 250g`）自然不可达，记为 `NOT_RUN`（未改配置） |
| `B3-06` | 满仓停钓、批量出售、锁定与存档隔离无回退 | **`PASS`** | `430×900` 与 `320×568` 均实测满仓 `8/8` 自动停钓 | `fe-ui-001` `33/33` + A/B1/B2 `17/17` + B3 `15/15` 全通过 | G6.2：未改 `packages/` 及 A/B1/B2 源码 | — |
| `B3-07` | 四目标真实构建、分包与来源隔离正反例 | **`PASS`** | — | 四目标全部 `OVERALL: PASS`，`PRODUCTION_UNBOUND` 保留 | R1 副本 T1 `526/526`、T2 `525/526+配置` | — |
| `B3-08` | 单档完整闭环（含 `B3-SUPP-03` 原用例） | **`PASS`** | `430×900` `R1-S1` 完成购缸→立即移入→移回→主页同步 (`15:34:16 -> 15:34:18`) | **`B3-SUPP-03`（原失败用例，零修改、零 `tick`/`render`）直接 `PASS`** | `B3-SUPP-03-DIAG` 独立保留 | — |
| `B3-09` | 留证脱敏、白名单与可追溯同步 | **`PASS`** | 全部 15 张原图头像已涂抹 | 本报告与日志 0 AppID / 0 本机路径；`SHA256SUMS.txt` 校验齐备 | 原 `FAIL` 完整保留于 `../supplement-01/` | — |
| `R1-FIX` | `DEFECT-B3-SUPP-01` 根治且无扩权 | **`PASS`** | 购缸完成后无需等待/切页即显示可用 `移入` 按钮 | `B3-SUPP-03` + `B3-R1-01` + `B3-R1-02` 全 `PASS` | `12dd6666..032a7697` 游戏源码仅 `AquariumPanel.ts` | — |

> 注：历史证据（如 `12dd6666` 之 `evidence/b3/` 与 `a73e2d86` 之 `evidence/b3/supplement-01/`）仅用于来源对照与保留原 `FAIL`，**不用于**替代本轮 `032a7697` 的构建、测试或微信实测结论。

---

## 8. 遗留事项、未完成项与未同步项

- **遗留事项**：
  1. 微信模拟器手工侧 `NOT_RUN` 项：`UPGRADE_TANK`、余额不足拒绝分支及固定开发配置自然不可达的超重边界（`199g < 250g`），均已在真实 BE-009 自动化中如实覆盖或注明不可达原因。
  2. `320×568` 调试面板左侧残留 IDE 自身 Docker 扩展未连接提示，与游戏无关（游戏控制台 `Errors: 0`）。
  3. 综合独审仍为 `UNASSIGNED`；本报告不构成独审通过或发布授权。
- **未完成事项**：`NONE`（R1 必验项已全部闭合）。
- **未同步事项**：`NONE`（待本交付提交推送至 `origin/dev/fe-ui-002` 并完成独立远端读回确认）。
