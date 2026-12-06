# BE-010-PRE · 实施前验收矩阵

- 本矩阵是 **设计验收规格**，不是已执行测试报告。
- **R1 修订（BE-010-PRE-R1）**：M5/M6/M8 已按后台回调、COMPLETED 预留、级联/裁剪收口；新增 M5-11～M5-16、M6-09、M7-09～M7-10、M8-11 与 RC-01～RC-06。
- 分类：**P**=正常正向路径；**R**=正常拒绝路径；**F**=可控故障恢复；**X**=平台待验证（`NOT_RUN`/`BLOCKED`）。
- 每条包含：初始条件（Init）、输入/事件（Event）、预期状态（State）、资产变化（Asset）、持久化要求（Persist）、可观察结果（Observe）。
- 现有用例引用：`AD-T01～AD-T08`（20 §5）、`TX-T19`、`CFG-T08`、`SAVE-T08`、`CMD-T04`、`FSM-T04`。

---

## 1. 广告状态转换矩阵

| ID | 类 | Init | Event | State | Asset | Persist | Observe |
|---|---|---|---|---|---|---|---|
| M1-01 | P | 无活动请求 | BEGIN_AD(SPEED) | CREATED→SHOWING | 无 | CREATED 已提交后才 show | 回执 adRequestId；adStatus=SHOWING |
| M1-02 | P | SHOWING | 完整回调(有效) | SHOWING→COMPLETED | 无 | COMPLETED 独立提交 | adStatus=COMPLETED |
| M1-03 | P | COMPLETED | 发奖事务 | →REWARDED | 权益生效 | 原子提交 | adStatus=REWARDED；权益可读 |
| M1-04 | R | CREATED | 提前关闭回调 | →CANCELLED | 无 | 终态提交 | adStatus=CANCELLED；预留释放 |
| M1-05 | R | CREATED | show 抛错 | →FAILED | 无 | 终态提交 | AD_UNAVAILABLE/failureCode |
| M1-06 | R | SHOWING | 超时 | →FAILED(AD_EXPIRED) | 无 | 推进事件提交 | adStatus=FAILED |
| M1-07 | R | 活动请求 | 第二个 BEGIN_AD | 不变 | 无 | 拒绝回执 | AD_IN_PROGRESS；seq 消费 |
| M1-08 | R | COMPLETED | 第二个 BEGIN_AD | 不变 | 无 | 拒绝回执 | AD_IN_PROGRESS（建议 D-04） |
| M1-09 | F | COMPLETED 已提交 | 进程重启 | COMPLETED→REWARDED | 一次 | 恢复后先发奖 | 不重播；一次到账 |

## 2. 广告请求与普通命令准入矩阵

| ID | 类 | Init | Event | State | Asset | Persist | Observe |
|---|---|---|---|---|---|---|---|
| M2-01 | R | CREATED/SHOWING | BUY | 不变 | 无 | 拒绝回执 | AD_IN_PROGRESS |
| M2-02 | R | CREATED/SHOWING | SELL_FISH | 不变 | 无 | 拒绝回执 | AD_IN_PROGRESS |
| M2-03 | R | CREATED/SHOWING | ALLOCATE/RESET | 不变 | 无 | 拒绝回执 | AD_IN_PROGRESS |
| M2-04 | R | CREATED/SHOWING | CHANGE_SELECTION/REGION | 不变 | 无 | 拒绝回执 | AD_IN_PROGRESS |
| M2-05 | P | CREATED/SHOWING | STOP/RESUME/START | 正常钓鱼推进 | 自动补货尊重预留 | 正常提交 | 命令成功 |
| M2-06 | P | CREATED/SHOWING | read.* | 不变 | 无 | 无 | 查询无副作用 |
| M2-07 | P | CREATED/SHOWING | tick/onHide/onShow | 正常 | 无 | 正常提交 | 生命周期推进 |
| M2-08 | R | 终态 | 任意资产命令 | 正常 | 正常 | 正常 | 不再 AD_IN_PROGRESS |
| M2-09 | P | COMPLETED | 资产命令 | 阻断（建议） | 无 | 拒绝回执 | 待 D-04 确认 |

> 逐条命令见 `AD_COMMAND_ADMISSION_MATRIX.md`。

## 3. 五类权益成功/失败/取消/超时矩阵

