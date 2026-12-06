# BE-010 · 验收矩阵（实际覆盖）

- P=PASS（自动化）；PARTIAL=部分覆盖/仅设计或单测；NOT_RUN=未执行。
- 测试文件：`tests/backend/be-010/phase0-feasibility.test.ts`、`ad-flow.test.ts`、`repo-and-recovery.test.ts`。

## 1. AD-T 系列（20 号）

| ID | 场景 | 结果 | 证据 |
|---|---|---|---|
| AD-T01 | 重复 COMPLETED、CANCELLED、FAILED | P | `DUPLICATE`、`FAILED`、CREATE 取消 |
| AD-T02 | 配额满/基础饵/未知权益不调用 SDK | P | BE-008 R2-01B/D/F + 资格测试 |
| AD-T03 | 加速追加不叠乘 | P | `SPEED: active speed` |
| AD-T04 | 永久 20h+临时 3h+2h=4h | P | `EXTENSION` |
| AD-T05 | GOLD 锁值领取一次 | P | `GOLD` |
| AD-T06 | 高级饵共享日限/跨日发起日 | PARTIAL | `BAIT` 覆盖共享配额；跨日专项未单独跑 |
| AD-T07 | 播放期间库存预留 | P | `BAIT` + BE-006 `start` 预留 |
| AD-T08 | COMPLETED 崩溃恢复/REWARDED/SHOWING | P | `RECOVERY`、`COLD`、`TIMEOUT-REPO` |

## 2. PRE M1～M9

| 组 | 结果 | 说明 |
|---|---|---|
| M1 状态转换 | PARTIAL | CREATED/SHOWING/COMPLETED/REWARDED/FAILED/CANCELLED 均有路径；极快回调 `CREATED→COMPLETED` 代码支持，未单独专测 |
| M2 命令准入 | P | 19 类全部 `AD_IN_PROGRESS`；幂等重放由 BE-008 覆盖 |
| M3 五类权益 | P | SPEED/EXTENSION/GOLD/BAIT/RESET 成功+失败/超时 |
| M4 故障恢复 | PARTIAL | COMPLETED/冷启动/真实三槽超时；不确定提交注入未单独跑 |
| M5 时间/业务日 | PARTIAL | 时间映射单测+超时；跨业务日专项未单独跑 |
| M6 BAIT 预留 | P | 应用兑现 + 核心预留测试 |
| M7 前后台/迁移 | PARTIAL | 恢复顺序代码+COMPLETED；配置变化专项未单独跑 |
| M8 不变量 | P | 仓库伪造拒绝/精确接受；终态字段校验 |
| M9 回归 | P | 见 `TEST_REPORT.md` |

## 3. PRE-R2 增量

| 组 | 结果 |
|---|---|
| TC（时间） | P（Phase 0 5 项） |
| TA（仲裁/看门狗） | PARTIAL：正常超时/超时仓库 PASS；看门狗真实定时器未专测 |
| TR（预留） | P |
| TV（确定性验证） | PARTIAL：五类直接权益 + 伪造/精确仓库 PASS；级联/容量 1/2/3/AD 裁剪未专测 |
| TE（EXTENSION） | P |
| TG（恢复顺序） | PARTIAL：COMPLETED 恢复 PASS；配置变化顺序未专测 |

## 4. 说明

未达到 P 的项已在 `ISSUE_REPORT.md` 登记；不影响已实现核心协议，但独立审核应据此决定是否需要补充测试。不得将 PARTIAL 视为已通过。
