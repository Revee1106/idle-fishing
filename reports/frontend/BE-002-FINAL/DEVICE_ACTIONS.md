# BE-002 FINAL-02 目标端设备执行状态与补测指南（DEVICE_ACTIONS）

## 1. 当前设备执行状态

| 目标端 | 状态 | 实际执行摘要 |
|---|---|---|
| 目标端 A：Cocos Web | **已完成** | Chrome `158.0.8127.37` / V8 `15.8.62.31`，官方 `PASS`（退出码 `0`），补充全状态 `EXACT_MATCH` |
| 目标端 B：微信开发者工具 | **已完成** | `Stable 2.01.2510280` / 基础库 `3.18.1` / AppID `wxe5a726b21f022962`，官方 `REVIEW_REQUIRED`（退出码 `2`，4 条非线性 `Math.pow` 差异），补充全状态 `EXACT_MATCH` |
| 目标端 C：Android / HarmonyOS 真机 | **已完成** | `HUAWEI PLA-AL10`（HarmonyOS `4.3.0` / Android 12 兼容层 / `arm64-v8a` / 微信 `8.0.80` / 基础库 `3.18.2`），官方 `REVIEW_REQUIRED`（退出码 `2`，1 条非线性 `Math.pow` 差异 `CR_SMP_049`），补充全状态 `EXACT_MATCH` |
| 目标端 D：iOS 真机 | **`NOT_RUN`** | 当前无可用物理 iPhone / iPad，严禁使用桌面 Safari 或模拟器替代 |

---

## 2. 后续如补齐 iOS 真机（或原生 Android 机型）的可复现步骤

1. 在 `E:\idle-fishing-frontend` 启动一次性本地接收器（需手机与电脑处于同一局域网或热点）：
   ```powershell
   node tests/frontend/be-002-final/receive-device-evidence.mjs --host=0.0.0.0 --port=18902 --out=apps/game-client/build/be002-project/ios-received
   ```
2. 构建隔离小游戏包并生成预览二维码（替换 `<LAN-IP>` 为本机局域网 IP）：
   ```powershell
   node apps/game-client/scripts/build-be002-cocos.mjs wechatgame --out-name=be002-wechatgame-ios --collector-url=http://<LAN-IP>:18902
   ```
   将生成包 `project.config.json` 中 `appid` 改为授权测试 AppID（`wxe5a726b21f022962`）、`setting.urlCheck` 设为 `false`，运行 `audit-be002-wechat-build.mjs` 验证 `14/14 PASS` 后通过 `cli.bat preview` 生成二维码。
3. 在真实 iPhone / iPad 微信中扫码进入，点击右上角 **`... → 打开调试`**，依次点击 **`1. Run Correctness`** → **`3. Run 24h Env Perf`** → **`5. Copy ALL / Meta JSON`** 上传完整 UTF-8 JSON。
4. 运行官方与补充精确比较并归档：
   ```powershell
   node tests/frontend/be-002-final/collect-target-evidence.mjs ios apps/game-client/build/be002-project/ios-received
   ```
