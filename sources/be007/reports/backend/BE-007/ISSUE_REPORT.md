# BE-007 问题报告

## 1. 阻塞问题

无。

## 2. 非阻塞观察

### BE007-OBS-01：直接调用 settleAttempt 不递增 stateRevision

- 说明：settle 作为 IF-006 推进器内部端口，由 `advanceUntil` 统一递增一次 `stateRevision`；直接调用端口得到的候选保持调用方 revision。
- 影响：仅影响未来 IF-008 若直接调用端口的写法；建议应用层始终通过 `advanceUntil` 或把直接结算纳入自己的事务 revision 规则。
- 状态：`ACCEPTED_OBSERVATION（沿用 BE-006 边界）`

### BE007-OBS-02：TX-T04 的命令侧仍属 IF-008

- 说明：本轮验证 PENDING 鱼归属改变后 RESUME 不二次发奖且保留准备。完整 `MOVE_FISH`/`RESUME_FISHING` 玩家命令、序号事务与持久化由 IF-008/IF-009 完成。
- 状态：`OPEN（IF-008 承接）`

### BE007-OBS-03：里程碑仅在配置了里程碑奖励时写入纪录里程碑集合

- 说明：`milestoneXp` 未配置的档位不会生成一次性键，也不会写入 species record.milestones。若后续配置新增里程碑奖励，同档新捕获仍可首次领取。
- 状态：`ACCEPTED_OBSERVATION（与 M07 现有实现一致）`

### BE007-OBS-04：发现条件在结算节点自动求值

- 说明：实现依据 18 §9.2 的 Discovery 挂载点与 21 §4.2 白名单，在结算事实可用时评估 `discoveries/*/condition`；无鱼上下文时跳过 FISH_* 树。
- 状态：`ACCEPTED_OBSERVATION（如设计方另有口径需裁决）`

### BE007-OBS-05：真实平台与性能仍未验收

- 说明：Node/Cocos ESM 产物闭环不等于微信真机；真实存档 IO、广告回调、24 小时性能、目标机型内存仍按原门禁。
- 状态：`OPEN（原门禁）`

## 3. 既有技术债务状态（不因本包核销）

| 编号 | 状态 |
|---|---|
| ISS-006 | DEFERRED_NON_BLOCKING（保持） |
| ISS-007 / ISS-008 / ISS-009 | 不自行关闭（保持） |
| ISS-005 正式内容与数值模拟 | OPEN（S3） |
| SAVE-T06 等存档故障注入 | 未执行（IF-009） |
| 完整 24h 目标端捕鱼性能 | 未执行（原门禁） |
| 微信真机、发行隔离、真实广告 | 未执行（原门禁） |
