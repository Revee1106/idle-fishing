# FE-003 BE-009 正式持久化验收报告（Persistence Acceptance Report）

- **状态**：`PASS`（L1～L4；L5/L6 微信端如实标为 `NOT_RUN`）
- **后端基线**：BE-009 `03c64fc6e1057c9cee8c813450d1b43b447384f4`（直接运行未改动的 `dist/cocos/*.mjs` 产物）

---

## 1. Chrome 真实 IndexedDB、真鼠标与同源双标签 Web Locks 验收（25/25 PASS）

执行脚本：[`tests/frontend/fe-003/verify-fe003-chrome-persistence.mjs`](../../../tests/frontend/fe-003/verify-fe003-chrome-persistence.mjs)
执行日志：[`evidence/09-fe003-chrome-persistence.log`](evidence/09-fe003-chrome-persistence.log)
结构化结果：[`evidence/chrome/fe003-chrome-persistence-report.json`](evidence/chrome/fe003-chrome-persistence-report.json)

### 1.1 正式入口与平台门禁（4/4）
- `formal_capable_host_only_iss005`：具备 Web 端口的 Chrome 上，`MainGame.scene` 保持 `PRODUCTION_UNBOUND`，阻断原因仅含 `FORMAL_CONTENT_CONFIG_MISSING`，未创建 `idle_fishing_prod_v1`，无开发测试夹具暴露。
- `formal_rejects_missing_locks`：`Navigator.prototype.locks` 缺失 → `SAVE_DOMAIN_LOCK_UNAVAILABLE`。
- `formal_rejects_missing_indexeddb`：`window.indexedDB` 缺失 → `REAL_PERSISTENCE_UNAVAILABLE`。
- `formal_rejects_missing_crypto`：`window.crypto` 缺失 → `IDENTITY_PROVIDER_MISSING`。

### 1.2 单标签页真实 IndexedDB 与真鼠标交互闭环（12/12）
- **`P-01`**（`P01_first_boot_real_idb`）：首启在 `idle_fishing_fe003_dev_v1` 内原子建立 `save_generation.json`、`save_slot_0.json`、`save_history_meta.json`（无残留 `save_tx_state.json`），`runState=RUNNING`、`persistence.status=READY`、`gold=300`。
- **`P-02`**（`P02_reopen_preserves_identity`）：刷新重载后原样保持世代与 `epoch` 及 `gold=300`。
- **`P-03`**（`P03_mouse_buy_and_reload_persisted`）：真鼠标点击 `NavBtn_shop` → `BtnBuyOne` 购买鱼饵后刷新重载，持久态保持 `gold=290`、`bait.consumable=1`、`nextSeq=2`、物理/状态版本一致（`rev=persistence.revision >= 1`）。
- **`P-04`**（`P04_fishing_catch_and_reload_persisted`）：真鼠标点击 `BtnStartFishing` 推进捕获并停钓，重载后捕获统计与 `xp`/`gold` 完整保留。
- **`P-05` & `P-14`**（`P05_P14_offline_settlement_duplicate_lifecycle_and_reload`）：重复 `HIDE` 返回 `NO_CHANGE`、推进 60s `SHOW` 触发 BE-009 真实离线结算与离线报告持久化，重开后 `runState=RUNNING`、离线报告数与金币保留完整（按 §2.3 使用独立加速子域 `dev.fe003.web.offline` 保持单调时间口径）。
- **`P-06`**（`P06_commit_write_failure_and_recover`）：注入 `save_slot_` 写入异常返回 `SAVE_UNCERTAIN` 并冻结在 `FROZEN`，资产不变，`recoverStandard()` 恢复为 `RECOVERED_VALID / READY`。
- **`P-07` / `P-08` / `P-09`**（`P07_P08_P09_uncertain_recover_retry_idb`）：
  - **写后不确定（Subcase A）**：`WRITE_THEN_THROW_UNCERTAIN` 在 IndexedDB 落盘后抛错 → `SAVE_UNCERTAIN` → `recoverStandard()` 采纳已落盘版本 → `retryPendingCommand()` 与句柄 `H1` 重放均返回 `ok: true` 且严格仅扣款 1 次（`-10` 金币 / `+1` 鱼饵）。
  - **写前不确定（Subcase B）**：`THROW` 在写入 `save_slot_` 前抛错 → `SAVE_UNCERTAIN` → `recoverStandard()` 回滚未完成事务并通过 `restoreForeground(true)` 推进版本号 → `retryPendingCommand()` 因固定不可变信封安全拒绝 `STALE_REVISION`（零重复扣款），后续新版本重派干净成交（再 `-10` / `+1`）。
- **`P-12`**（`P12_same_domain_multi_instance_serialized`）：同域并发主/副实例受真实 Web Lock 与 BE-009 物理版本乐观并发保护，新初始化提交的副实例写入后，过时主实例写入被安全拒绝，无残余 `save_tx_state.json`。
- **`P-16`**（`P16_clock_error_preserves_preview_and_frozen_delete_enabled`）：时钟回拨触发 `CLOCK_ERROR` 后完整保留 `corruptMarkerPreview` 与确认凭证，且 `FROZEN` 下 `canRequestDelete === true`。
- **`P-11`**（`P11_corrupt_recover_frozen_delete_and_start_new_game`）：真鼠标点击 `BtnSaveConfirmCorrupt` + `BtnDialogConfirm` 完成损坏标记受控恢复；二次损坏进入 `FROZEN` 后真鼠标点击 `BtnSaveRequestDelete` + `BtnDialogConfirm` 成功删除并保持 `DELETED` 跨刷新，再真鼠标点击 `BtnSaveStartNewGame` 新建全新 `epoch`（`gold=300`）。
- **`P-15`**（`P15_destroy_honors_boundary`）：销毁主入口后迟到 `dispatchCommand` 返回 `NOT_RUNNING`、迟到 `recoverStandard` 返回 `CANCELLED_DESTROYED`。
- **`P-17`**（`P17_s0_legacy_save_untouched`）：全程验证预置的 S0 遗留 IndexedDB（`idle_fishing_fs_v1` / `idle_fishing_spike_fs:save_slot_0.json` 哨兵值）毫发无损。
- **`P-10`**（`P10_idb_unavailable_never_empty`）：禁用 `indexedDB` 启动 `Fe003Dev` 进入 `runState=ERROR / FROZEN (IO_UNAVAILABLE)`，绝不误判 `EMPTY`。

