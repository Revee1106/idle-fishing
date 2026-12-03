# BE-002 FINAL-02 微信开发者工具与真机操作指南（DEVICE_ACTIONS）

本文件列出解锁 **目标端 B（微信开发者工具）**、**目标端 C（Android 真机）** 与 **目标端 D（iOS 真机）** 所需的最小人工操作步骤。

## 1. 已备妥的同一来源小游戏构建包

- **构建包目录**：
  `E:\idle-fishing-frontend\apps\game-client\build\be002-project\build\be002-wechatgame`
- **构建 ID**：`be002-wechatgame-20261203025712`
- **包身份 SHA-256**：`d1da0eeaf9ebd0cb958899d5580b567ebf9ed0ebcceffa8ee133d6fe99debe20`
- **静态审计结果**：`14/14 PASS`（[wechat-build-audit.json](evidence/wechat-devtools/wechat-build-audit.json)），原生 `BigInt` 完整保留、无 polyfill、无历史 `spike` 残留。
- **如需在任意时刻无缓存重建**：
  ```powershell
  Set-Location E:\idle-fishing-frontend
  node apps/game-client/scripts/build-be002-cocos.mjs wechatgame --log=reports/frontend/BE-002-FINAL/evidence/wechat-devtools/build-wechatgame.log --manifest=reports/frontend/BE-002-FINAL/evidence/wechat-devtools/build-identity.json
  node tests/frontend/be-002-final/audit-be002-wechat-build.mjs apps/game-client/build/be002-project/build/be002-wechatgame reports/frontend/BE-002-FINAL/evidence/wechat-devtools/wechat-build-audit.json
  ```

---

## 2. 目标端 B：微信开发者工具实测步骤

1. 打开本机微信开发者工具（`E:\Program Files (x86)\Tencent\微信web开发者工具\微信开发者工具.exe`，`Stable v2.01.2510280`）并登录微信开发者账号。
2. （可选，如需允许 AI 后续通过 CLI 自动拉起）进入 `设置 -> 安全设置 -> 服务端口`，切换为 **开启**。
3. 选择 **导入项目**：
   - **项目目录**：`E:\idle-fishing-frontend\apps\game-client\build\be002-project\build\be002-wechatgame`
   - **AppID**：若仅测开发者工具模拟器可使用 `touristappid`（或直接填测试号 AppID 以便下一步真机预览，确保与真机同源）
   - 在右侧 **详情 -> 本地设置** 中确认调试基础库版本并记录（不要勾选会降级/破坏原生 BigInt 的不必要插件；保留 Cocos 生成的 `enhance: true`）。
4. 观察启动日志与画面：
   - 确认顶部显示 `Host: WECHAT_DEVTOOLS`、`FINAL-01 SHA: b820d85c...`、`BigInt=true`、`DataView=true`、校准后的 `Timer` 信息。
   - **若出现 BigInt 解析/编译/加载报错**：不要降级或改核心代码，直接保存完整控制台错误日志与截图！
5. 依次点击画面按钮：
   - 点击 **`1. Run Correctness`**，等待状态变为 `CORRECTNESS_DONE`（会自动写入 `${USER_DATA_PATH}/be002_acceptance/target-raw.json` 并校验回读长度）。
   - 点击 **`3. Run 24h Env Perf`**，等待状态变为 `PERFORMANCE_DONE`（会自动写入 `${USER_DATA_PATH}/be002_acceptance/environment-performance.json` 并校验回读长度）。
   - 截取界面与控制台截图（保存至导出目录）。
6. 取出完整原始 JSON 文件（两种方式任选其一）：
   - **方式 A（直接从本地文件系统目录拷贝，推荐）**：
     在微信开发者工具控制台确认日志输出的 `Saved & verified http://usr/be002_acceptance/...`，或在 Windows 目录中搜索最新生成的 `be002_acceptance` 目录：
     ```powershell
     Get-ChildItem "$env:LOCALAPPDATA\微信开发者工具\User Data" -Recurse -Directory -Filter "be002_acceptance" -ErrorAction SilentlyContinue | Select-Object FullName, LastWriteTime
     ```
     该目录内包含完整未截断的 `target-raw.json`、`environment-performance.json`、`runtime-metadata.json`（及如有错误时的 `error-log.json`）。
   - **方式 B（控制台分段导出兜底）**：点击 **`6. Console Chunk Dump`**，将完整控制台文本保存为 `console-dump.log`。
7. 执行一键归档与官方/补充精确比较：
   ```powershell
   Set-Location E:\idle-fishing-frontend
   node tests/frontend/be-002-final/collect-target-evidence.mjs wechat-devtools "<导出目录路径>"
   ```

---

## 3. 目标端 C（Android 真机）与 目标端 D（iOS 真机）实测步骤

> 注意：禁止使用微信开发者工具模拟器、桌面 Safari 或浏览器设备模拟代替真机。若当前无可用真机（例如无 iOS 设备），保持 `NOT_RUN` 并在回复中说明。若使用 HarmonyOS 设备，请如实记录真实系统及运行方式，不自动等同于所有 Android 运行时。

1. 在微信开发者工具中将上述**同一构建包**（`be002-wechatgame`）配置有效的微信小游戏测试 AppID（若 `touristappid` 不支持真机预览），点击顶部 **预览** 生成二维码。
2. 分别使用真实 **Android 手机微信** / **iPhone 或 iPad 微信** 扫码进入专项验收界面。
3. 在真机画面上确认顶部元数据（设备型号、系统版本、微信版本、基础库版本、`BigInt`、`DataView`、单调时钟校准值）并截屏留存。
4. 依次点击：
   - **`1. Run Correctness`** -> 等待 `CORRECTNESS_DONE` -> 点击 **`2. Export target-raw.json`**（在真机上会调用 `wx.shareFileMessage`，直接发给微信“文件传输助手”即可无损拿到完整 UTF-8 JSON！）。
   - **`3. Run 24h Env Perf`** -> 等待 `PERFORMANCE_DONE` -> 点击 **`4. Export env-perf.json`** -> 发送至“文件传输助手”。
   - 点击 **`5. Export Metadata/Errors`** -> 将 `runtime-metadata.json`（及如有错误时的 `error-log.json`）发送至“文件传输助手”。
   - 截屏留存最终界面状态。
5. 将收到的文件分别放入本地临时目录（如 `D:\be002-android\`、`D:\be002-ios\`）后通知我，或直接运行：
   ```powershell
   Set-Location E:\idle-fishing-frontend
   node tests/frontend/be-002-final/collect-target-evidence.mjs android "<android导出目录>"
   node tests/frontend/be-002-final/collect-target-evidence.mjs ios "<ios导出目录>"
   ```
   脚本将自动执行官方冻结后端比较器（`run-node.mjs compare`）与补充跨端全状态比较，生成 `target-gates.json`、`supplementary-comparison.json`、`official-compare.log` 和 `evidence-sha256.txt`。