| ID | 类 | 权益 | Init | Event | State | Asset | Persist | Observe |
|---|---|---|---|---|---|---|---|---|
| M3-01 | P | SPEED | 无有效加速 | REWARDED | 生效 | `speedUntil+=duration`；倍率=锁定 | 原子 | AD-T03 |
| M3-02 | P | SPEED | 剩余 5min | REWARDED | 追加 | 剩余 35min；不叠乘 | 原子 | AD-T03 |
| M3-03 | P | EXTENSION | 永久 20h+临时 3h | REWARDED | 封顶 24h | 临时最多 4h | 原子 | AD-T04 |
| M3-04 | P | GOLD | 报告 eligible>0 | REWARDED | 领取 | `gold+=锁值`；adClaimed；AD 流水 | 原子 | AD-T05 |
| M3-05 | P | BAIT | 高级饵空间>=1 | REWARDED | 兑现预留 | `stock+=锁值`；共享配额+1 | 原子 | AD-T06/T07 |
| M3-06 | P | RESET | allocated>0 | REWARDED | 返还 | `allocated→0`；unspent+；paidResets 不变 | 原子 | CMD-T04 |
| M3-07 | R | 全类型 | 资格不足 | 不变 | 无 | 拒绝回执 | — | AD_LIMIT/AD_UNAVAILABLE |
| M3-08 | R | GOLD | 已领/过期 | 不变 | 无 | 拒绝 | — | ALREADY_CLAIMED/AD_EXPIRED |
| M3-09 | R | BAIT | 空间=0/未解锁/不可取得 | 不变 | 无 | 拒绝 | — | STOCK_LIMIT/AD_UNAVAILABLE |
| M3-10 | R | SPEED/EXT/RESET | 配额满 | 不变 | 无 | 拒绝 | — | AD_LIMIT |
| M3-11 | R | 全类型 | 取消 | CANCELLED | 无 | 终态 | 不扣配额 | 预留释放 |
| M3-12 | R | 全类型 | 失败/超时 | FAILED | 无 | 终态 | 不扣配额 | AD_EXPIRED（超时） |
| M3-13 | P | 全类型 | 跨日成功 | REWARDED | 正常 | 计入发起日 | 原子 | AD-T06 |
| M3-14 | X | 全类型 | 真实 SDK 播放 | — | — | — | — | 平台门禁，`NOT_RUN` |

## 4. 广告请求与存档故障恢复矩阵

| ID | 类 | Init | Event | State | Asset | Persist | Observe |
|---|---|---|---|---|---|---|---|
| M4-01 | F | CREATED | 退出 | →FAILED | 无 | 恢复后提交 | 不重播、不发奖 |
| M4-02 | F | SHOWING | 退出 | →FAILED | 无 | 恢复后提交 | 不重播 |
| M4-03 | F | COMPLETED | 退出 | →REWARDED | 一次 | 恢复后先发奖 | 一次到账 |
| M4-04 | F | 发奖 UNCERTAIN | 重启 | 确认 | 不重复 | 三槽扫描 | SAVE-T04 语义 |
| M4-05 | F | REWARDED | 重启 | REWARDED | 不重复 | 直接采纳 | 幂等 |
| M4-06 | F | 广告 pending + 三槽事务 | 崩溃 | 按 BE-009 | — | `recoverScan` | 不改变三槽协议 |
| M4-07 | F | 首次提交中崩溃 | 重启 | 按 D03/SAVE-T15 | — | — | 不绕过冻结 |
| M4-08 | F | 应用销毁后回调 | 销毁 | 丢弃 | 无 | 无 | 不写状态 |

## 5. 回调时间及业务日矩阵

