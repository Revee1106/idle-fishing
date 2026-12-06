# FE-003 验收矩阵（Acceptance Matrix）

---

## 1. 持久化场景验收矩阵（P-01 ～ P-17）

| 用例编号 | 验收场景 | 实现载体 | 实测用例 / 证据 | 结论 |
| --- | --- | --- | --- | --- |
| **P-01** | 首启原子建立三槽/世代/历史文件且无残余事务 | `WebIndexedDbFilePort` + BE-009 `createPersistentGameApplication` | Chrome `P01_first_boot_real_idb`（[`09-fe003-chrome-persistence.log`](evidence/09-fe003-chrome-persistence.log)） | **PASS** |
| **P-02** | 刷新重载原样保留世代/epoch/资产 | 同上 | Chrome `P02_reopen_preserves_identity` + Node 重开用例 | **PASS** |
| **P-03** | 真鼠标购饵持久落盘（`290/1/nextSeq=2`）跨刷新保留 | `ShopPanel` + `Fe003DevBootEntry` + `WebIndexedDbFilePort` | Chrome `P03_mouse_buy_and_reload_persisted` + Node `Real ThreeSlotSaveRepository` | **PASS** |
| **P-04** | 真鼠标垂钓捕获、停钓结算与经验持久化跨刷新保留 | `FishingMainPanel` + BE-009 离线/在线状态推进 | Chrome `P04_fishing_catch_and_reload_persisted` | **PASS** |
| **P-05** | 后台隐藏再返回触发 BE-009 真实离线结算并持久化离线报告 | `FormalAppController.handlePlatformShow()` + `SaveAndReportsPanel` | Chrome `P05_P14_...` + Node `FE003-C-03` | **PASS** |
| **P-06** | 写槽位故障触发 `SAVE_UNCERTAIN` → `FROZEN` → `recoverStandard` 恢复 `READY` | `ThreeSlotSaveRepository` + `FormalAppController` | Chrome `P06_commit_write_failure_and_recover` | **PASS** |
| **P-07 / P-08 / P-09** | `SAVE_UNCERTAIN`（落盘后/落盘前）恢复、安全重试与等价句柄防重扣 | `FormalAppController`（FE-002-R5 核心原样保留） | Chrome `P07_P08_P09_uncertain_recover_retry_idb` + Node `FE-003-C-01` + `FE-002-R5` (`3/3`) | **PASS** |
| **P-10** | IndexedDB 不可用时进入 `FROZEN (IO_UNAVAILABLE)` 绝不误判 `EMPTY` | `WebIndexedDbFilePort` + BE-009 | Chrome `P10_idb_unavailable_never_empty` + Node `FE003-B-02` | **PASS** |
| **P-11** | 损坏标记预览/受控确认、`FROZEN` 合法删除（`FE002-H02`）、`DELETED` 跨刷新保持、新建世代 | `SaveAndReportsPanel` + `FormalAppController` + `ConfirmDialog` | Chrome `P11_...` + Node `FE003-C-02` | **PASS** |
| **P-12** | 同域双应用实例序列化互斥与乐观物理版本防覆盖 | `createWebSaveDomainLock` + `ThreeSlotSaveRepository` | Chrome `P12_same_domain_multi_instance_serialized` | **PASS** |
| **P-13 (1～8)** | 真实同源双标签 Chrome Web Locks（并发写、空域建档竞争、正常锁释放、异常关页锁释放与事务恢复、旧世代拒覆盖、跨域不阻塞、无锁 fail-closed） | `navigator.locks` + `createWebSaveDomainLock` | Chrome `P13_2`, `P13_1`, `P13_3`, `P13_4_5`, `P13_6`, `P13_7`, `P13_8`（`8/8` 实测） | **PASS** |
| **P-14** | 重复 HIDE 返回 `NO_CHANGE`、重复 SHOW 幂等完成、切入结算阻断命令 | `FormalAppController` + BE-009 | Chrome `P05_P14_...` + Node `FE003-C-03` | **PASS** |
| **P-15** | 销毁边界：迟到命令 `NOT_RUNNING`、迟到恢复 `CANCELLED_DESTROYED` 零磁盘副作用 | `RecoveryOwner` + `FormalAppController` | Chrome `P15_...` + Node `FE003-C-03` | **PASS** |
| **P-16** | `CLOCK_ERROR` 不清空 `corruptMarkerPreview`，纠正时钟后原预览可恢复 | BE-009 D01 C02 + `FormalAppController` | Chrome `P16_clock_error_...` + Node `FE003-C-03` | **PASS** |
| **P-17** | S0 遗留 IndexedDB（`idle_fishing_fs_v1`）全程零修改零删除 | 三套命名空间物理隔离 | Chrome `P17_s0_legacy_save_untouched` | **PASS** |

