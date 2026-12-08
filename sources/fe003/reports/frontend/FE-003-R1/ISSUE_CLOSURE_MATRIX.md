# FE-003-R1 问题闭环矩阵（Issue Closure Matrix）

## 1. 主问题与核查项闭环

| 问题/补强编号 | 原状态/定性 | 原候选 `5c82bab6` 红线复现 | R1 整改与验证证据 | 当前状态 |
| --- | --- | --- | --- | --- |
| **R1-01 (`FE003-PRECHECK-01`)** | 未证明实际同步产物必来自冻结 `BE-009` | [`evidence/01-red-baseline-5c82bab6.json`](evidence/01-red-baseline-5c82bab6.json)：无 `--build` 时接受伪造 `STALE_BE008_FAKE` 并写入 `runtime-dist`；存在 `.d.mts` 时 `prepare-cc-declarations.mjs` 直接跳过同步（`provenanceCreated: false`） | `sync-be009-runtime.mjs` 引入 `inputDigestSha256`、`fe003-trusted-build-cache.json`、1:1 `.d.mts`/`.mjs` 及 `.d.ts`/`.js` 配对检查、`--strict-cache` 校验与失败清理；`build-cocos.mjs` 传 `--build`；`prepare-cc-declarations.mjs` 永不跳过同步；`audit-build-isolation.mjs` 核验清单与 `runtime-dist` SHA-256；8 项独立克隆用例 **7/7 it (8/8 scenarios) PASS** | **CLOSED** |
| **R1-02 (`FE003-PRECHECK-02`)** | `read` 混淆缺失与 `null`、`probeAvailability` 副作用说明失真 | [`evidence/01-red-baseline-5c82bab6.json`](evidence/01-red-baseline-5c82bab6.json)：`read` 对库内存在的 `null`/`undefined` 返回 `null`；`probeAvailability()` 在 Chrome 实际创建了 `idle_fishing_probe_red_5c82` | `WebIndexedDbFilePort.read` 同事务 `store.count(key)` + `store.get(key)` 对非字符串既存键值抛 `PlatformFileIoError('READ_TYPE_ERROR', ...)`；`openIdb` 清理 `onblocked`/abort 后迟到 `onsuccess` 连接；`probeAvailability` 默认 `NO_CREATE` 零建库零写、`VERIFY_READ_WRITE` 限隔离探针库；真实 Chrome 验证 9 场景 + 进入 `BE-009` 触发 `FROZEN(IO_UNAVAILABLE/PARTIAL_IO_UNAVAILABLE)` | **CLOSED** |
| **R1-03 (`FE003-PRECHECK-03`)** | 域映射防别名不足、路径静默规范化、`WeChatFsFilePort` 吞宽泛 `not found` | [`evidence/01-red-baseline-5c82bab6.json`](evidence/01-red-baseline-5c82bab6.json)：`sanitizeRelativeStoragePath` 静默转换空格/双斜杠/尾斜杠；`WebIndexedDbFilePort` `'foo'` 列出 `'bar/save_slot_0.json'` 且 `'  foo  '` 修剪成 `'foo'`；`WeChatFsFilePort` 吞掉 `'filesystem service not found'` 与 `'device does not exist'` | 新增 `sanitizeStorageDomain`，`sanitizeRelativeStoragePath`/`sanitizeRelativeListDir` 拒绝空白、斜杠、`.`、`..` 无静默改写；`ProductionRuntimeAssembly` 对合法类型但非法格式域报 `STORAGE_DOMAIN_INVALID`；`WeChatFsFilePort` 仅映射 `ENOENT`/`no such file or directory`；Chrome 双域真锁隔离 + Node 模拟全过 | **CLOSED**（微信限 Node 模拟） |
| **R1-04（P13-4/5 真实在途关闭）** | 原用例仅注入失败后另外持锁关页 | — | [`verify-fe003-r1-chrome.mjs`](../../../tests/frontend/fe-003-r1/verify-fe003-r1-chrome.mjs) 在真实 Chrome 双标签 + `ThreeSlotSaveRepository` + `navigator.locks` 下实测 `PAUSE_BEFORE save_slot_1.json`、`PAUSE_BEFORE save_history_meta.json`、`PAUSE_BEFORE save_tx_state.json remove` 3 种持锁关页，Tab B 自动获锁并经 `recoverStandard` 闭环恢复且零重复扣款 | **CLOSED** |
| **R1-05（销毁生命周期证据）** | 仅覆盖基础 P15 与 `RecoveryOwner` | — | [`r1-05-destroy-lifecycle.test.ts`](../../../tests/frontend/fe-003-r1/r1-05-destroy-lifecycle.test.ts) 实测 8 个时序点，比较真实磁盘文件快照、验证 `CANCELLED_DESTROYED` / `COMPLETED_AFTER_DESTROY` / 普通 `initialize` 与 `commit` 收尾、阻止迟到更新与旧 UI、同域新实例接管 | **CLOSED** |
| **R1-06 (`FE003-OBS-03`)** | 原独立 worktree 共用 node_modules Junction | 原独立核查目录未脱离 BE-009 workspace Junction | [`run-r1-06-historical-control.mjs`](../../../tests/frontend/fe-003-r1/run-r1-06-historical-control.mjs) 创建独立临时克隆 `66b70242` 并 `npm ci`，验证 `contracts` 严格解析于临时克隆内部、`containsBe009=false`；分别运行并保存 A（`BE-008`）与 B（`BE-009`）全部 7 个 `FE-002-FINAL` 原生审查探针（32、33、9 项重放、20/100 轮、1200/3000 边界等） | **CLOSED** |

## 2. 开发观察项处置结论

| 观察项 | 处置决定 | 本轮核实情况 |
| --- | --- | --- |
| **FE003-OBS-01** | **接受** | 保持不可变命令信封与 `expectedRevision` 校验；版本推进后恢复重放合法返回 `STALE_REVISION`，不替历史命令自动改写期望版本 |
| **FE003-OBS-02** | **记录为 BE-009 设计行为** | 已在 `R1-04` 3 个真实持锁异常关页场景（`evidence/chrome/fe003-r1-chrome-report.json`）完整记录 Tab B `initialize() + recoverStandard()` 触发合成离线会话关闭与恢复引起的 `stateRevision` 与物理 `revision` 单调推进实测数据 |
| **FE003-OBS-03** | **R1-06 闭环关闭** | 见 [`HISTORICAL_CONTROL_REPORT.md`](HISTORICAL_CONTROL_REPORT.md) 与 [`evidence/r1-06-historical-control-report.json`](evidence/r1-06-historical-control-report.json) |
