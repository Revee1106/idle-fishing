# GATE-01 微信构建、静态审计及真机平台验证报告

- **冻结候选 SHA**：`ff6941f013fefd385c904920d69c1b12d43742c6`（`candidate/fe-000-rework08`）
- **独立构建工作区**：`E:\idle-fishing-gate01`
- **构建产物目录**：`E:\idle-fishing-gate01\apps\game-client\build\wechatgame`

## 1. 独立微信小游戏构建验证（PASS）

在全新 detached worktree `E:\idle-fishing-gate01` 上安装依赖（`npm ci`）后，独立执行共享核心构建、微信小游戏构建与 10 项静态审计：

| 步骤 | 执行命令 | 退出码 | 实测结果 | 证据文件 |
| --- | --- | --- | --- | --- |
| 1. 共享核心构建 | `npm run build:cocos` | `0` | 生成 `packages/game-core/dist/`，零错误 | `evidence/01-build-cocos-core.log` |
| 2. 微信小游戏独立构建 | `npm --prefix apps/game-client run build:wechat` | `0`（Cocos 原始退出码 `36` 表示构建成功） | 耗时 `39,040 ms`，产物目录 `apps/game-client/build/wechatgame` | `evidence/02-build-wechat.log` |
| 3. 10 项静态审计 | `node apps/game-client/scripts/verify-wechat-build.mjs ...` | `0` | **10/10 PASS**，0 errors | `evidence/03-wechat-audit.log`、`evidence/wechat-gate01-audit.json` |
| 4. 逐文件哈希一致性核验 | 对比 REWORK-08 `wechat-rework08-build-manifest.json` | `0` | **41/41 文件 SHA-256 完全一致，0 差异** | `evidence/wechat-gate01-build-manifest.json`、`evidence/wechat-build-parity.json` |

### 实际包体与分包组成（实测）

| 区域 | 文件数 | 字节数 | KB | 微信小游戏限额对照 |
| --- | ---: | ---: | ---: | --- |
| 总包体（含分包） | `41` | `2,084,105 B` | `2,035.26 KB`（约 1.99 MB） | 远低于 20 MB 总包上限 |
| 主包 | `34` | `2,081,508 B` | `2,032.72 KB`（约 1.99 MB） | 低于 4 MB 主包上限 |
| 分包 `subpackages/spike-pack/` | `7` | `2,597 B` | `2.54 KB` | 已在 `game.json` 与 `settings.json` 正确注册 |

分包 `subpackages/spike-pack/` 内含文件：`config.json`（563 B）、`game.js`（608 B）、`47cd4a6d-1822-4566-8f1f-d589e3abc836.json`（292 B，含 `spike-pack-v1` manifest）、`99611724-5348-4028-858a-4fc3a5c16d90.json`（72 B）、`@6c48a.json`（149 B）、`@f9941.json`（600 B）、`99611724-5348-4028-858a-4fc3a5c16d90.png`（313 B）。

> **构建副作用处理**：Cocos Creator 3.8.8 构建过程中会重写跟踪文件 `apps/game-client/settings/v2/packages/engine.json`；本轮已在构建完成后立即执行 `git checkout -- apps/game-client/settings/v2/packages/engine.json` 还原，保证冻结候选工作树零源码/配置修改。

## 2. 微信开发者工具导入、编译与运行验证（BLOCKED）

- **当前状态**：`BLOCKED`
- **阻塞原因**：
  1. 微信开发者工具 CLI 服务端口处于关闭状态（实测日志见 `evidence/04-wechat-cli-probe.log`）；
  2. 微信开发者工具登录状态尚未确认；
  3. 当前构建配置为 `"appid": "touristappid"`，尚未提供正式微信小游戏 AppID（严禁以游客号或普通小程序 AppID 替代正式小游戏环境）。
- **解阻后待执行清单（L4）**：
  - 使用真实微信小游戏 AppID 导入 `E:\idle-fishing-gate01\apps\game-client\build\wechatgame` 并编译；
  - 启动 `Boot.scene`，核查 Console 零报错；
  - Page 1：点击 `1. Verify Shared Core`（核验 7/7 PASS 与 SHA-256）、`3. Open Detail Modal`（验证动态弹窗与动画）、观察绿点 Tween 脉动、点击 `4. Page 2: Platform ->` 验证切页；
  - Page 2：点击 `1. FS & 3-Slot Faults`、`2. Lifecycle, Clock & Ad`、`3. Load Subpackage (T10)`（验证 64×64 图标渲染与 `spike-pack` 加载）、`4. Open Diagnostic Modal`；
  - 生成真机预览 / 真机调试二维码。

