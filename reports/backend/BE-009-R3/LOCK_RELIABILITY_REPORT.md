# BE-009-R3 Worker 互斥与锁可靠性报告（R3-04 / BE009-R2-F07）

整改起点 `fde3bdb1d2d580ebccd2eb662dfe1c7aa7d6e95c`。本报告只依据实际运行证据，不将问题先行归因于 "Node Bug"。

## 1. 原始失败证据与运行参数

- 首次全量：R2 复审 `verify-be009` 首轮 115/116，`LIFE-T04` 两个 Worker 均返回 `COMMITTED`（同域双提交）。归档：`evidence/r3-r2-first-full-run-verify-be009.log`。
- 相同旧用例在 R1 隔离复跑曾出现 `COMMITTED/FAILED`；不同候选埋点在 R1、R2 各记录 4 次同锁回调重叠。归档：`evidence/r3-r2-worker-instrumented-r1.log`、`r3-r2-worker-instrumented-r2.log`、`r3-r2-worker-repeat-status.txt`。
- 直接调用 Node `worker_threads.locks.request` 的原生探针（锁名 `raw-node-lock-test`，两个 Worker，每轮 2ms 临界区，200 轮）在 R2 复审环境记录 **26 次独占回调重叠**。归档：`evidence/r3-r2-worker-raw-node.log`、源码 `evidence/r3-worker-raw-node.mjs`。
- 本轮在整改工作区以同一原生探针复测：`{"node":"v24.20.0","rounds":200,"overlaps":21}`（`evidence/r3-04-node-native-locks.log`）。运行环境：Windows 10.0.19045 x64、Node v24.20.0。
- 原测试参数：`new Worker(new URL(import.meta.url), { workerData: path })`；存储域 `cross-worker`；锁名 `idle-fishing:save:cross-worker`；并发时序为两个 Worker 各收到 `READY` 后的 `COMMIT` 消息（无启动屏障）。

## 2. 分层排查

1. **存档仓库完整事务锁覆盖**：`ThreeSlotSaveRepository.withLock` 包住 `load/commit/recover/beginEpoch/observe/clear` 的全部物理事务（扫描→事务标记→槽写入→历史确认→清标）。仓库层没有其他无锁写路径；锁缺失时所有入口返回 `LOCK_UNAVAILABLE`/冻结。
2. **SaveDomainLock 适配层**：`createWebSaveDomainLock` 将 `run(domain, task)` 映射为 `manager.request('idle-fishing:save:<domain>', {mode:'exclusive'}, cb)`，并拒绝未授予的锁。适配层本身不做重入或降级。
3. **Node 原生锁管理器的实际作用域与生命周期**：`worker_threads.locks` 在同一进程内跨 Worker 共享；但实测出现独占回调重叠（26/200、21/200），无法证明其满足 "至多一方进入临界区"。这不是仅超时/取消个例，而是重复出现的作用域内违反。
4. **Worker 是否共享预期管理器**：两 Worker 均使用同一 `workerData` 路径、同一全局 `locks` 对象；重叠发生时仍出现，排除 "未共享管理器" 解释。
5. **测试同步屏障与文件故障注入**：旧用例只依赖 `postMessage/once`，没有确定性屏障，无法稳定暴露重叠或双提交。本轮新增 SharedArrayBuffer 两方屏障、临界区活跃计数与重叠标记；另用故意无互斥的提供者验证检测器能够稳定识别重叠与双提交。
6. **原生锁是否违反独占保证**：是。在当前运行域（Windows / Node v24.20.0）实测违反；因此不得将该提供者当作可靠生产依赖。

## 3. 采用的锁与支持范围

- Node 同进程多 Worker 验收改用 **SharedArrayBuffer + Atomics** 验证锁（`tests/backend/be-009/worker-lock.ts`）：
  - `Atomics.compareExchange` 获取独占；`active` 计数检测重叠；`ready/go` 两方屏障保证确定性并发。
  - 覆盖完整仓库事务（锁注入仓库）。
- 支持矩阵：

| 运行域 | 状态 |
| --- | --- |
| 单进程（同目录多仓库实例） | 可靠（模块级目录尾锁；`LIFE-T04-INPROCESS`） |
| 同进程多 Worker（Atomics 提供者） | 可靠（20 轮双 Worker 竞争，每轮唯一 COMMITTED，重叠计数 0） |
| Node `worker_threads.locks` | **UNSUPPORTED**（21/200 重叠；不得用于生产） |
| 跨独立进程 | UNSUPPORTED / NOT_RUN（未提供并经 OS 验证的锁） |
| 真实浏览器多标签页 | NOT_RUN（Web Locks 适配存在，未做真实双标签验收） |
| 微信运行域 | UNSUPPORTED / NOT_RUN |

- 无锁或未知锁：仓库冻结，不开放写权；**不自动回退**到无锁或仅实例内队列；没有两个写入者同时 `COMMITTED` 的允许路径。

## 4. 测试

`tests/backend/be-009/cross-context.test.ts`（7 项）：

| 用例 | 内容 | 结果 |
| --- | --- | --- |
| LIFE-T04 | 两个真实 Worker，共享 Atomics 锁，20 轮同 revision 并发提交（确定性屏障） | 每轮 `COMMITTED/CONFLICT`，重叠计数 0，最终磁盘 revision 正确 |
| LIFE-T04-DETECT | 故意无互斥提供者，两方同时进入临界区 | 重叠标记稳定为 1（检测能力证明） |
| LIFE-T04-DOUBLE-COMMIT-DETECT | 故意无互斥 + 写路径屏障 | 检测器观测到双 COMMITTED 或重叠（双提交可识别） |
| LIFE-T04-INPROCESS | 同进程两仓库实例同目录并发提交 | 唯一 `COMMITTED`，另一 `CONFLICT` |
| LIFE-T04-HOLDER-EXIT | 持锁 Worker 被终止（不释放）；等待者 500ms 超时 | 等待者 `FROZEN`（LOCK_UNAVAILABLE），磁盘 revision 保持 1，无双提交 |
| LIFE-T04-DOMAIN-ISOLATION | 两个独立目录/域并发首次提交 | 两者均 `COMMITTED`，互不阻塞 |
| LIFE-T04-OLD-GENERATION | 退役世代写者提交旧状态 | `CONFLICT`，未打开新世代 |

既有并发/锁回归（同域双写、排队、旧世代、撤销、FROZEN 等）随 BE-009 全量通过（148/148）。

## 5. 未覆盖与结论

- 跨进程、真实浏览器多标签页、微信文件锁保持 NOT_RUN/UNSUPPORTED；正式平台装配必须注入经平台验证的锁提供者，否则仓库冻结。真实广告、真机与发行性能保持原门禁。
- BE009-R2-F07 关闭：失败的根本条件（无屏障、原生锁不可靠、测试无检测）均已处理；不再以重复运行成功覆盖偶发失败。