---

## 2. 九项正式决议（`DEC-01`～`DEC-09`）与补充规则落地核验

| 条目 | 落实情况 | 核验证据 |
| --- | --- | --- |
| `DEC-01` | 独立 `--no-ff` 合入 `f152de61`，保留完整历史与证据，受保护路径 diff=0 | [`INTEGRATION_BASELINE.md`](INTEGRATION_BASELINE.md)、`git show 1089e008` |
| `DEC-02` | 新增 `sync-be009-runtime.mjs` 产出独立指纹；保留 `sync-be008-runtime.mjs`；历史测试路径显式适配并保留原能力 | [`20-sync-final.log`](evidence/20-sync-final.log)、[`18-be008-control-check.log`](evidence/18-be008-control-check.log) |
| `DEC-03` | Web 使用真实 IDB + Web Locks 并完成双标签验证；微信无可靠锁保持 `lock: null` / `PRODUCTION_UNBOUND` 并设 `FE-003-WX-SPIKE` | [`PLATFORM_CAPABILITY_REPORT.md`](PLATFORM_CAPABILITY_REPORT.md)、[`WECHAT_PLATFORM_BLOCKERS.md`](WECHAT_PLATFORM_BLOCKERS.md) |
| `DEC-04` | S0 / FE-003 开发持久化 / 正式生产三套域、库、目录、锁名物理隔离且零迁移 | [`PLATFORM_CAPABILITY_REPORT.md`](PLATFORM_CAPABILITY_REPORT.md)、`P-17` |
| `DEC-05` | 正式 `MainGame.scene` 保持 `PRODUCTION_UNBOUND`（仅 `ISS-005` 缺失时不创建正式库/写入；缺任一平台端口准确报错） | [`09-fe003-chrome-persistence.log`](evidence/09-fe003-chrome-persistence.log) |
| `DEC-06` | 新增隔离 `Fe003Dev.scene` / `Fe003DevBootEntry.ts` / `web-mobile-fe003-dev`，正式包物理排除与审计 PASS | [`build-web-mobile-fe003-dev.log`](evidence/build-web-mobile-fe003-dev.log)、[`19-isolation-audit-final.log`](evidence/19-isolation-audit-final.log) |
| `DEC-07` | 完成限定断言适配与真实 BE-009 `onShow()` / `OFFLINE_SETTLING` 独立保留覆盖 | [`HISTORICAL_REGRESSION_REPORT.md`](HISTORICAL_REGRESSION_REPORT.md) |
| `DEC-08` | L1～L4 通过，L5/L6 如实记为 `NOT_RUN` 并独立登记 `FE-003-WX-SPIKE` | [`PLATFORM_CAPABILITY_REPORT.md`](PLATFORM_CAPABILITY_REPORT.md)、[`WECHAT_PLATFORM_BLOCKERS.md`](WECHAT_PLATFORM_BLOCKERS.md) |
| `DEC-09` | 零修改 `packages/contracts/`、`schemaVersion`、`engineVersion` 及正式配置 | [`17-final-gates-and-diffs.log`](evidence/17-final-gates-and-diffs.log) (`codeDiff=0`) |
| `FE002-H02` | 已在 Node (`D03`) 与 Chrome (`P-11`) 实测 `FROZEN` 状态合法发起/确认删除并进入 `DELETED` / `startNewGame` | [`08-fe003-node.log`](evidence/08-fe003-node.log)、[`09-fe003-chrome-persistence.log`](evidence/09-fe003-chrome-persistence.log) |
