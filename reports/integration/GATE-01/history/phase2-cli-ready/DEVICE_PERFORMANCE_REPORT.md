# GATE-01 真机 24 小时离线性能测试报告（T06）

- **冻结候选 SHA**：`ff6941f013fefd385c904920d69c1b12d43742c6`（`candidate/fe-000-rework08`）
- **正式小游戏 AppID / 预览入口**：`wxe5a726b21f022962`（CLI 预览包已生成，实时扫码入口见 `evidence/wechat-preview-qr.png`，或在已打开的开发者工具中点击“真机调试”）
- **真机测试状态**：**`READY_FOR_SCAN / NOT_RUN`**（尚未在真实手机微信小游戏环境执行）
- **测试夹具来源**：冻结候选既有代表性压力夹具（Page 1 `2. Run 24h Offline Perf` 调用 `run24hOfflineBenchmark(250)`，无需真实等待 24 小时，未新增正式玩法内容）

## 1. 已有非真机参考基线（不可替代真机结论）

以下为 REWORK-08 与 Astra FINAL 在本机桌面环境取得的可信独立实测参考数据，仅用于后续真机比对与黄金哈希核验，**不作为真机 T06 通过依据**：

| 运行环境 | 测试负载 | 24h 单次总耗时 | 分片计算策略 | 单片最大耗时 | 帧观测（`rafMax`） | 单次 === 分片 | 最终黄金 Envelope SHA-256 | 证据来源 |
| --- | --- | ---: | --- | ---: | ---: | :---: | --- | --- |
| Node.js `v24.20.0`（桌面） | 24h 虚拟离线推进（代表性夹具） | `~40–55 ms` | `npm run test:perf` 5/5 | - | N/A | PASS | `0be078f13066528fa78973822193d3d156e0777e28c00460448af686ac0ae69f` | REWORK-08 / Astra FINAL |
| Chrome `158.0.8127.37`（桌面 Web，双 Profile） | 24h 虚拟离线推进（`run24hOfflineBenchmark(250)`） | `~42–54 ms` | `60` 分片 | `~1.7–1.8 ms` | `16.8 ms` | `true` | `0be078f13066528fa78973822193d3d156e0777e28c00460448af686ac0ae69f` | REWORK-08 / Astra FINAL（40/40 × 2） |
| **微信真机（移动端）** | 同上（Page 1 `2. Run 24h Offline Perf`） | **NOT_RUN** | **NOT_RUN** | **NOT_RUN** | **NOT_RUN** | **NOT_RUN** | **待实测核对与上表一致** | 待真机执行补齐 |

## 2. 真机待采集指标模板（解阻后实测回填）

| 指标项 | 真机实测值（待回填） | 采集途径与平台限制说明 |
| --- | --- | --- |
| 设备型号 / 芯片 | `TBD` | 手机系统设置 |
| 操作系统版本 | `TBD` | iOS / Android 版本号 |
| 微信客户端版本 / 基础库版本 | `TBD` | 微信“关于微信”与 vConsole / 开发者工具真机调试面板 |
| 实际测试负载 | `24h 虚拟离线推进，分片步长 250 节点（run24hOfflineBenchmark(250)）` | 与 Web / Node 同一冻结夹具 |
| 24h 单次计算总耗时（`singleShotMs`） | `TBD ms` | Page 1 `SharedDataCard` 界面直接显示 |
| 分片总计算耗时（`slicedComputeMs`） | `TBD ms` | Page 1 `SharedDataCard` 界面直接显示 |
| 分片数量（`sliceCount`） | `TBD` | Page 1 界面直接显示 |
| 单片最大耗时（`maxSliceMs`）/ 平均耗时（`avgSliceMs`） | `TBD ms / TBD ms` | Page 1 界面直接显示 |
| 可观察的帧阻塞 / 绿点 Tween 动画是否卡顿 | `TBD` | 点击 `2. Run 24h Offline Perf` 期间肉眼观察右上角绿色脉动点（`TweenPulseDot`）及微信真机调试性能面板 FPS |
| 内存使用情况（`memorySnapshot` / 微信性能监控） | `TBD` | 界面 `Mem:` 字段；若微信真机 JS 引擎不暴露 `performance.memory`，记录该平台限制，并以微信“性能监控”浮窗内存数值或真机调试面板内存曲线作为替代观察证据 |
| UI 响应情况 | `TBD` | 计算期间与完成后点击弹窗/滚动列表/切页是否顺畅无冻结 |
| 最终状态及黄金结果一致性（`Single === Sliced` & `SHA-256`） | `TBD`（需核对 `Single === Sliced: true` 且 SHA-256 前缀与黄金哈希一致） | Page 1 界面及 `3. Open Detail Modal` 展示 |
| 可观察的启动加载与存档恢复耗时 | `TBD ms` | 冷启动进入 Boot 场景首屏渲染耗时及 `FS & 3-Slot Faults` / `Load Subpackage` 耗时 |

## 3. 关于真机性能预算阈值的说明

- 现有设计基线**尚未冻结正式真机性能预算硬阈值**。
- 本阶段不擅自将桌面参考值或个人建议值设为强制验收红线；待真机实测数据采集完成后，将客观汇总实测表现与风险建议（例如分片步长调优建议），交由项目负责人正式拍板后续阶段的性能预算标准。
