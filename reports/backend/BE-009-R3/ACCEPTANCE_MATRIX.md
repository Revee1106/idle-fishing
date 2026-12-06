# BE-009-R3 验收矩阵

候选：R3 整改提交（见 git log；整改起点 `fde3bdb1d2d580ebccd2eb662dfe1c7aa7d6e95c`）。所有"通过"均为实际运行结果。

## R3-01 · D03 首提交恢复

| 要求 | 结果 | 证据 |
| --- | --- | --- |
| 同页未确认首候选 → revision 1 | PASS | `r3-first-commit.test.ts` D03-R3-01；R2 INITIAL A |
| 同页已确认首候选 → revision 2 | PASS | D03-R3-02；R2 INITIAL B（转绿） |
| 跨刷新已确认 → revision 2 | PASS | D03-R3-03；R2 INITIAL C |
| 多次恢复故障及再次恢复 | PASS | D03-T07（槽/历史/清标故障 + 重试）；R2 16 项探针 |
| 内存候选与真实已确认槽不一致 | PASS | D03-R3-04/05（冲突/目标缺失 → FAILED、零写） |
| 真实候选缺失/历史损坏/不一致/时钟异常 | PASS | D03-T02/T03/T04/T06；FR-004-R3-01 |
| 业务/金币/RNG/命令水位/初始化奖励不重复 | PASS | 检查点业务快照深等（D03-R3-02/03、D03-T01） |
| 物理槽/历史/事务真实文件 | PASS | 以上用例均使用 `openNodeStore` 真实文件 |
| 不通过修改预期复用 rev1 | PASS | SAVE-T15 clear 期望收紧为 rev2（见 TEST_REPORT） |

## R3-02 · D04 旧档兼容

| 要求 | 结果 | 证据 |
| --- | --- | --- |
| 真实 R1 12 次买饵存档可打开 | PASS | `r3-02-green-legacy-application.log`（R1 rev13 → R3 rev14，gold 保持） |
| 同毫秒 9→10 | PASS | LEGACY-R3-02（保留可验证后缀） |
| 同毫秒 99→100 | PASS | LEGACY-R3-03 |
| 流水达到裁剪上限 | PASS | LEGACY-R3-01（limit=3） |
| 排序错误但明细完整 | PASS | LEGACY-R3-04（重排，不删除） |
| 旧裁剪丢失明细 | PASS | LEGACY-R3-01/02/03（不补造，报告清除数量） |
| 合法连续旧档无需额外处理 | PASS | LEGACY-R3-05（字节不变） |
| 兼容期间写入/历史/清标失败 | PASS | LEGACY-R3-06 ×3（冻结后恢复） |
| 崩溃重开 | PASS | LEGACY-R3-06（新实例读取同锁新扫描并恢复） |
| 重复兼容幂等 | PASS | LEGACY-R3-01（二次 load 不重写） |
| pending 旧候选与历史 hash 绑定 | PASS | LEGACY-R3-07（rev3 严格恢复） |
| 新候选断裂流水拒绝 | PASS | LEGACY-R3-08；FR-006-R3-01 |
| 新候选末笔余额篡改拒绝 | PASS | LEGACY-R3-08 |
| 其他非法形状不得通过兼容入口 | PASS | LEGACY-R3-09；LEGACY-R3-10（档案引用保护） |
| 兼容后继续购买/保存/重开 | PASS | LEGACY-R3-11；R1 应用探针（rev14 RUNNING） |
| 新事务严格校验保持 | PASS | `validateAssets` 严格尾部 + 相邻流水约束；全量 145/145 |

## R3-03 · 删除授权时钟

| 要求 | 结果 | 证据 |
| --- | --- | --- |
| 签发后 highWater 提升 | PASS | DELETE-R3-02 |
| 确认通过、锁内样本低于 highWater | PASS | DELETE-R3-02（`CONFIRM_REQUIRED`、零写） |
| 锁内低于确认样本但仍在原窗口 | PASS | DELETE-R3-01（`CONFIRM_REQUIRED`、零写） |
| 等待锁过期 / 读取跨期 | PASS | DELETE-AUTH-T02/T03 |
| expiresAt 精确边界 / 晚 1ms | PASS | DELETE-AUTH-T04；DELETE-R3-03 边界 |
| 非法时钟 / 可观测回拨 / 单调回退 | PASS | DELETE-AUTH-T05/T06；DELETE-R3-03 |
| 墓碑写入开始后跨期完成 | PASS | DELETE-AUTH-T01/T07 |
| FROZEN 受控删除 / C04 | PASS | DELETE-AUTH-T08；C04 回归 |
| 拒绝零写、字节不变、不进入 DELETED、token 不可重用 | PASS | DELETE-R3-01/02/03；既有用例 |
| 公共签名不变 | PASS | `ApplicationApi.requestDelete/confirmDelete` 未改 |
| clear / clearAuthorized 边界 | PASS（实现+文档） | `application.ts` 分派；DESIGN_DISPOSITION §3 |

## R3-04 · Worker 互斥

| 要求 | 结果 | 证据 |
| --- | --- | --- |
| 确定性竞争屏障重复验证 | PASS | LIFE-T04（20 轮，每轮唯一 COMMITTED，重叠 0） |
| 空档/同 revision/写后回读/持锁退出/排队取消/域隔离/旧世代/锁不可用 | PASS | LIFE-T04(20 轮)、HOLDER-EXIT、DOMAIN-ISOLATION、OLD-GENERATION、INPROCESS；既有排队/取消/锁缺失冻结回归 |
| 记录每轮锁进入/退出/持锁区间/结果/磁盘 | PASS | Atomics 计数 + 最终 revision 断言 |
| 稳定识别双提交与重叠 | PASS | LIFE-T04-DETECT / DOUBLE-COMMIT-DETECT（故意无互斥时检测到） |
| 不支持范围明确 | PASS | 支持矩阵（LOCK_RELIABILITY_REPORT §3） |
| 不以重复成功覆盖偶发失败 | PASS | 首轮 115/116 失败日志与失败模式归档 |

## 回归与证据

| 项目 | 结果 | 证据 |
| --- | --- | --- |
| BE-009 全量（含 R3 32 项） | 148/148 | `r3-verify-be009.log` |
| 历史 813 项 | 见 TEST_REPORT | `r3-hist-*.log` |
| 原 19 项独立探针 | 18/19（唯一失败为 D02 已批准语义变化） | `r3-green-original-19.log` |
| R2 复审 16 项边界探针 | 16/16 | `r3-01-green-r2-boundaries.log` |
| R1 真实应用兼容探针 | PASS（按 D04 调整 unchanged 断言） | `r3-02-green-legacy-application.log` |
| Node 原生锁对照 | 21/200 重叠（UNSUPPORTED） | `r3-04-node-native-locks.log` |
| 四冷启动命令 | 见 TEST_REPORT | 冷启动日志 |
| R2 原始日志归档 | SHA-256 一致 | `r2-original-provenance.sha256.txt` |