### 1.3 真实 Chrome 同源双标签 Web Locks（8/8，P-13）
- `P13_2_dual_tab_empty_domain_init_race`：空域并发初始化严格只有 1 个标签成功建档为 `generation=1`，另一方安全失败不覆盖世代，新标签读取一致 `generation=1` 与 `epoch`。
- `P13_1_dual_tab_concurrent_writes`：同为 `READY` 的双标签并发 `BUY` 由 Web Lock 串行，至多 1 次成交，资产严格 `gold=290`。
- `P13_3_dual_tab_normal_lock_release`：标签 A 持有排他锁 450ms 期间标签 B 排队阻塞（实测等待耗时 >=350ms），锁释放后标签 B 正常成交。
- `P13_4_5_abnormal_close_lock_takeover_and_tx_recovery`：标签 A 留存未完成事务并持锁过程中异常关闭页面后，浏览器释放其 Web Lock，标签 B 接管 `initialize()` 识别 `FROZEN` 并通过 `recoverStandard()` 无损恢复。
- `P13_6_old_generation_tab_cannot_overwrite_new`：标签 B 删除并重建更高世代与新 `epoch` 后，旧世代标签 A 的过时写入被拒绝（`SAVE_CONFLICT`），新世代数据完整不变。
- `P13_7_distinct_domains_non_blocking`：存储域 `domX` 持锁阻塞不影响另一独立域 `domY` 快速写入。
- `P13_8_missing_web_locks_fail_closed`：缺失 `navigator.locks` 的 `Fe003Dev` 进入 `FROZEN (LOCK_UNAVAILABLE)` 且写文件数为 `0`。
- `zero_console_or_page_errors`：全程 Chrome 控制台与未捕获页面错误数为 `0`。

---

## 2. Node 持久化、适配与平台契约验收（6/6 PASS）

执行脚本：[`tests/frontend/fe-003/run-fe003-tests.mjs`](../../../tests/frontend/fe-003/run-fe003-tests.mjs)
执行日志：[`evidence/08-fe003-node.log`](evidence/08-fe003-node.log)

- `L4 WeChatFsFilePort conforms strictly to BE-009 FilePort with zero constructor writes`：PASS
- `WebIndexedDbFilePort rejects when indexedDB is unavailable without falling back to localStorage`：PASS
- `ProductionRuntimeAssembly rejects Date.now clock fallback, missing crypto identity, missing lock, and experimental config`：PASS
- `Real ThreeSlotSaveRepository: SAVE_UNCERTAIN -> recoverStandard -> retryPendingCommand -> single charge (290/1/1/2) & reopen`：PASS
- `BE-009 D03 first-commit clear failure recovers to physical rev=2 & FROZEN state allows legal delete (closing FE002-H02)`：PASS
- `BE-009 CLOCK_ERROR preserves corruptMarkerPreview (D01 C02), RecoveryOwner honors destroy boundaries, & OFFLINE_SETTLING blocks in-flight commands`：PASS

---

## 3. Cocos 3.8.8 多目标构建与隔离审计（6/6 PASS）

| 构建目标 | 启动场景 | 文件数 | 字节数 | 隔离审计状态 | 日志/报告 |
| --- | --- | --- | --- | --- | --- |
| `web-mobile`（正式 Web） | `MainGame.scene` | `25` | `2,638,177` | `PASS`（0 夹具/测试泄漏） | [`build-web-mobile.log`](evidence/build-web-mobile.log) / [`19-isolation-audit-final.log`](evidence/19-isolation-audit-final.log) |
| `wechatgame`（正式微信） | `MainGame.scene` | `37` | `2,550,129` | `PASS`（0 夹具/测试泄漏） | [`build-wechatgame.log`](evidence/build-wechatgame.log) / [`19-isolation-audit-final.log`](evidence/19-isolation-audit-final.log) |
| `web-mobile-fe003-dev`（FE-003 持久化调试） | `Fe003Dev.scene` | `25` | `2,657,898` | `PASS`（`b649f832...`） | [`build-web-mobile-fe003-dev.log`](evidence/build-web-mobile-fe003-dev.log) |
| `web-mobile-fe002-dev`（FE-002 历史调试） | `Fe002Dev.scene` | `25` | `2,655,292` | `PASS` | [`build-web-mobile-fe002-dev.log`](evidence/build-web-mobile-fe002-dev.log) |
| `web-mobile-fe001-dev`（FE-001 历史调试） | `Fe001Dev.scene` | — | — | 隔离构建通过 | [`build-web-mobile-fe001-dev.log`](evidence/build-web-mobile-fe001-dev.log) |
| `web-mobile-s0`（S0 历史基线） | `Boot.scene` | — | — | 隔离构建通过 | [`build-web-mobile-s0.log`](evidence/build-web-mobile-s0.log) |