## 3. 真机存档与生命周期验证清单（13 项，当前状态：BLOCKED / NOT_RUN）

> **隔离与安全原则**：
> - `BootEntry` 的实时生命周期存档独立写入 `${wx.env.USER_DATA_PATH}/idle_fishing_lifecycle_persist`；
> - Page 2 `1. FS & 3-Slot Faults` 每次自动在独立临时命名空间 `idle_fishing_spike_diag_<timestamp>_<rand>` 执行并清理，不破坏用户或生命周期存档；
> - 不向生产构建暴露破坏性诊断 API；不声称验证无法实际制造或观察的硬件级断电原子性。

| # | 验证项（对应任务第 6 节） | 实测方式区分 | 当前状态 | 真机实测记录槽位（待回填） |
| --- | --- | --- | --- | --- |
| 1 | 首次初始化及正常首次保存 | 真实 `wx.getFileSystemManager()` + 真实 `wx.onHide` | **BLOCKED** | 待测（记录初始 `revision=1`、`gold`、`cursorMs`） |
| 2 | 连续保存及 `revision` 单调递增 | 真实微信文件写入 + 多次切后台 | **BLOCKED** | 待测（记录 `revision` 1→2→3 递增序列） |
| 3 | 实际微信文件读取、写入、回读与三槽恢复 | 真实微信 FS + Page 2 `1. FS & 3-Slot Faults` | **BLOCKED** | 待测（记录 `FS/Save` 胶囊 PASS 计数及 `[WECHAT]` 标识） |
| 4 | 正常退出小游戏后重新进入 | 真机点击右上角关闭后冷重启 | **BLOCKED** | 待测（核对重启后 `restoredOnBoot=true`、金币与 `revision` 延续） |
| 5 | 切换前后台（Home / 多任务切回） | 真机真实 `wx.onHide` / `wx.onShow` | **BLOCKED** | 待测（核对切后台触发保存、切回正常推进） |
| 6 | 锁屏及解锁重新进入 | 真机物理锁屏 10–30 秒后解锁返回 | **BLOCKED** | 待测（核对无异常冻结与状态延续） |
| 7 | 强制退出（上划杀掉微信/小游戏进程）后重启 | 真机真实强退 + 冷重启 | **BLOCKED** | 待测（核对不丢已确认存档，明确区分真实强退与模拟强退） |
| 8 | 正常离线推进 | 真机退出等待 60 秒后重进 | **BLOCKED** | 待测（核对 `cursorMs` 前进与离线收益结算） |
| 9 | 系统时间回退及原会话截止保护 | 真机手动将系统时间调回过去（如回拨 1 小时）后切回/重进 | **BLOCKED** | 待测（核对离线增量被钳制为 0、不倒退游标、触发原会话截止保护） |
| 10 | 不重复产生金币或其他测试收益 | 重复切前后台/复进同一时间窗 | **BLOCKED** | 待测（核对同一截止时间点不重复叠加金币） |
| 11 | 损坏槽及写入故障下的恢复行为 | 受控故障注入（`FaultInjectingFilePort` 叠加在真实 `WeChatFilePort` 之上，由 Page 2 `1. FS & 3-Slot Faults` 执行） | **BLOCKED** | 待测（区分受控故障注入与真实 FS，记录 `PASS` 详情） |
| 12 | 已确认版本不静默回退（R5-01） | Page 2 套件含真实 `WeChatFilePort` 历史元数据单调校验 | **BLOCKED** | 待测（核对 `MONOTONIC` 校验 PASS） |
| 13 | 无法取得原待保存状态时，不使用默认状态伪造恢复成功（R5-02） | 真实微信环境核验恢复逻辑与冻结保护（代码与双 Chrome Profile 已由 Astra 独立 PASS，真机核对同类行为路径无平台兼容异常） | **BLOCKED** | 待测（核对无误用默认状态伪造 `RECOVERED_VALID`） |

### 真机环境记录表（待实测回填）

- 设备型号：`TBD`
- 操作系统版本：`TBD`
- 微信客户端版本：`TBD`
- 微信基础库版本：`TBD`
- 正式小游戏 AppID（可脱敏前 6 后 4 位展示）：`TBD`
- 截图/日志目录：`reports/integration/GATE-01/evidence/device/`（待补充）
