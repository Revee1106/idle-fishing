# IF-WX-PLAYABLE-V1 第一阶段实施报告（WX-01～WX-10）

> 状态：**工程实测十项 PASS，等待主控预审与独立审核**；本报告不构成正式验收、冻结或发布结论。  
> 日期：2026-12-18 Asia/Taipei  
> 执行者：DeepSeek 4.1 Flash 1017（负责人确认的 Qoder Desktop 实际选型；内部路由/子版本/实例 UNKNOWN；额度负责人确认可用，精确余额 UNKNOWN）  
> 宿主：DESKTOP-SU4QKI6；专项独立工作区（仓库外新独立 worktree）  
> 规范分支：`dev/if-wx-playable-v1`；唯一权威任务书：`reports/frontend/IF-WX-PLAYABLE-V1/TASK.md`

## 0. 结论摘要

| 编号 | 结果 | 说明 |
|---|---|---|
| WX-01 | **PASS** | 干净候选 `4b736ef…` 独立构建成功；输入/输出逐文件 SHA-256、总摘要、场景与运行库来源核验通过；3 项负向对照均被拒绝 |
| WX-02 | **PASS** | 微信开发者工具 `2.02.2612010 Stable` 成功导入仓库外隔离副本并进入现有主页；实际版本、首屏、控制台 `Errors: 0 / Warnings: 1` 已记录；真实计时单位（ms）与身份可用 |
| WX-03 | **PASS** | 320×568、360×640、430×900 三尺寸实际尺寸/布局/按钮可达性检查通过；430×900 主导航与开始垂钓点击响应在 1 s 观察窗内；首屏在导入信任后约 12 s 观察窗内出现（未做毫秒级计时） |
| WX-04 | **PASS** | 新会话自动建立隔离测试档；免费通用饵可用；初始 Lv.1、0/50 XP、300 金、鱼护 0/8、基础竿/线/免费饵已记录 |
| WX-05 | **PASS** | 正常点击开始垂钓，阶段与时间自然推进（CASTING→WAITING→FIGHTING→PREPARING）；非法重复开始点击未产生任何额外收益/状态 |
| WX-06 | **PASS** | 亲自通过界面自然等待首条鱼：池塘鲤鱼 180g，纪录级，公开标识 `…:fish:1`、档案 `…:archive:1`；有首获前后截图与时间 |
| WX-07 | **PASS** | 8 次真实尝试逐笔核对：8/8 捕获、0 空竿、0 失败；鱼护 8=8、重量 796g=796g、经验/升级、金币 +100（成就）、免费饵耗 0；无重复/丢失 |
| WX-08 | **PASS** | UI 停止垂钓后 10 s 无新增结算；模拟前后台切换无重复入账；退出重开生成全新会话与全新测试档（会话域/ID 均不同） |
| WX-09 | **PASS** | Node 级 17/17 测试通过：私有端口读写回读/失败拒绝、锁独占竞争与释放、会话互不可见、旧域四类零访问与负对照；含真实 BE-009 三槽仓储集成 |
| WX-10 | **PASS** | 正式 web-mobile/wechatgame 实际重建、来源门禁与隔离审计全部 PASS；开发标记注入副本被拒、开发包冒充正式目标被拒、正式未绑定保护仍在 |

**十项按本轮实测均通过，可报“模拟器首钓工程通过待审”；但这不替代独立审核、负责人裁决、冻结或发布。** 三项非阻塞观察见 §7。

## 1. 基线与 Git 事件

| 对象 | 完整 SHA |
|---|---|
| 固定 main | `dbe7bf688c6a2d3a2679cc23cb2ac3f8f846aa19` |
| 专项接手基线 | `b15e537df7f4ef13afbad50a26658a475d349d4a` |
| 固定代码起点/技术候选 | `7a634657e3d404ecef0137f70910b3de1aa7eea5` |
| 接手/授权/环境裁决归档提交 | `382901e40409c47cc6d418ef820092ff56a9f899` |
| 实现候选提交 | `936db31e31cb2b52c8bb6258a2994e09b01cca35` |
| 构建静态检查修正提交 | `5921eee46c4f1e435aac1153ad65e88de165baac` |
| 最终源码/测试候选（WX-01 构建对象） | `4b736efb098eba8671fd5db80ebcf013a178f1cb` |

