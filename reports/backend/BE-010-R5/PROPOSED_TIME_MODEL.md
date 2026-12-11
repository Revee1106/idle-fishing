# BE-010-R5-A2-F07-R4 · 统一逻辑时间模型候选（设计收口；RV6 CP2 修订，非 FROZEN）

- **状态**：`BE-010_F07_R4_DESIGN_CANDIDATE`（待独审；替代 R3 冲突条款）
- **固定 R4 基线**：`1f45ee02…`（源码 `5d380120…`）
- **MODE 权威**：[R5_B_DESIGN_BASELINE.md](R5_B_DESIGN_BASELINE.md) §1–§4；详细转换：[STATE_TRANSITION_SPEC.md](F07-R4/STATE_TRANSITION_SPEC.md)

---

## 1. 三种候选方案与结论（历史保留，不变）

- **方案 A（双锚点+同步契约）**：放弃——结构上仍允许双轨失步。
- **方案 B（统一逻辑时间协调器）**：**采用**——单一 `(logical, mono, wall)` 基座，业务/广告共用直线。
- **方案 C（提交后追平循环）**：放弃——写放大、破坏报告终点、不解决责任丢失。

## 2. 方案 B 状态机（R4 终版）

```
mode ∈ { PROVEN_FOREGROUND, BACKGROUND_AWAY, UNPROVEN_CURSOR_ONLY }
PF: active{L,m,w} + anchors[]（≤64）；业务 T=max(L,C)、广告 L
BA: suspended{L,m,w} + away{startedAt,startWall,startMono,claimVersion}；
    后台回调仅 away（墙钟轴 + 双门禁），SHOW 后由 resume 重建
UN: fallback{C,m} 仅相对推进；广告按 R4 UNPROVEN 契约（createdAt=C、回调不可信）
ledgers: advanceLedger（来源链）/ basisLedger（投影来源）仅内存、有界
```

### 2.1 合法基座来源（穷举）

新建存档同刻；正式恢复 `adBasis`；`!offline` 精确 `C==w`；自定义精确首建对齐（同任务同样本）；同身份 `suspended` 投影。其余 UNPROVEN。"时钟看起来正常"不是证明。**RV2-P1-01：恢复入口门禁与首次 `target` 锁定必须使用同一次入口采样 `(snapMono, snapWall)`；后续 sub-step 的 m/w 不得重新决定 target。**

### 2.2 三个判断顺序（统一，非按 δ 数值分档）

1. **BE-009 在线门禁** `H-w>tol` → `CLOCK_ERROR`（业务阻断）；**恢复门禁** `w<H` → 恢复 `CLOCK_ERROR/ERROR`。
2. **广告证据门禁** `|Δm-Δw|>tol` 或 `m<m0` → 仅广告降级（`broken/UNPROVEN`），普通业务继续。**RV4-P1-02：观察到交叉偏差超容差时，在途 PROVEN 请求立即 `broken`，后续回调/看门狗不得无依据恢复证据；普通业务采样仍按 PF-1a 推进。**
3. **业务偏移** `δ=C-L(m)`：记录 `e0`；`δ>0` 只要求来源（ledger/报告/投影），**不因数值大而降级**；广告始终取 `L`；`createdAt=L(m_b)≤C`。

### 2.3 `resume/project`

`source=basis??active??suspended`；`project` 失败 → 保留 `suspended`、UN；成功后新世代、关闭旧世代、`basisLedger` 记录。正式恢复每次 SHOW 重锚；自定义多次投影累计 `e0`，PF-1b 失败即降级。

### 2.4 恢复期广告仲裁（REV-04/08）

- 恢复子步骤顺序：`FINAL → RESUME → CONCLUDE → MIGRATE`（RESUME 先行，`adClockNow` 可用请求直线/新基座）；
- 前台在途 PROVEN 请求：`adClockNow` 无证据 → **`AD_ABANDONED` 有界终态**（不再无限 `SHOWING`）；`>expiresAt` → `AD_EXPIRED`；
- 回调登记固定优先（D-15）；跨世代使用请求创建直线；单调重置后回调经 `away`（墙钟）或 `UNVERIFIED`。
- **RV5-P1-02：SHOW 通知只翻转可见性/版本，不结束 `away`；在匹配的 `resume` 之前到达的可信回调仍按 `away` 墙钟轴映射（前台 restore 未完成也成立）。**

### 2.5 `adoptLoaded` 同身份 vs 换代

- 同身份（epoch+generation 一致）：**不重置**基座；`m<active.m` 降级 UN（R5-AUDIT-03 修复）。
- 跨身份/冷启动：`clear()` → UN；活动广告按端口区分（正式 `AD_ABANDONED`/重放；自定义保持 SHOWING 至超时/回调不可信）。

## 3. 禁止清单（R4 复核）

不修改 `requestTimeoutMs`；不重开/顺延窗口；不以队列处理时刻替代接收时刻；不夹取 `completedAt`；不将历史 `C` 无条件绑定当前采样；不将未验证墙钟视为可信业务时间；不拒绝恢复期合法回调；不扩大 `clockToleranceMs`；不改 BE-009 三槽/`SaveEnvelope`；不改冻结经济/离线规则；**不**用新世代 `L` 直接服务旧请求（R3 缺陷）；**不**跨轴比较 `start>b`（R3 缺陷）。

## 4. 与验收的映射

`INV-T01..T14` 见 [INVARIANT_VERIFICATION_MATRIX.md](INVARIANT_VERIFICATION_MATRIX.md)；新增场景 `ACC-*` 见 [IMPLEMENTATION_ACCEPTANCE_PLAN.md](IMPLEMENTATION_ACCEPTANCE_PLAN.md) §5–§7；模型证据（CE/LC/MUT/INV 探针/枚举）见 `F07-R4/model/evidence/`。本设计不声称 R5-B 运行时通过。
