# FE-003 微信小游戏平台阻断与专项登记（WeChat Platform Blockers & FE-003-WX-SPIKE）

- **依据决议**：`DEC-03`、`DEC-05`、`DEC-08`、`§2.1`、`§2.4`
- **当前状态**：`L4 PASS（受控 mock）/ L5 NOT_RUN / L6 NOT_RUN / 正式微信运行态阻断（PRODUCTION_UNBOUND）`

---

## 1. 本轮已完成范围（不得超宣称）

1. **文件存储适配（[`WeChatFsFilePort.ts`](../../../apps/game-client/assets/scripts/platform/WeChatFsFilePort.ts)）**：
   - 基于 `wx.env.USER_DATA_PATH + '/idle_fishing_prod_v1/' + sanitizeRelativeStoragePath(relPath)` 适配 `wx.getFileSystemManager()`。
   - 构造器零创建目录、零探针写入；缺失文件正确映射 `ENOENT -> null`；目录读取、路径穿越阻断、权限/I/O/配额异常抛出已在受控 Node mock 下完成 L4 校验（[`08-fe003-node.log`](evidence/08-fe003-node.log)）。
2. **微信分包打包审计**：
   - `wechatgame` 目标经 Cocos Creator 3.8.8 真实编译（`37` 文件、`2,550,129` 字节）并通过正式包隔离审计（[`14-verify-wechat-build.log`](evidence/14-verify-wechat-build.log)、[`19-isolation-audit-final.log`](evidence/19-isolation-audit-final.log)）。

---

## 2. 当前明确阻断项（实事求是保持 fail-closed）

[`FormalGameBootEntry.ts`](../../../apps/game-client/assets/scripts/bootstrap/FormalGameBootEntry.ts) 在识别微信环境（`WECHAT_DEVICE` / `WECHAT_DEVTOOLS` / `WECHAT_MOCK`）时，严格附加阻断并保持 `PRODUCTION_UNBOUND`：

1. **缺失经验证的正式 `SaveDomainLock`（`WECHAT_RELIABLE_LOCK_UNSUPPORTED (FE-003-WX-SPIKE)`）**：
   - 微信宿主缺乏等价于 Web Locks API 的浏览器原生跨实例排他异步锁。
   - 严格遵循 `DEC-03`：本轮**零妥协**使用单实例内存锁、未经验证的单实例假设或自动失效文件租约，直接传入 `lock: null` fail-closed 阻断正式激活。
2. **微信单调时钟单位未真机验证（`WECHAT_CLOCK_UNIT_UNVERIFIED (ISS-003)`）**：
   - 微信不同基础库与机型下 `wx.getPerformance().now()` 曾存在微秒/毫秒历史差异，未经 L6 真机实测确认单位与单调性前禁止直接用于正式持久化高水位校验。
3. **微信身份生成真机加密能力未验证**：
   - 微信运行时全局 `crypto.getRandomValues` 在开发者工具、iOS 与 Android 真机（含小游戏 JSC / V8 worker 环境）是否一致存在需在 L5/L6 核验；若缺失，`RuntimeIdentityProvider.isSupported()` 将如实返回 `false` 并触发 `IDENTITY_PROVIDER_MISSING`。
4. **L5 / L6 未执行**：
   - 微信开发者工具运行态（L5）及 Android/iOS 真机真运行（L6）明确标为 `NOT_RUN`。
5. **外部正式内容配置未交付（`ISS-005`）**：
   - 正式数值与内容包未交付前，即使本地平台能力就绪也保持 `PRODUCTION_UNBOUND`。

---

## 3. 独立研究专项登记：`FE-003-WX-SPIKE`

- **专项编号**：`FE-003-WX-SPIKE`（独立专项，**不属于 FE-003 代码授权范围**，且不得拖延到 `IF-012` 才启动）。
- **必须验证的技术问题**：
  1. 微信小游戏在单设备单进程生命周期、冷重启/热重进、子域或后台保活窗口切换时，微信官方宿主 API 能否保证严格互斥执行与零残余写竞态；若存在并发实例/worker 访问 `USER_DATA_PATH`，需验证是否存在安全可靠的平台持久化锁方案或是否须由微信单进程宿主边界正式确认并立项评审。
  2. 实测 Android & iOS 微信真机上 `wx.getPerformance().now()` 实际返回单位与回拨行为（关闭 `ISS-003`）。
  3. 实测 Android & iOS 微信真机下 `wx.getFileSystemManager()` 原子覆盖语义、配额触发行为、`wx.onShow`/`wx.onHide` 后台清理与 `crypto` 能力可用性。
  4. L5（微信开发者工具）+ L6（真机）真包回归验收报告。