- 所有提交均普通非强制推送至 `dev/if-wx-playable-v1`，并已从 GitHub 独立读回父链与文件内容。
- 未执行 amend / rebase / force push / tag / main 合并 / 微信平台上传或发布。
- 本报告与证据的最终提交 SHA 以远端读回结果为准（文件无法自含自身 SHA）。

## 2. WX-01 独立构建与来源核验：PASS

**执行命令（仓库根）**

```text
node apps/game-client/scripts/wx-v1-dev/build.mjs
node apps/game-client/scripts/wx-v1-dev/verify.mjs
```

**构建环境与工具链**

| 项 | 值 |
|---|---|
| 源码提交 | `4b736efb098eba8671fd5db80ebcf013a178f1cb`（工作区干净） |
| Node / npm / TypeScript | `v24.20.0` / `11.4.2` / `5.9.3` |
| Cocos Creator | `3.8.8`（exe SHA-256 记录于构建记录） |
| 构建目标 | `wechatgame-v1-dev`（专用开发目标，非正式目标） |
| 仓库外运行目录 | `run-20261218071525-8f89b3`（全新唯一目录，未覆盖历史包/工作区/正式输出） |
| BE-009 冻结运行时 | `03c64fc6e1057c9cee8c813450d1b43b447384f4`；fingerprint `3353d7f4859fb780b06ecfa5082b434722ce42558b71e53ea7e2f4675173e0c9`；160 文件（80 `.mjs` + 80 `.d.mts`） |
| BE-009 输入摘要 | `34cbdd583e1228c4cba686961903acb86516e0a9963f659323e0fa30a9623b67` |
| 构建配置 SHA-256 | `5408036b943df6c573dcc3a3317f915f6234b5844e53bf8d55ab60a86eaecf56` |
| 构建输入清单 | 369 文件；总摘要 `4f42564d05ec99041406ab67347c087c7f170c40091182f7b268a0e36f2ebdd2` |
| 暂存资产清单 | 349 文件 / 2,892,696 字节；摘要 `ac0be30721f32a60a8910bd275e397675e0df1cecbeec13450d7f9d72e01bba4` |
| 输出产物 | 148 文件 / 4,005,199 字节；bundle digest `c9d619d1b4c77287c98ce09107b69a3b86d11aa95021a1f10042554360029222` |
| 耗时 | 同步 17.4 s + Cocos 构建 67.9 s；总 87.1 s（在 30 分钟停查点内） |
| Cocos 原始退出码 | 36（工具既有约定，构建器判定成功）；未检测 Missing class / invalid scene script |

**独立校验结果（`verify.mjs`，15 项正向全部 PASS）**

- 来源提交、工作区干净、工具链锁定、BE-009 冻结来源、输入清单与总摘要、构建配置、场景绑定变换、启动入口重写、暂存资产清单、输出逐文件 1:1 与 bundle digest、静态产物检查（12/12）全部通过。
- **负向对照 3/3 均被拒绝**：
  - NEG-01 篡改输出副本（追加字节）→ 拒绝；
  - NEG-02 错误目标 `wechatgame` → 拒绝；
  - NEG-03 篡改构建记录中的 bundle digest → 拒绝。
- 场景变换仅替换 Canvas 引导组件绑定：`fe003ACShtMLY4/ZlVEMyIR` → `d98948PluRE6IC9lYE9CWa3`（`WxV1DevBootEntry`），无节点/布局/表现/交互/原资源改动；`WxV1DevBootEntry.ts` 仅做暂存导入前缀重写（7 处）。
- 原始产物 AppID 为 `touristappid`（仓库内与提交证据中无真实测试 AppID）。
- 逐文件清单见 `evidence/WX-01_INPUTS.sha256`、`evidence/WX-01_OUTPUT.sha256`；构建记录摘要见 `evidence/WX-01_BUILD_PROVENANCE.json`。

**非阻塞观察**：同一干净候选的两次独立构建输出尺寸/文件集一致，但 `assets/main/index.js` 中 Cocos 共享 chunk 命名（如 `index8.mjs` 与 `index4.mjs`）不同，导致 bundle digest 不同；构建记录按每次实际产物绑定并通过校验。这是 Cocos 构建器的非逐字节可复现观察，不是本轮门禁失败。

## 3. WX-02 微信开发者工具导入与首屏：PASS