| ID | 类 | Init | Event | State | Asset | Persist | Observe |
|---|---|---|---|---|---|---|---|
| M5-01 | P | 前台有效 | 回调 `<=expiresAt` | COMPLETED | — | completedAt=receiptLogical | 有效 |
| M5-02 | R | 前台 | 回调 `>expiresAt` | FAILED | 无 | 终态 | AD_EXPIRED |
| M5-03 | F | 有效回调后队列延迟（同锚点） | 迟到处理 | COMPLETED | 正常 | 用 receiptLogical | 不凭空延长 |
| M5-04 | P | 回调时后台/离线，墙钟 `<=deadline` | 处理（补算后） | COMPLETED→REWARDED | 正常 | completedAt 合法（D-19） | 正常发奖（D-03 修订） |
| M5-05 | R | 墙钟回拨 | 采样 | CLOCK_ERROR | 无 | 冻结 | 不伪造完成 |
| M5-06 | P | 发起日 D | 次日成功 | REWARDED | 正常 | 计入 D | AD-T06 |
| M5-07 | P | 活动请求跨日 | 日切换 | 保留 | — | 发起日计数保留 | 不裁剪 activeDay |
| M5-08 | P | `completedAt==expiresAt` | 回调 | 有效 | 正常 | — | 边界包含 |
| M5-09 | R | `cursor==expiresAt+1` | 无回调 | FAILED | 无 | 超时 | 边界排除 |
| M5-10 | X | 真实设备时钟/真机 | — | — | — | — | `NOT_RUN` |
| M5-11 | P | 前台 | 极快回调先于 SHOWING | CREATED→COMPLETED | 正常 | COMPLETED | 不回退状态 |
| M5-12 | F | 推进任务已入队，回调随后到达 | 仲裁 | COMPLETED | 正常 | 核心不自动失败（D-17） | 有效结果优先 |
| M5-13 | F | 推进等待存档提交时回调到达 | 仲裁 | 不受影响 | 正常 | 正常提交 | 回调后处理 |
| M5-14 | F | 锚点重建 | 回调 | COMPLETED | 正常 | D-19 表示 | 不因锚点失败 |
| M5-15 | R | 墙钟 `>deadline` | 回调 | FAILED/AD_EXPIRED | 无 | 终态 | 不夹取合法化 |
| M5-16 | F | 销毁/删除/新世代 | 旧回调 | 忽略 | 无 | 无 | 不写旧世代 |

## 6. BAIT 预留与其他库存变动矩阵

| ID | 类 | Init | Event | State | Asset | Persist | Observe |
|---|---|---|---|---|---|---|---|
| M6-01 | P | 广告锁定 2 | 事件奖励 5 | 活动 | 实发 3、溢出 2（或按上限） | 原子 | 不超上限 |
| M6-02 | P | 预留 2 | 购买 | 活动 | 购买空间扣除预留 | 原子 | STOCK_LIMIT 边界 |
| M6-03 | P | 预留 2 | 自动补货 | 活动 | `replenishQuote` 扣除预留 | 原子 | 不侵占 |
| M6-04 | P | 预留 2 | REWARDED | 终态 | `stock+=2`；预留释放 | 原子 | 不出现"发 0" |
| M6-05 | P | 预留 2 | CANCELLED/FAILED | 终态 | 库存不变；预留释放 | 原子 | 可再次购买 |
| M6-06 | R | 预留 2 + stock=limit-1 | 任何入库 | 拒绝/裁剪 | 不超限 | 原子 | 预留不变量 |
| M6-07 | P | 广告奖励 + 同事务其他变动 | 结算 | — | 边界一致 | 原子 | 无部分入账 |
| M6-08 | P | 离线检查点含预留 | 恢复 | — | 不重复/不侵占 | 检查点 | TX-T19/APP-T03 |
| M6-09 | P | COMPLETED 且 `cursor>expiresAt` | 其他入库 | COMPLETED | 预留仍生效 | 原子 | 冻结 `baitReservation` 行为 |

## 7. 前后台及配置迁移矩阵

| ID | 类 | Init | Event | State | Asset | Persist | Observe |
|---|---|---|---|---|---|---|---|
| M7-01 | P | 播放中 | onHide | BACKGROUND | 预留保持 | 会话提交 | 不重播 |
| M7-02 | P | 后台回调 | onShow | 补算后处理 | 自实际发奖生效 | 提交 | 不追溯已结算 |
| M7-03 | R | CREATED/SHOWING/COMPLETED | 配置切换 | 阻断 | 无 | MIGRATION_FAILED/等待 | 先收尾 |
| M7-04 | P | 终态 | 配置切换 | 迁移 | 正常 | 提交 | 19 §9 |
| M7-05 | F | COMPLETED + 旧配置缺失 | 恢复 | VERSION_UNSUPPORTED | 无 | 冻结 | 不丢档 |
| M7-06 | P | 已生效 SPEED | 版本切换 | 保持倍率至到期 | 正常 | 提交 | 不叠乘 |
| M7-07 | P | 播放中 | 重复 HIDE/SHOW | 幂等 | 无重复额度 | — | LIFE-T01 |
| M7-08 | X | 真机前后台/文件系统 | — | — | — | — | `NOT_RUN` |
| M7-09 | P | 播放期间升级（永久额度提高） | 发奖 | EXTENSION | 按当前剩余空间封顶 | 原子 | 不裁剪已存临时额度 |
| M7-10 | P | 发奖后升级 | 下次离线 | — | `min(permanent+stored,max)`；临时一次性消耗 | 原子 | 合法状态不判损坏 |

## 8. 广告状态及相邻事务验证矩阵

