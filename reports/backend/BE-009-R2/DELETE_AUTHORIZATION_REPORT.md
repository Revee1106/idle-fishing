# BE-009-R2 删除授权有效期报告（BE009-FR-001）

## 1. 正式要求

删除凭证必须在真正开始不可逆存储修改之前仍然有效。保留应用层 token、有效期、一次性、身份与 revision 校验；在存储域独占锁内完成：取锁 → 全量重扫 → 完整 `DeleteBinding` 核对 → 重新采样可信删除确认时钟 → 首次写入前检查有效期 → 写墓碑 → 确认后清理。

## 2. 实现

| 层 | 变更 |
|---|---|
| `ApplicationApi.requestDelete()` / `confirmDelete(token)` | 签名与前端契约不变 |
| `application.ts` | 记录挑战签发墙钟 `activeChallengeIssuedAt`；确认时保留原有 token/一次性/身份/revision/期限预检；`CLOCK_ERROR`/回拨到状态 highWater 之前的安全拒绝；通过 `formalSave.clearAuthorized(binding, authorization)` 传递 `{token, issuedAt, expiresAt, now}` |
| `save-repository.ts` | 新增内部 `DeleteAuthorization` 与 `clearAuthorized()`；`clear(binding)` 公共行为不变；锁内顺序为扫描 → IO 检查 → generation/证据绑定核对 → **同步采样可信墙钟并检查 `issuedAt ≤ now ≤ expiresAt`** → 构造墓碑 → 立即写墓碑；检查与首次写入之间没有未保护的异步操作 |
| `SaveRepository` 公共接口 | 未修改；BE-008 冻结消费者不受影响 |

边界语义：

- `now == expiresAt`：允许；
- `now > expiresAt`：`CONFIRM_REQUIRED`；
- 非法时钟或 `now < issuedAt`：`CONFIRM_REQUIRED`；
- 合法墓碑写入已开始后跨越有效期：事务安全完成；
- 过期拒绝：零墓碑、零槽/历史/事务清除、generation 不变、资产不变、不进入 DELETED、原 token 不续期。

同一有效区间内的外部时钟回拨属于纯客户端不可判定边界（接口 19 §10）；任何确认失败后 token 已消费，必须重新申请。

## 3. 验收

| 用例 | 断言 | 结果 |
|---|---|---|
| DELETE-AUTH-T01 | 无竞争正常删除，DELETED，旧 token 重放拒绝 | PASS |
| DELETE-AUTH-T02 | 有效期内入队、锁等待到 `expiresAt+1`：`CONFIRM_REQUIRED`，全部文件字节不变，仍 RUNNING/VALID | PASS |
| DELETE-AUTH-T03 | 获锁后证据读取期间跨过期限：拒绝且零写 | PASS |
| DELETE-AUTH-T04 | `wall == expiresAt` 成功；`+1ms` 拒绝 | PASS |
| DELETE-AUTH-T05 | 过期后回拨/非法时钟不复活 token；仓库级 `issuedAt > now` 拒绝 | PASS |
| DELETE-AUTH-T06 | 过期后重新申请新 token 正常删除 | PASS |
| DELETE-AUTH-T07 | 墓碑写入开始于有效期、完成于过期之后：安全 DELETED | PASS |
| DELETE-AUTH-T08 | 可核实身份的 FROZEN 删除仍工作；C04 全权威损坏仍拒绝授权 | PASS |

原始探针 R-A05（`reports/backend/BE-009-R2/evidence/review-probes-r2.log`）由失败转为通过。

## 4. 证据

- `tests/backend/be-009/delete-authorization.test.ts`
- `evidence/verify-be009.txt`
- `evidence/review-probes-r2.log`