- 家机最终运行版本：**微信开发者工具 `2.02.2612010`（Stable）**；项目窗口标题显示 `idle-fishing-wx-v1-dev - 2.02.2612010 Stable`。
- 导入方式：手动导入仓库外隔离副本 `devtools-project`（测试 AppID 仅在副本中，值不记录）；首次导入信任后正常编译进入现有主页。
- 首屏：现有主页完整显示（Lv.1、300 金、静水鱼塘·鱼塘岸边、开始/停止/继续按钮、鱼护 0/8、底部导航）；控制台出现 `[WX-V1] STATUS_READY`。
- 首条错误/警告：控制台状态条为 **`调试器 - Errors: 0, Warnings: 1`**；未出现启动阻断。启动日志中的 `fishTotal=err` 为只读诊断查询 `limit=200` 超过 `maxPageSize=50` 所致，不是应用启动错误，不影响 UI/业务。
- 计时与身份可用：`wx.getPerformance` 校准为毫秒（divider=1，3 样本，实际墙钟 204 ms vs perf 204.4 ms，单调性通过）；会话身份生成唯一 ID、独立存储域 `wxv1dev.<sessionId>` 与随机种子（熵源 `math.random.fallback`）。
- 证据：`evidence/SIM-WX02_STARTUP.json`、`evidence/WX-02_DEVTOOLS_REINSTALL.md`、`evidence/screenshots/wx02-first-screen.png`、`evidence/screenshots/wx02-console-errors-warnings.png`。
- 历史：此前版本启动崩溃与重试记录保留在 `WX-02_08_DEVTOOLS_BLOCKER.json`、`WX-02_08_DEVTOOLS_RELAUNCH_RETRY.md`，未覆盖。

## 4. WX-03 三尺寸与现有主页/按钮可达性：PASS

| 请求尺寸 | 实际 `windowWidth×windowHeight` | 布局 `visibleWidth×visibleHeight`、scale | 主要按钮可达 | 证据 |
|---|---|---|---|---|
| 320×568 | 320×568（DPR 2） | 320×568，scale 0.444 | `buttonsReachable=true` | `evidence/screenshots/wx03-320x568.png` |
| 360×640 | 360×640（DPR 2） | 360×640，scale 0.5 | `buttonsReachable=true` | `evidence/screenshots/wx03-360x640.png` |
| 430×900 | 430×900（DPR 2） | 430×900，scale 0.597 | `buttonsReachable=true` | `evidence/screenshots/wx03-430x900.png` |

- 430×900 下实际点击底部「鱼护」进入鱼护页并返回「垂钓」，响应在 1 s 观察窗内。
- 首屏耗时：导入信任后约 12 s 观察窗内出现；未使用毫秒级计时器，非精确性能门槛。
- 三尺寸均无布局遮挡/按钮不可达报告；320/360 以视觉与布局度量核验，实际点击响应在 430×900 完成。

## 5. WX-04～WX-06 建档、开钓与首获：PASS

### WX-04 新建隔离测试档

空白私有存储初始化时自动创建全新世代（`init ok=true, state=RUNNING, revision=0`）。记录初始状态：

- 会话：`wxv1dev.a2c4e0a7-…`，新会话 ID 与旧平台域无关；
- 玩家：Lv.1，XP 0/50，金币 300，未分配点 0；
- 钓位/装备：`region.pond / position.pond.shore`，`rod.basic`、`line.basic`、`bait.free`（免费通用饵，无限/拟饵，不占库存）；
- 鱼护：0/8；统计 attempts/successes/empty 均为 0；私有 FilePort 5 文件，锁最大并发 1。

证据：`evidence/SIM-WX04_INITIAL_STATE.json`、`evidence/screenshots/wx04-initial-home.png`。

### WX-05 开始垂钓与非法重复操作

- 点击「开始垂钓」后，真实应用阶段自然推进：`CASTING`（约 0.34 s 后）→ `WAITING` → `FIGHTING` → `PREPARING`，每次尝试约 2.3 s，总观察钓鱼时间 18.4 s；全程未改钟/注入/强制中鱼。
- 在已暂停/库存满状态下再次点击「开始垂钓」（按钮禁用），状态、玩家、鱼护和统计完全不变，未产生重复收益。
- 证据：`evidence/SIM-WX05_FISHING_FLOW.json`、`evidence/screenshots/wx05-first-catch.png`。

### WX-06 自然首获

