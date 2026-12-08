# INDEPENDENT_PROBE_REPORT（阶段 D：六项观察的独立验证）

本报告只记录**本人自建**探针的结果（`probes/` 目录，未复用候选断言、未修改候选源码）。被测代码由本人用 `tsc` 按候选 `tests/frontend/fe-003-r1/tsconfig.json` 编译到 `evidence/compiled/`（不写入候选仓库），Chrome 探针使用自建 CDP harness + 每次独立临时 profile。

| 观察 | 主题 | 断言 | 结果 | 证据 |
|---|---|---|---|---|
| OBS-01 | 真实 `deleteDatabase` 被真实第二连接阻塞 | 11 | **11/11 PASS** | `evidence/obs01/obs01-real-blocked-delete.json` |
| OBS-02 | 双真实标签页同名探针并发（事件栅栏） | 15 | **15/15 PASS** | `evidence/obs02/obs02-two-tab.json` |
| OBS-03 | `NO_CREATE` 八类敌意条件零副作用 | 15 | **15/15 PASS** | `evidence/obs03/obs03-no-create.json` |
| OBS-04 | 最终构建产物 provenance | 13 | **13/13 PASS**（含 2 项"已记录缺口"断言） | `evidence/obs04/obs04-artifact-provenance.json` |
| OBS-05 | 生命周期组合（真实装配 + 可控事务窗口 + 物理存档断言） | 18 | **18/18 PASS** | `evidence/obs05/obs05-lifecycle.json` |
| OBS-06 | 历史负向候选（只读） | 10 | **10/10 PASS** | `evidence/obs06/obs06-historical-negative.json` |

---

## OBS-01 真实阻塞删除

脚本：`probes/obs01-real-blocked-delete.mjs`（Chromium IndexedDB，单临时 profile）

设计要点：
1. 打桩 `indexedDB.deleteDatabase`：对探针目标名，**先**真实 `open(name,1)` 建立第二连接，连接就绪**后**才调用真实 `deleteDatabase`，并把真实请求的事件转发给被测端口；
2. 用 `instanceof IDBOpenDBRequest` 区分"真实请求"与注入的假对象；用 `event.isTrusted` 区分"浏览器派发"与"脚本合成"；
3. 释放阻塞连接（700ms 后关闭），观察真实删除的迟到完成。

实测关键值：

| 指标 | 值 | 含义 |
|---|---|---|
| `blockerOpenedBeforeDelete` | 1 | 删除请求发出时阻塞连接确已建立 |
| `realDeleteRequestInstances` | 1 | 被观察对象是真实 `IDBOpenDBRequest` |
| `realBlockedEvents` / `blockedEventTrusted` | ≥1 / `[true]` | 真实 `blocked` 事件 |
| 阻塞态报告 | `BLOCKED`、`cleanupSucceeded=false`、`available=false`、`createdDatabase=true`、`wroteData=true` | 不把阻塞当成功 |
| 阻塞态探针库 | 仍存在（`blockedWhileBlocked=true`） | 未伪报"已删除" |
| 释放后 | 库最终被删除，但 `reportAUnchanged=true` | 迟到完成不改变结果 |
| 对照（注入 synthetic blocked） | `cleanupStatus=BLOCKED` 且**留下真实残留库** | 注入与真实阻塞在副作用上可区分 |
| 业务库 | 三个库（S0 / FE-003 dev / prod）store+键值快照不变 | 无关库未被触碰 |

## OBS-02 双标签页同名并发

脚本：`probes/obs02-two-tab-concurrency.mjs`（`Target.createTarget` 建两个真实页面，同一 profile；`BroadcastChannel` 事件栅栏）

关键设计：把真实 `deleteDatabase` **延迟**到"对端探针已结算"（`peer-finished` 事件）后再发出，使 `enumerate → open` 竞争窗口确定化；栅栏消息在发送端本地回显（BroadcastChannel 不回显给发送者）。

| 阶段 | 结果 |
|---|---|
| 1 同名并发 | 恰好 1 个 `createdDatabase=true` 且 `DELETED`；另 1 个 `createdDatabase=false`、`SKIPPED_NOT_OWNED`、`wroteData=false`、`cleanupSucceeded=false`；共享名最终消失 |
| 2 默认唯一名并发 | 两页均 `available=true` + `DELETED`，名字不同，无残留 |
| 3 清理在途时同名调用 | 所有者 `DELETED` 且真实删除被调用 1 次；对端 `SKIPPED_NOT_OWNED` 拒绝、零触碰；最终无残留 |
| 数据隔离 | 两页业务库快照前后一致，三哨兵值不变 |
| 清理隔离 | 结束时无任何 `__idle_fishing_idb_probe__*` 残留 |

## OBS-03 `NO_CREATE` 零副作用

脚本：`probes/obs03-no-create-conditions.mjs`。快照使用"打开即 abort 升级事务"的 create-free 检查器，避免检查动作本身建库。

覆盖与结果见 `FILE_PORT_AND_STORAGE_REVIEW.md` §5 表格；要点：

- (a) 缺失目标不建库；(b) 既有目标不写；(c) 枚举谎报缺失（状态在 enumerate→open 间变化）时零动作；(d) 枚举谎报存在但实际缺失时 `available=false` 且仍不建库；(e) 版本不匹配（v3 vs v1）`available=false, accessible=false` 且 v3 数据不变；(f) 真实 blocked open（真实第二连接持有 v1，强制 v2）`available=false` 且释放后版本仍为 1；(g1) 额外 store 不被触碰；(g2) 缺 `files` store 时**不创建** store；(h) `indexedDB.databases()` 不可用时 `databaseExists:'UNKNOWN'`、`accessible:'UNKNOWN_WITHOUT_CREATE'` 且零副作用。

