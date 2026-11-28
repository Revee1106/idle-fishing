# GATE-01 微信构建、CLI 编译预览及真机平台验证报告（Phase 2 更新）

- **冻结候选 SHA**：`ff6941f013fefd385c904920d69c1b12d43742c6`（`candidate/fe-000-rework08`）
- **冻结独立构建产物**：`E:\idle-fishing-gate01\apps\game-client\build\wechatgame`（41/41 SHA-256 与 REWORK-08 零差异，保持原样未改）
- **正式 AppID 运行隔离目录**：`E:\idle-fishing-gate01-wx-runtime`（40/41 文件逐字节一致，仅 `project.config.json` 配置 `"appid": "wxe5a726b21f022962"`）
- **Phase 1 历史报告保留**：`history/phase1-blocked/PLATFORM_TEST_REPORT.md`

## 1. Phase 1 独立构建与静态审计（PASS，未变动）

- `npm run build:cocos`（RC=0，`evidence/01-build-cocos-core.log`）
- `npm --prefix apps/game-client run build:wechat`（RC=0，39,040 ms，`evidence/02-build-wechat.log`）
- 41/41 文件 SHA-256 与 REWORK-08 零差异（`evidence/wechat-build-parity.json`），10/10 静态审计通过（`evidence/wechat-gate01-audit.json`）。

## 2. Phase 2 微信开发者工具 CLI 实测结果（L4-CLI：PASS；L4-Sim：待目视确认）

| 步骤 | 执行命令 | 退出码 | 实测结果 | 证据文件 |
| --- | --- | ---: | --- | --- |
| 1. CLI 服务端口与登录核验 | `cli.bat islogin` | `0` | `{"login":true}`，IDE HTTP 服务运行于 `http://127.0.0.1:38346` | `evidence/05-wechat-cli-login-verified.log` |
| 2. 隔离运行目录真 AppID 静态审计 | `verify-wechat-build.mjs E:\idle-fishing-gate01-wx-runtime` | `0` | **10/10 PASS**，`compileType=game, appid=wxe5a726b21f022962` | `evidence/wechat-runtime-appid-audit.json` |
| 3. CLI 导入并打开项目 | `cli.bat open --project E:\idle-fishing-gate01-wx-runtime` | `0` | `√ open`，项目 `idle-fishing-gate01` 已在桌面微信开发者工具打开 | `evidence/06-wechat-cli-open.log` |
| 4. CLI 编译、权限核验与生成预览二维码 | `cli.bat preview --project E:\idle-fishing-gate01-wx-runtime --qr-format image ...` | `0` | `√ Using AppID: wxe5a726b21f022962` → `√ preview`，远端权限与分包校验通过，生成实时二维码 PNG（46,502 B） | `evidence/07-wechat-cli-preview.log`、`evidence/wechat-preview-info.json`、`evidence/wechat-preview-qr.png` |

### 微信服务端实测打包包体（`evidence/wechat-preview-info.json`）

| 包名 | 微信编译打包大小 | 字节数 | 限额对照 |
| --- | ---: | ---: | --- |
| `TOTAL` | `2.0 MB` | `2,106,801 B` | 远低于 20 MB 总包上限 |
| `main`（主包） | `2.0 MB` | `2,104,449 B` | 低于 4 MB 主包上限（余量约 1.99 MB） |
| `/subpackages/spike-pack/`（分包） | `2.3 KB` | `2,352 B` | 微信服务端已正式识别并独立分包 |

> **CLI 能力边界诚实声明（L4-Sim）**：微信开发者工具官方文档化的 `cli.bat` 支持登录查询、打开项目、真 AppID 编译与预览上传，但不提供用于点击微信小游戏 WebGL `<canvas>` 按钮或抓取小游戏模拟器 Console 输出的 CLI 命令（且项目禁止引入未批准第三方自动化依赖或探测未文档化内部端口）。因此 **L4-CLI 编译/权限/打包为 PASS**，而 **L4-Sim 模拟器画面、Console 零报错与按钮点击结果**标记为 **待负责人直接目视已打开的开发者工具确认**，绝不虚构或跳过。

## 3. 真机存档与生命周期验收表（13 项，当前状态：READY_FOR_SCAN / NOT_RUN）

- **实时预览二维码**：`reports/integration/GATE-01/evidence/wechat-preview-qr.png`（2026-11-28 21:32:21 生成，微信预览码通常有效约 25–30 分钟；若过期可在已打开的开发者工具顶部一键点 **预览** 或 **真机调试** 重新出码）。
- **测试存档隔离保证**：实时生命周期写入 `${wx.env.USER_DATA_PATH}/idle_fishing_lifecycle_persist`；Page 2 `1. FS & 3-Slot Faults` 写入独立随机临时命名空间 `idle_fishing_spike_diag_<ts>_<rand>` 并在结束时清理。

| # | 验证项 | 实测方式区分 | 当前状态 | 真机实测结果（待扫码后回填） |
| --- | --- | --- | --- | --- |
| 1 | 首次初始化及正常首次保存 | 真实 `wx.getFileSystemManager()` + 真实 `wx.onHide` | **NOT_RUN** | 待测 |
| 2 | 连续保存及 `revision` 单调递增 | 真实微信文件写入 + 多次切后台 | **NOT_RUN** | 待测 |
| 3 | 实际微信文件读写、回读与三槽恢复 | 真实微信 FS + Page 2 `1. FS & 3-Slot Faults` | **NOT_RUN** | 待测 |
| 4 | 正常退出小游戏后冷重启恢复 | 真机右上角关闭后重进 | **NOT_RUN** | 待测 |
| 5 | 切换前后台（`wx.onHide` / `wx.onShow`） | 真机 Home / 多任务切换 | **NOT_RUN** | 待测 |
| 6 | 锁屏及解锁返回 | 真机物理锁屏 15s 后解锁 | **NOT_RUN** | 待测 |
| 7 | 强制退出（上划杀进程）后重启 | 真实强退（明确区分模拟强退与硬件断电） | **NOT_RUN** | 待测 |
| 8 | 正常离线推进 | 退出等待 60s 后重进 | **NOT_RUN** | 待测 |
| 9 | 系统时间回退及原会话截止保护 | 系统时间手动回拨 1 小时后切回/重进 | **NOT_RUN** | 待测 |
| 10 | 不重复产生金币或其他测试收益 | 多次切前后台/复进同一时间窗 | **NOT_RUN** | 待测 |
| 11 | 损坏槽及写入故障恢复 | 受控故障注入（`FaultInjectingFilePort` 叠加于真实 `WeChatFilePort`） | **NOT_RUN** | 待测 |
| 12 | 已确认版本不静默回退（R5-01） | Page 2 FS 套件含真实 `WeChatFilePort` 历史单调校验 | **NOT_RUN** | 待测 |
| 13 | 无法取得原待保存状态时不伪造默认恢复（R5-02） | 真实微信环境运行与恢复链路兼容性确认 | **NOT_RUN** | 待测 |

### 真机环境记录槽位（待回填）

- 设备型号 / 系统版本 / 微信版本 / 基础库版本：`TBD`
- 正式小游戏 AppID：`wxe5a726b21f022962`
- 真机截图与真机调试 Console 日志目录：`reports/integration/GATE-01/evidence/device/`（待补充）