- 首条鱼：`species.carp`（池塘鲤鱼），**180 g**，`RECORD`（纪录级），普通体色，入鱼护，未锁/未保护；
- 公开鱼获标识：`4c3a186f-338e-4f09-8d00-13e23c48cfc2:fish:1`；档案：`4c3a186f-338e-4f09-8d00-13e23c48cfc2:archive:1`；
- 咬钩/捕获时间：`biteAt=1797588020576`、`catchAt=1797588021576`（2026-12-18 Asia/Taipei 约 18:00:20.6 / 18:00:21.6）；
- 首获前为空白初始档，首获后截图可见“池塘鲤鱼 180g ★新纪录”，头部金币由 300 → 350、等级由 Lv.1 → Lv.2、鱼护 0/8 → 1/8；无注入、改钟、改档或固定随机结果。
- 证据：`evidence/SIM-WX06_FIRST_CATCH.json`、`evidence/screenshots/wx04-initial-home.png`（首获前）、`evidence/screenshots/wx05-first-catch.png`（首获后）。

## 6. WX-07 逐笔结算与 WX-08 停钓/前后台/重开：PASS

### WX-07 逐笔核对

自动化垂钓在 18.4 s 内完成 8 次真实尝试，逐笔记录见 `evidence/SIM-WX07_SETTLEMENT.json`：

| 次 | 鱼获标识尾号 | 重量 | 等级 | 结算后等级/经验 | 本次经验 | 金币 | 金币变化 | 鱼护 |
|---|---|---|---|---|---|---|---|---|
| 1 | fish:1 | 180 g | RECORD | Lv.2 / 70 | 120 | 350 | +50（成就） | 1 |
| 2 | fish:2 | 76 g | SMALL | Lv.3 / 22 | 52 | 350 | 0 | 2 |
| 3 | fish:3 | 143 g | GIANT | Lv.3 / 94 | 72 | 400 | +50（成就） | 3 |
| 4 | fish:4 | 101 g | LARGE | Lv.4 / 4 | 60 | 400 | 0 | 4 |
| 5 | fish:5 | 54 g | TINY | Lv.4 / 48 | 44 | 400 | 0 | 5 |
| 6 | fish:6 | 109 g | LARGE | Lv.4 / 111 | 63 | 400 | 0 | 6 |
| 7 | fish:7 | 59 g | TINY | Lv.4 / 157 | 46 | 400 | 0 | 7 |
| 8 | fish:8 | 74 g | SMALL | Lv.5 / 9 | 52 | 400 | 0 | 8 |

- 统计总计：attempts=8、successes=8、failures=0、empty=0、cancelled=0；`caughtWeightG=796` 等于 8 条重量之和；鱼护 8/8 等于公开鱼获数 8；鱼获 ID 连续且无重复。
- 金币：`goldIn=100`（两次成就 +50，与 journal 金币变化一致）、`goldOut=0`；鱼获出售价值 200 金仍留在鱼护、未入账。
- 饵耗：免费通用饵 `baitUsed=0`（免费种类不扣库存）；第 5 次捕获后成就奖励使 `bait.consumable=5` 入库，与配置一致。
- 经验：逐次经验增量为 120/52/72/60/44/63/46/52，等级 1→5，与逐笔 journal 一致；无重复、无丢失。
- 观察：本轮 8 次全为捕获、无空竿样本；统计仍分别维护 empty/success/failure 计数，空竿分支未在本轮样本中出现。

### WX-08 停钓、前后台与重开

- 停钓：鱼护满后引擎自动暂停（PAUSED/WAREHOUSE_FULL）；通过 UI 点击「停止垂钓」后进入 `IDLE`、`enabled=false`。随后 10 s（>4 个原尝试周期）状态、玩家、鱼护、统计与鱼获数完全不变，**无新增结算**。
- 前后台：在模拟器「模拟操作 → Home → 场景值」切换后，停止状态下计数完全不变；另一轮在活跃垂钓中切换，应用继续自然推进并最终填满鱼护（8/8），未出现重复鱼获/重复尝试/金币虚增（attempts=successes=fishTotal=8，goldIn 仍为 100）。
- 退出重开：重启/重新打开项目后生成**全新会话**（`c4e0bfd0-…`，存储域 `wxv1dev.c4e0bfd0-…`，与旧会话不同），初始 Lv.1、0/50 XP、300 金、鱼护 0/8、statistics 全 0、鱼获 0；旧进度未跨会话保留，未计离线收益。
- 证据：`evidence/SIM-WX08_STOP_LIFECYCLE_REOPEN.json`、`evidence/screenshots/wx07-full-stopped.png`、`evidence/screenshots/wx08-lifecycle-scene.png`、`evidence/screenshots/wx08-reopen-fresh.png`。