## OBS-04 构建产物 provenance

脚本：`probes/obs04-artifact-provenance.ps1`

| 子项 | 实测 |
|---|---|
| A 合法重建状态 | `provenanceSource=VERIFIED_TRUSTED_BUILD_CACHE`、160/80、`combined=3353d7f4…`、`contracts=…`、`node=v24.20.0`、`ts=5.9.3`、`tsc.js` 哈希非空、cache 与 provenance 输入摘要一致 |
| B0 纯净拷贝审计 | exit 0（对照基线） |
| B1 移除正式符号 `ThreeSlotSaveRepository` | 审计 **exit≠0**，`formal_required_production_symbols_present` FAIL ⇒ 符号缺失可检测 |
| B2 保留全部符号、改写内嵌运行时 payload（`save_slot_`→`save_slotX_`） | 审计 **exit 0**（未检测）⇒ **已记录缺口**：产物内嵌运行时字节未与冻结指纹绑定 |
| B3 上述篡改下 `--strict-cache` | exit 0 ⇒ **已记录缺口**：provenance 不覆盖构建产物 |
| C 错误源码（独立克隆 + 独立 `npm ci`，在 `packages/game-application/src/index.ts` 追加导出后 `sync --build`） | **exit≠0**，且 `runtime-dist`/provenance/cache 全部被清理 ⇒ fail-closed |
| D 恢复源码后重建 | exit 0，`combinedManifestSha256` 回到基线值；真实仓库再审计 + `--strict-cache` 均 exit 0 |

**解读**：缺口 B2/B3 说明"当前指纹正确"不能证明"历史构建产物正确"。缓解：`build-cocos.mjs` 每次构建前 `rmSync(outDir)` 且强制 `sync --build`，因此正式构建目录里不存在"上轮旧产物"；但若有人手工替换 `build/` 内文件，provenance 与审计都不会发现（只有符号/标记/必需文件级检查）。建议后续在打包阶段把 runtime-dist 的 `combinedManifestSha256` 与内嵌模块清单哈希写入产物并在审计中比对。

## OBS-05 生命周期组合

脚本：`probes/obs05-lifecycle.mjs`（真实 `assembleProductionApplication` + 真实 `ThreeSlotSaveRepository` + 文件系统 FilePort + 可控暂停/闸门锁）

| 场景 | 实测 |
|---|---|
| S1 destroy 在等锁期间 | `CANCELLED_DESTROYED`、`mutationStarted=false`、0 写/删、磁盘一致、0 迟到通知 |
| S2 scan 后写前真实 `ctrl.destroy()` | `CANCELLED_DESTROYED`、`mutationStarted=false`、0 写/删、快照一致、`destroyed` 投影正确、0 迟到通知；同域新实例可初始化/恢复 |
| S3 首次 mutation 后 destroy | `COMPLETED_AFTER_DESTROY`、`mutationStarted=true`、`result.kind=VALID`、`save_tx_state.json` 已清、0 迟到通知、新实例 `READY` |
| S4 旧 retry 身份 | 旧句柄：已销毁控制器 → `NOT_RUNNING:SHELL_DESTROYED`；新控制器 → `INVALID_ARGUMENT:UNTRUSTED_OR_UNKNOWN_RETRY_CONTEXT`（后端写入 0）；新控制器无 pending → `NO_PENDING_RETRY_COMMAND` |
| S4 后续正常 BUY | 新实例恢复后 `gold=290`（在途命令恰好一次），再 BUY → `280`，第三实例从磁盘读 `280` |
| S5 新世代 | 删除 + 新游戏后 `generation 1→3`、`epoch` 变更；旧句柄 → `STALE_COMMAND:RETRY_CONTEXT_REVOKED`，写入 0 |
| S6 destroy 后隔离 | 全部入口被拒、0 写/删、磁盘一致、0 迟到通知 |

## OBS-06 历史负向候选

脚本：`probes/obs06-historical-negative-candidate.mjs`（只读；未运行恢复脚本）

- 归档 HEAD = `1d7e7e89…`（与候选不同；是候选的祖先）、产物 36/41 存在；
- 当前审计对归档 build-root **exit 1 / FAIL**；
- 失败项为 `formal_zero_dev_modules_registered`、`formal_zero_dev_markers_in_artifacts`、`formal_required_production_symbols_present`、`formal_web_zero_spike_assets`；`build_dir_exists` 为 PASS；
- 断言 `failure_is_not_missing_directory`、`failure_is_not_provenance_or_cache_based` 通过 ⇒ **FAIL 确由禁止内容触发**。

## 探针工程说明

- 全部探针位于输出目录 `probes/`，不写入候选仓库；`evidence/compiled/` 为本人编译产物（17 个 `.js`，含 `runtime-dist` 拷贝）。
- Chrome 探针每次 `mkdtempSync` 独立 profile（`TMP/TEMP` 指向 `evidence/chrome-temp`），未使用真实浏览器 profile；运行结束删除 profile（删除失败时重试 5 次）。
- 探针自身的若干次失败均为**探针缺陷**（栅栏本地回显缺失、快照枚举被自身打桩影响、断言字段笔误），已修正后重跑至全绿；修正过程与最终结果均在 `evidence/obs0*/` 日志与 JSON 中可追溯。
