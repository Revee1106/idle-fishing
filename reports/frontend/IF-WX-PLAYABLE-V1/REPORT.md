# IF-WX-PLAYABLE-V1 第一阶段实施报告（WX-01～WX-10）

> 状态：**BLOCKED**（WX-02～WX-08 受家机微信开发者工具启动崩溃阻断）；整体**未通过、未验收**。  
> 日期：2026-12-18 Asia/Taipei  
> 执行者：DeepSeek 4.1 Flash 1017（负责人确认的 Qoder Desktop 实际选型；内部路由/子版本/实例 UNKNOWN；额度负责人确认可用，精确余额 UNKNOWN）  
> 宿主：DESKTOP-SU4QKI6；专项独立工作区（仓库外新独立 worktree）  
> 规范分支：`dev/if-wx-playable-v1`；唯一权威任务书：`reports/frontend/IF-WX-PLAYABLE-V1/TASK.md`

## 0. 结论摘要

| 编号 | 结果 | 说明 |
|---|---|---|
| WX-01 | **PASS** | 固定干净源码提交 `4b736ef…`；独立 `wechatgame-v1-dev` 构建退出逻辑成功；输入/输出逐文件 SHA-256、总摘要、场景与运行库来源核验通过；3 项负向对照均被拒绝 |
| WX-02 | **BLOCKED** | 微信开发者工具 `2.02.2612010` 启动即崩溃（`0x80000003`），从未出现窗口/首屏，无法导入隔离副本 |
| WX-03 | **BLOCKED** | 依赖 WX-02，未运行 |
| WX-04 | **BLOCKED** | 依赖模拟器，未运行 |
| WX-05 | **BLOCKED** | 依赖模拟器，未运行 |
| WX-06 | **BLOCKED** | 未进行任何首钓实测；无截图、无鱼获标识 |
| WX-07 | **BLOCKED** | 无模拟器结算可核对 |
| WX-08 | **BLOCKED** | 未运行停钓/前后台/重开观察 |
| WX-09 | **PASS** | Node 级 17/17 测试通过：私有端口真实读写回读/失败拒绝、锁独占竞争与释放、会话互不可见、旧域四类访问为零且负对照有效；含真实 BE-009 三槽仓储集成 |
| WX-10 | **PASS** | 正式 web-mobile / wechatgame 实际重建、来源门禁与隔离审计全部 PASS；开发标记注入副本被拒；开发包冒充正式目标被拒；正式未绑定保护仍在 |

**十项未全部通过，因此不报“模拟器首钓工程通过待审”，不宣布任何验收结论。** 核心目标（微信开发者工具中自然获得第一条鱼并正确结算）尚未达成，原因是环境阻断，而非业务代码失败。

## 1. 基线与 Git 事件

| 对象 | 完整 SHA |
|---|---|
| 固定 main | `dbe7bf688c6a2d3a2679cc23cb2ac3f8f846aa19` |
| 专项接手基线 | `b15e537df7f4ef13afbad50a26658a475d349d4a` |
| 固定代码起点/技术候选 | `7a634657e3d404ecef0137f70910b3de1aa7eea5` |
| 接手/授权/环境裁决归档提交 | `382901e40409c47cc6d418ef820092ff56a9f899`（父 `b15e537d…`，仅 `TASK.md` +75 行） |
| 实现候选提交 | `936db31e31cb2b52c8bb6258a2994e09b01cca35`（15 文件，+3557） |
| 构建静态检查修正提交 | `5921eee46c4f1e435aac1153ad65e88de165baac` |
| 最终源码/测试候选（WX-01 构建对象） | `4b736efb098eba8671fd5db80ebcf013a178f1cb` |

- 所有提交均普通非强制推送至 `dev/if-wx-playable-v1`，并已从 GitHub 独立读回父链与文件内容。
- 未执行 amend / rebase / force push / tag / main 合并 / 微信平台上传或发布。
- 本报告与证据的最终提交 SHA 以远端读回结果为准（见会话交付；文件无法自含自身 SHA）。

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

**非阻塞观察（如实记录）**：同一干净候选的两次独立构建输出尺寸/文件集一致，但 `assets/main/index.js` 中 Cocos 共享 chunk 命名（如 `index8.mjs` 与 `index4.mjs`）不同，导致 bundle digest 不同；构建记录按每次实际产物绑定并通过校验。这是 Cocos 构建器的非逐字节可复现观察，不是本轮门禁失败，供后续独立审核知悉。

## 3. WX-02～WX-08 微信开发者工具实测：BLOCKED

### 3.1 实际症状