## 7. WX-09 / WX-10：PASS

### WX-09 私有存储与隔离（Node 级）

`node --test tests/frontend/if-wx-playable-v1/*.test.mjs` → **17/17 通过，0 失败，0 跳过**；覆盖私有 FilePort 真实读写/回读/失败拒绝、SessionLock 真串行独占与释放、SessionIdentity 唯一域/ID/随机种子、SessionClock ms/µs 校准与异常停表、真实 BE-009 三槽仓储集成、旧域四类访问为零与负向对照。输出见 `evidence/WX-09_TESTS.txt`。

### WX-10 正式目标回归

- `web-mobile`：143 文件 / 4,082,150 字节 / `f125d3c666c572a3f9a959a740a8088c25db517ebba7ce31cbbced8a72df3b0b`；正式来源门禁 PASS。
- `wechatgame`：155 文件 / 3,994,102 字节 / `9688dadb1e36ff5f23819d6a080e23a2c9abc0d6d2a11fbe7990b582a3b12ff6`；正式来源门禁 PASS。
- 隔离审计：`OVERALL PASS`，`finalArtifactIntegrityVerified=true`，launchScene 均为 `db://assets/scenes/MainGame.scene`。
- 负向：正式副本注入开发标记被拒；开发包冒充 `wechatgame` 被正式门禁拒绝；正式产物零 `WxV1Dev*` 标记；`PRODUCTION_UNBOUND / FORMAL_CONTENT_CONFIG_MISSING / __FORMAL_GAME_STATUS__` 仍在，正式未绑定保护保持。
- 证据：`evidence/WX-10_FORMAL_VERIFY.json`。

## 8. 非阻塞观察与未完成边界

1. **空竿样本**：WX-07 本轮 8 次尝试全部捕获，未出现空竿；统计与规则代码保留空竿/捕获区分，但空竿分支未在本轮模拟器样本中实际出现。
2. **首屏/操作响应计时**：首屏为约 12 s 观察窗内、按钮响应为 <1 s 观察窗内的目视记录，未使用毫秒级性能探针；不构成正式性能门槛。
3. **构建可复现性**：同输入两次 Cocos 构建的共享 chunk 命名不同，bundle digest 不同；每次构建记录按实际产物绑定并校验通过。
4. **身份熵源**：DevTools 运行时使用 `math.random.fallback`（会话 ID/种子仍唯一、非固定，不依赖账号）；未使用生产账号或真实档。
5. 正式存储、跨次离线、真机、微信平台上传/预览/发布、冻结、合并、tag 均未执行；独立审核者仍为 `UNASSIGNED`。

## 9. 证据索引（均已脱敏）

- `evidence/WX-01_*`：构建输入/输出清单、构建记录摘要、校验与负向对照。
- `evidence/SIM-WX02_STARTUP.json`：版本、首屏、控制台警告、时钟与身份。
- `evidence/SIM-WX03_SIZES.json`：三尺寸实际尺寸/布局/按钮可达性。
- `evidence/SIM-WX04_INITIAL_STATE.json`：新测试档初始状态。
- `evidence/SIM-WX05_FISHING_FLOW.json`：自然阶段推进与非法重复点击。
- `evidence/SIM-WX06_FIRST_CATCH.json`：首获鱼获/档案/时间/截图引用。
- `evidence/SIM-WX07_SETTLEMENT.json`：8 次尝试逐笔结算与一致性检查。
- `evidence/SIM-WX08_STOP_LIFECYCLE_REOPEN.json`：停钓 10 s、前后台、退出重开。
- `evidence/WX-09_TESTS.txt`：17 项专项测试输出。
- `evidence/WX-10_FORMAL_VERIFY.json`：正式目标重建/门禁/审计与负向对照。
- `evidence/WX-02_DEVTOOLS_REINSTALL.md`：官方重装与恢复记录（历史崩溃证据另保留）。
- `evidence/screenshots/`：脱敏模拟器截图（首屏、三尺寸、初始档、首获、满护停钓、前后台、重开新档）。

## 10. 停止声明

任务书要求的十项已完成本轮工程实测并通过工程判定，等待主控预审与独立审核。不宣布正式验收通过、冻结、发布就绪或启动下一阶段；不替代独立审核与负责人最终裁决。
