# BE-010 · Phase 0 可行性报告

- 环境：Node.js v24.22.1，Windows；受控 `FakeClock`/`FakeAdProvider`。
- 结论：**BE-010_DESIGN_FROZEN**。应用协议、受控时钟与三槽仓库下的核心规则已验证；真实微信 SDK/真机保持 `NOT_RUN`。
- 证据：`evidence/verify-be010.log`、`evidence/verify-be009.log` 等。

## 1. 十二项检查

| # | 检查 | 实际验证 | 结果 |
|---|---|---|---|
| 1 | SDK 延迟启动不重置有效期 | 请求 `createdAt/expiresAt` 固定；`show` 不修改窗口；CREATE/SPEED 测试 | PASS（协议） |
| 2 | `expiresAt` 边界成功 | 时间映射单测；`completedAt <= expiresAt` 校验；边界包含 | PASS（映射/校验） |
| 3 | `expiresAt+1` 超时 | `BE-010 TIMEOUT`、`TIMEOUT-REPO` | PASS |
| 4 | 同步结果后 FIFO 延迟处理 | `registerAdResult` 只登记；`ad-result` 队尾处理；TIME/DUPLICATE | PASS |
| 5 | 普通推进等待 IO 时收到结果 | 设计：结果登记独立于提交；推进前检查证据 | PASS（设计）/PARTIAL（注入） |
| 6 | 同步登记与超时仲裁同存 | `AdArbiter` 不提交超时当证据已到；TIMEOUT-REPO | PASS |
| 7 | 前后台切换/锚点重建 | 锚点历史保留；Phase 0 锚点重建映射测试 | PASS（映射）/PARTIAL（整机） |
| 8 | 后台正常结果 | 离线区间精确映射单测；D-03 设计 | PASS（映射）/PARTIAL（应用路径） |
| 9 | 离线钓鱼额度先结束、广告仍合法 | `allowanceMs` 不参与广告有效期；设计 | PASS（设计）/NOT_RUN（专项） |
| 10 | 非法墙钟/单调/无法映射 | `AD_TIME_UNVERIFIED` 单测；时钟回拨沿用 BE-009 | PASS |
| 11 | 旧实例/旧世代/重复结果 | 重复结果只生效一次；冷启动不重播；删除/epoch 隔离 | PASS（重复/冷启动）/PARTIAL（跨实例） |
| 12 | 同一证据不产生两次业务处理 | `session.settled` + `lastTerminalSeq`；DUPLICATE | PASS |

## 2. 实际结果摘要

- BE-010 专项：**21/21**（Phase 0 时间映射 5 + 应用流程 12 + 仓库/恢复 4）。
- BE-009：**246/246**；历史业务、曲线、BE-006/008 全通过（见 `TEST_REPORT.md`）。
- 类型检查、Cocos 类型检查、dist-consumer 全通过。

## 3. 平台限制

- 真实微信激励视频 SDK 回调时间戳/单调时钟跨前后台连续性、真机文件系统、24h 性能、平台数据清除均 **NOT_RUN**。
- 看门狗依赖宿主 `setTimeout`；宿主挂起时定时器不保证准时，恢复后补仲裁（设计）。
- 受控 Fake 通过不代表真机通过。

## 4. 结论

Phase 0 达成：契约演进、同步结果交付、统一时间模型、应用仲裁、确定性奖励与恢复顺序均有可执行证据。标记 **BE-010_DESIGN_FROZEN**，进入正式实施（已完成）。