| ID | 类 | Init | Event | State | Asset | Persist | Observe |
|---|---|---|---|---|---|---|---|
| M8-01 | R | CREATED | 改 `reward`/`durationMs`/`target` | 拒绝 | 无 | 候选拒绝 | T-AD-01 |
| M8-02 | R | REWARDED | 再次 REWARDED | 拒绝/忽略 | 不重复 | — | T-AD-04 |
| M8-03 | R | FAILED | 回到 COMPLETED | 拒绝 | 无 | — | T-AD-02 |
| M8-04 | R | COMPLETED | 直接写权益但非 REWARDED | 拒绝 | 无 | — | T-AD-09 |
| M8-05 | R | REWARDED(GOLD) | AD 流水缺失且不满足 R5 合法裁剪 / 金额不符 | 拒绝 | 无 | — | T-AD-05/10；合法裁剪见 M8-11 |
| M8-06 | R | REWARDED(BAIT) | `stock+reward>limit` | 拒绝 | 无 | — | T-AD-05 |
| M8-07 | R | REWARDED | 配额未+1 或重复+1 | 拒绝 | — | — | T-AD-06 |
| M8-08 | R | 活动 GOLD | 删除报告 | 拒绝 | 无 | 保留 | T-AD-08 |
| M8-09 | P | 合法 REWARDED | 提交 | 通过 | 正常 | — | 全量不变量 |
| M8-10 | F | 不合法恢复候选 | 恢复 | 冻结 | 无 | 诊断 | 不开放写权 |
| M8-11 | P | REWARDED(GOLD) 且 AD 流水被 R5 合法裁剪 | 校验 | 通过 | 无 | — | 后缀/余额连续；确定性重算 |

## 8A. 奖励级联与裁剪矩阵（R1 新增）

| ID | 类 | Init | Event | State | Asset | Persist | Observe |
|---|---|---|---|---|---|---|---|
| RC-01 | P | GOLD 奖励触发成就金币 | REWARDED | 正常 | 直接奖励 + 成就金币 | 原子 | 非广告重复发奖 |
| RC-02 | P | 广告奖励触发合法鱼饵/XP | REWARDED | 正常 | 直接 + 级联 | 原子 | 库存/XP 正确 |
| RC-03 | P | 流水容量 1/2/3 | REWARDED | 正常 | R5 精确保留 | 原子 | 后缀/余额连续 |
| RC-04 | P | AD 流水被同事务裁剪 | REWARDED | 正常 | 验证接受裁剪 | 原子 | 不误判缺失 |
| RC-05 | P | 失败/取消与正常结算同推进批次 | tick/终态 | 正常 | 各自独立 | 原子 | 互不干扰 |
| RC-06 | P | 非广告金币/库存/等级变化 | 普通推进 | 正常 | 正常 | 原子 | 不误判广告重复 |

## 9. 正常业务回归矩阵（BE-010 必须继承）

| 组 | 门禁 | 结果要求 | 说明 |
|---|---|---|---|
| BE-009 正式套件 | `npm run verify:be009` | **246/246** | 含 R6 专项 36、保留矩阵 29、D02 9、SAVE-T06 2 |
| 历史业务 | `verify` + `verify:be001–be008` | **807/807** | 82+199+155+40+64+25+45+60+137 |
| 曲线一致性 | `curve-consistency` | **6/6** | — |
| R5 精确保留矩阵 | `r5-retention-matrix` | **29/29** | — |
| R5 原始定点探针 | 6 项 | **6/6** | d04-watermark 1 + pending/alloc 5 |
| R4/R3/R2 独立探针 | — | **9/9、3/3、16/16** | — |
| 容量 2 独立探针 | — | **2/2** | — |
| D02 正式语义 | `special-rod-archive` | **9/9** | — |
| 原 19 项历史探针 | — | **18/19** | 仅 R-A10 为 D02 旧断言，不得篡改 |
| 真实 R1 | 五文件 + 应用 | **5/5、1/1** | 逐字节 |
| SAVE-T06 | 离线检查点恢复 | 通过 | — |
| Node/Cocos ESM | `dist-consumer` | **2/2** | 非真机 |
| 类型检查 | `typecheck` + `typecheck:cocos` | 通过 | — |

> 任何 BE-010 变更不得降低上述门禁；不得修改历史断言以"通过"。BE-008 旧阶段断言迁移须经负责人批准（D-07）。

## 10. 平台待验证（`NOT_RUN` / `BLOCKED`）

真实微信激励视频 SDK、微信文件系统、Android/iOS 真机、真实广告回调时序、24h 性能、平台数据清除、真实浏览器多标签页、跨进程锁——均不得以 Node fake 冒充通过（20 §1、19 §10）。