- 家机安装版本：微信开发者工具 **`2.02.2612010`**（安装元数据）；主程序文件版本 `2.02.0`，启动器 `1.03.0`。
- 启动即崩溃：进程退出码 `-2147483645`（`0x80000003`），从未创建主窗口；stdout 仅到 `appPath ...resources/app.asar` 与 Electron crash reporter 提示。
- 已尝试且均失败（未修改安装）：
  - 直接启动主程序；
  - 通过启动器 `wechatdevtools.exe`；
  - 清除崩溃上报管道环境变量并捕获 stdout/stderr（`--enable-logging=stderr --v=1`）；
  - `--no-sandbox --disable-gpu`；
  - 全新临时 `--user-data-dir`；
  - 官方 CLI `islogin` / `open --project`（先报 `.cli` 初始化失败；补齐空 profile 后报“工具的服务端口已关闭”，而开启服务端口需 IDE 能先运行，形成闭环失败）。
- Crashpad 转储：本轮记录到 11 个转储（专用 profile 8 + 启动器 profile 3），最早一个为本会话开始前的 `2026-12-18 14:25` 本地时间；启动器日志显示旧 `2.01.2510280` 进程于 `14:22:31` 退出，随后自动更新/重启进入新版本并随即崩溃。因此该阻断在接手前已存在，并非本轮代码或构建引起。
- **实际运行版本：NOT_RUN / UNKNOWN**（从未出现窗口，无法核实 IDE 内运行版本）；无首屏、无第一条错误、无三尺寸页面、无建档、无钓鱼、无鱼获、无结算、无前后台/重开观察、无截图。
- 补充重试（2026-12-18 17:23 Asia/Taipei，按负责人指示）：确认当时无残留开发者工具进程后重新启动，仍以 `0x80000003` 退出、无窗口，Crashpad 转储由 11 增至 12；详见 `evidence/WX-02_08_DEVTOOLS_RELAUNCH_RETRY.md`。`WX-02～WX-08` 维持 BLOCKED。

### 3.2 已准备的仓库外副本（未导入）

- 在仓库外运行目录内生成 `devtools-project/`（源自 `output/wechatgame-v1-dev/`），仅替换 `project.config.json` 的 `appid` 为用户此前提供的测试 AppID（值不记录、不提交）；`project.config.json` 463 → 660 字节，变更字段仅 `appid`。
- 原始构建产物保持未修改；原 AppID 差异已脱敏记录于 `evidence/WX-02_08_DEVTOOLS_BLOCKER.json`。
- 该副本尚未导入 IDE（IDE 无法启动）。

### 3.3 停止与处置

- 按任务书停止条件（环境异常、进一步技术决策、资源阻断）停止 WX-02～08；**未自行重装、降级、修复安装或进入其他环境整改**。
- 需要主控/负责人明确决策：修复或重装 `2.02.2612010`、批准其他家机/宿主，或接受当前阻断快照并安排后续恢复。恢复后从 WX-02 继续；若源码候选不变，可复用 WX-01/WX-09/WX-10 证据，但仍必须完成全部模拟器实测。

## 4. WX-09 私有存储与隔离：PASS（Node 级）

**执行命令**

```text
node --test tests/frontend/if-wx-playable-v1/*.test.mjs
```

结果：**17/17 通过，0 失败，0 跳过**（含正式构建存在后的开发标记注入负向对照）。完整输出脱敏后见 `evidence/WX-09_TESTS.txt`。

覆盖要点：

- `SessionFilePort`：真实写入/读取/回读/覆盖/删除/列表；非法路径、非法目录、非字符串写入、销毁后操作全部拒绝；不同会话互不可见；销毁清空且不影响其他会话。
- `SessionLock`：同域真正串行独占（最大并发 1）、FIFO 竞争、异常/同步抛出后释放、不同会话锁互不阻塞、销毁拒绝排队与新增任务。
- `SessionIdentity`：每会话唯一 UUID 会话域、128 次 ID 全唯一、seed32 非固定、熵源可识别、注入短熵拒绝。
- `SessionClock`：按真实时间交叉核对 ms/µs 单位（含 1000 倍计数器）、拒绝不可用/非单调/静止/单位不明计数器；运行期 perf 回退或抛错即停表（不回落墙钟）。
- 真实 BE-009 `ThreeSlotSaveRepository` 通过私有端口 + 共享锁执行 `beginEpoch`：写入/回读成功；静默写丢失导致失败拒绝且锁释放；缺失锁按 `LOCK_UNAVAILABLE` 失败；锁统计最大并发 1。
- 旧域隔离：运行时替身对 wx 文件系统/存储/login/account、localStorage、IndexedDB 及旧域 FilePort 四类操作（read/write/remove/list）计数均为 0；故意违规对照可被同一替身检出。

注意：以上为 Node 级证据；DevTools 运行时的实际存储行为随 WX-02～08 一并 BLOCKED，未实测。

## 5. WX-10 正式目标回归：PASS

**执行命令**

