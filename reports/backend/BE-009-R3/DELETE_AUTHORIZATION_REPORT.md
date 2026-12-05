# BE-009-R3 删除授权报告（R3-03 / FR-001）

整改起点 `fde3bdb1d2d580ebccd2eb662dfe1c7aa7d6e95c`。使用真实 Node 文件、真实测试时钟与既有 DELETE-AUTH 用例。

## 1. 复审缺陷（红证据）

`reports/backend/BE-009-R3/evidence/r3-01-red-r2-boundaries.log`：

- `DELETE observed in-window rollback`：签发 T，应用确认样本 = expiresAt，锁内样本退到 T+1（仍高于 issuedAt 且在窗口内），返回 ok 并清档 → `read: DELETED`，旧槽/历史消失。
- `DELETE locked sample must respect the in-memory high-water precheck`：签发后通过真实 tick 接受 highWater=T+2000，应用确认样本 T+2000，锁内 T+1001（仍高于 issuedAt、低于已验证 highWater），返回 ok 并清档。
- 与 `BE009-R2-F03` 一致：应用层已观测到的高水位/确认样本没有传入锁内授权。

## 2. 修复

- `DeleteAuthorization` 扩展（仓库内部接口，不改变公共契约）：
  - `trustedFloorMs`：应用确认阶段样本与同世代可信 `highWater` 的最大值；
  - `monotonicAtConfirm` / `monotonicNow`：可选单调样本，用于约束授权持续期间的可观测回拨。
- 仓库 `clearTask` 在锁内完成证据扫描与 `DeleteBinding` 核对后：
  1. 从同世代可信槽位状态计算 `clock.highWaterMs` 上界（`clockEvidenceFloor`）；
  2. 锁内墙钟 `wall` 必须满足 `issuedAt ≤ max(trustedFloorMs, evidenceFloor, issuedAt) ≤ wall ≤ expiresAt`；
  3. 若提供单调样本，锁内样本不得低于确认样本；
  4. 任一不满足 → `CONFIRM_REQUIRED`，不写墓碑、不清理旧槽/历史/事务。
- 应用层 `confirmDelete` 保持公共签名；将确认样本/高水位/单调样本传入。正式入口 `createPersistentGameApplication` 使用 `clearAuthorized`；结构化兼容仓库（暴露 `clearAuthorized`）也强制走该入口；普通 `clear(binding)` 保留为冻结 `SaveRepository` 的兼容删除入口，不是正式平台用户路径。

## 3. 测试与验收

新增 `tests/backend/be-009/r3-delete-clock.test.ts`：

| 用例 | 场景 | 结果 |
| --- | --- | --- |
| DELETE-R3-01 | 应用确认样本 = expiresAt，锁内样本 T+1 | `CONFIRM_REQUIRED`，全部文件字节不变，存档仍 VALID |
| DELETE-R3-02 | highWater 提升后，确认样本 T+2000、锁内 T+1001 | `CONFIRM_REQUIRED`，零写（另含应用预检低于 highWater 的对照） |
| DELETE-R3-03 | 仓库级：trustedFloor 高于锁样本、单调回退、非法时钟 | 全部拒绝、零写；`trustedFloor == wall == expiresAt` 精确边界成功并进入 DELETED |

既有 DELETE-AUTH-T01～T08 全部通过：普通删除、等待锁过期、读取跨期、精确边界/晚 1ms、非法/回拨时钟、重签令牌、墓碑写入开始后跨期完成、FROZEN 受控删除、C04 无可信身份拒绝。原 R2 复审两条回拨探针由 16/16 全通过（`r3-01-green-r2-boundaries.log`）。

## 4. 边界与未覆盖

- 外部改时且操作期间无可观测样本：仍遵循接口 19 §10 的客户端限制；本轮只拒绝“本次操作已观测到”的矛盾时间。
- 真实浏览器/微信平台时钟与多标签页并发删除：保持 NOT_RUN。
- 不依赖 `Date.now` 作为隐藏第二时钟；所有样本来自注入的 `ClockProvider`。
- 凭证消费后不可复用（既有测试保持）。

## 5. 结论

FR-001 / BE009-R2-F03 关闭。无公共契约变更。
