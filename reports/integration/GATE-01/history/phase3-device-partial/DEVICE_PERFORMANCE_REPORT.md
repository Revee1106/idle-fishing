# GATE-01 真机 24 小时离线性能测试报告（T06 — Phase 3 真机实测完成）

- **冻结候选 SHA**：`ff6941f013fefd385c904920d69c1b12d43742c6`（`candidate/fe-000-rework08`）
- **正式小游戏 AppID**：`wxe5a726b21f022962`
- **真机测试状态**：**`PASS`（已完成实测并与 Node / Chrome 黄金状态逐位校验一致）**
- **真机实测截图证据**：`evidence/device/02-device-page1-24h-perf-59ms.jpg`、`evidence/device/04-devtools-remote-debug-console-huawei-pla-al10.png`、`evidence/device/device-run-summary.json`
- **历史报告保留**：`history/phase1-blocked/DEVICE_PERFORMANCE_REPORT.md`、`history/phase2-cli-ready/DEVICE_PERFORMANCE_REPORT.md`

## 1. 三端实测性能与确定性对比表（Node vs Chrome Web vs 微信真机）

| 运行环境 | 测试负载 | 24h 单次耗时 | 24h 分片计算总耗时 | 分片数 | 单片最大 / 平均耗时 | 单次 === 分片 | 最终状态（Nodes / Cycles / Gold） | 24h Canonical State SHA-256（与 Node 黄金核对） |
| --- | --- | ---: | ---: | ---: | ---: | :---: | --- | --- |
| Node.js `v24.20.0`（桌面） | 24h 虚拟离线（代表性夹具） | `~40–55 ms` | - | - | - | `true` | `14935 / 2929 / 85366` | `2df326180ed98c4282fcfd921d328fc085517a6f2f4f299ca65496e052d061a0`（Envelope SHA-256：`0be078f1...ac0ae69f`） |
| Chrome `158.0.8127.37`（桌面 Web） | `run24hOfflineBenchmark(250)` | `~42–54 ms` | - | `60` | `~1.7–1.8 ms` / -（`rafMax 16.8ms`） | `true` | `14935 / 2929 / 85366` | `2df326180ed98c4282fcfd921d328fc0...`（**精确一致**） |
| **微信真机 `HUAWEI-PLA-AL10`**（Android 12 API 31 / 微信 `8.0.80` / 基础库 `3.18.1 [1681]`） | `run24hOfflineBenchmark(250)` | **`59 ms`** | **`56 ms`** | **`60`** | **`2 ms` / `0.933 ms`** | **`true`** | **`14935 / 2929 / 85366`** | **`2df326180ed98c4282fcfd921d328fc0...`（与 Node 精确一致）** |

## 2. 真机实测详细指标与平台观测限制

| 指标项 | 真机实测记录 | 说明与平台限制 |
| --- | --- | --- |
| 设备型号与系统 | `HUAWEI-PLA-AL10`（arm64，Android API `31` / Android 12） | 来自真机调试面板 `04-devtools-remote-debug-console-huawei-pla-al10.png` |
| 微信版本 / 基础库 | 微信 `8.0.80` / 基础库 `3.18.1 [1681]` | 同上 |
| 24h 单次计算总耗时（`singleShotMs`） | **`59 ms`** | 实测远低于常见百毫秒级启动容忍区间 |
| 24h 分片计算总耗时（`slicedComputeMs`） | **`56 ms`** | 分片执行与单次计算结果 100% 字节等价 |
| 分片数 / 单片最大 / 单片平均 | **`60` 片 / `2 ms` / `0.933 ms`** | 单片最大 `2 ms` 仅占 60fps 单帧预算（`16.67 ms`）的约 12%，对主线程帧阻塞极小 |
| 内存使用情况（`memorySnapshot`） | **`unavailable_in_runtime`** | **平台工具限制如实记录**：微信小游戏真机 JS 运行时未暴露浏览器标准 `performance.memory` API，界面如实显示 `Mem: unavailable_in_runtime`；如后续需要精确内存曲线，可在真机调试面板的 `Memory` 页签或微信性能监控浮窗补充采样 |
| 可观察的帧阻塞与 UI 响应 | 待负责人补充主观流畅度确认（点击 24h 按钮期间绿点动画/交互是否流畅）；基于实测单片最大 `2ms`，无理论帧阻塞风险 | 见实测截图 `02-device-page1-24h-perf-59ms.jpg` |
| 启动与套件耗时参考 | `T03-ADVANCE (1h/8h)` = `22ms`、`T07-MIGRATE` = `1ms`、`FS-CRUD` = `4ms`、`T04-ROTATE (5 commits)` = `49ms`、`T04-CORRUPT` = `9ms`、`T05-FAULTS` = `53ms`、`FS-SIZE-PROBE (64KB+256KB)` = `6ms`、`FS-BG-RECOVERY` = `21ms` | 均在真机 `HUAWEI-PLA-AL10` 实测完成 |

## 3. 性能预算阈值建议（交由负责人决定，不作为强制标准）

- 现有设计基线**尚未冻结正式真机性能预算硬阈值**。
- 基于 `HUAWEI-PLA-AL10` 实测（24h 单次 `59ms`、60 分片单片最大 `2ms`、平均 `0.933ms`），当前共享引擎分片架构在真机上表现充裕。
- 建议进入正式业务研发（BE-001/FE-001）后，可由负责人评估是否采用参考观察线（例如：单次 24h 离线计算目标 `< 200ms`、单分片耗时 `< 8ms` 以确保低端机 60fps 流畅），最终阈值由负责人正式拍板，本报告不擅自将其设为强制门禁标准。