```text
node apps/game-client/scripts/build-cocos.mjs web-mobile
node apps/game-client/scripts/verify-build-artifacts.mjs --targets=web-mobile
node apps/game-client/scripts/build-cocos.mjs wechatgame
node apps/game-client/scripts/verify-build-artifacts.mjs --targets=wechatgame
node tests/frontend/fe-002-r1/audit-build-isolation.mjs --targets=web-mobile,wechatgame --verify-artifact-provenance
```

结果：

| 目标 | 重建 | 正式来源门禁 | 文件数 / 字节数 / bundle digest |
|---|---|---|---|
| web-mobile | PASS（Cocos raw 36） | PASS（FULL_FINAL_ARTIFACT_INTEGRITY_AND_PROVENANCE） | 143 / 4,082,150 / `f125d3c666c572a3f9a959a740a8088c25db517ebba7ce31cbbced8a72df3b0b` |
| wechatgame | PASS（Cocos raw 36） | PASS（同上） | 155 / 3,994,102 / `9688dadb1e36ff5f23819d6a080e23a2c9abc0d6d2a11fbe7990b582a3b12ff6` |

隔离审计：`OVERALL PASS`，`finalArtifactIntegrityVerified=true`，launchScene 均为 `db://assets/scenes/MainGame.scene`。

负向与边界核验：

- 正式构建脚本、白名单、共享校验链、`packages/`、`config/`、`docs/` 相对固定代码基线 `7a634657…` 零差异；测试断言正式构建器/验证器不引用开发目标。
- 正式产物中 `WxV1DevBootEntry / Session* / wxv1dev.` 标记命中 **0**；将开发标记注入正式产物隔离副本后，原正式隔离审计被触发拒绝（负向对照成功）。
- 把开发包冒充 `wechatgame` 交给正式 `verify-build-artifacts.mjs`：正式门禁 `OVERALL FAIL`（记录 schema、结构隔离、微信静态审计均拒绝），符合“禁止开发包冒充正式目标”。
- 正式产物仍含 `FormalGameBootEntry`、`PRODUCTION_UNBOUND`、`FORMAL_CONTENT_CONFIG_MISSING`、`__FORMAL_GAME_STATUS__` 等未绑定保护符号（web-mobile / wechatgame 计数一致：7/1/1/6），正式未绑定状态保持。
- 摘要见 `evidence/WX-10_FORMAL_VERIFY.json`。

## 6. 未完成事项与需决策问题

1. **阻断项**：修复/重装微信开发者工具 `2.02.2612010`，或批准其他宿主/环境后重新授权；本轮未自行整改。恢复后必须实际执行 WX-02～WX-08（导入、首屏、三尺寸、建档、开始/停止垂钓、自然首钓、结算核对、重开与前后台验证）并补齐脱敏截图与日志。
2. 独立审核者仍为 UNASSIGNED；本报告不代表独立审核、负责人裁决、冻结或发布。
3. 非阻塞观察：Cocos 构建共享 chunk 命名非逐字节可复现；已在 WX-01 记录中按每次产物绑定处理，建议主控知悉并决定是否后续单独立项。
4. 微信时钟单位、身份与存储仅完成代码/Node 侧验证；DevTools/真机运行仍 NOT_RUN，随阻断项恢复后补验。
5. 未执行：真机、平台上传/预览分发、正式发布、冻结、合并 main、tag、强推；未改动 UI、正式入口、正式安全门禁、冻结业务引擎、公共契约、正式配置或生产存档。

## 7. 证据索引（均已脱敏）

- `evidence/WX-01_BUILD_PROVENANCE.json`：WX-01 构建来源、工具链、BE-009 指纹、暂存变换、输出摘要、静态检查与安全字段。
- `evidence/WX-01_INPUTS.sha256`：369 条输入逐文件 SHA-256 与总摘要。
- `evidence/WX-01_OUTPUT.sha256`：148 条产物逐文件 SHA-256 与 bundle digest。
- `evidence/WX-01_VERIFY.json`：正向检查与三项负向对照结果。
- `evidence/WX-09_TESTS.txt`：17 项测试的脱敏执行输出。
- `evidence/WX-10_FORMAL_VERIFY.json`：正式目标重建/门禁/审计、开发标记扫描、冒充拒绝与未绑定保护计数。
- `evidence/WX-02_08_DEVTOOLS_BLOCKER.json`：开发者工具版本、崩溃症状、尝试记录、Crashpad 统计与外部副本差异（无 AppID 明文、无个人绝对路径）。

## 8. 停止声明

按 TASK.md 与 PM-002 停止条件：遇环境阻断、需进一步技术决策即停，保留现场并报告主控；未自动进入整改或下一轮，不宣布验收通过、发布就绪或启动下一阶段。等待主控预审及负责人对 DevTools 环境的决策。
