# BE-010-R5-A2 · 待办清单与收口记录

- **当前状态**：`BE-010_R5_A2_F07_DESIGN_REWORK_READY_FOR_REVIEW`（设计返工待审，**非 FROZEN**）
- **原 R5-A 证据门禁**：`BE-010_R5_A_EVIDENCE_BLOCKED` → **已解除**
- **固定候选基线**：`1f45ee0294db8131a9160644ef4409f6498b8119`（R4 源码 `5d380120cdb4b39801c2265f0858feb801f1a508`）

---

## 1. 原 A1 待办事项关闭情况

| A1 待办 | 状态 | 证据 |
|---|---|---|
| 缺失的原审核工作区与输出目录 | **已恢复（只读）** | `E:/idle-fishing-review-be010-gemini-r4`（HEAD `1f45ee0`，干净）；`E:/idle-fishing-review-output/BE-010-R4-FINAL-REVIEW-GEMINI` |
| 原 61 项证据摘要哈希核验 | **完成** | `evidence/gemini-r4-original/original-materials` 内 `sha256sum -c` → `61/61 OK` |
| 原 `probe-r4-independent.test.mjs` 复跑 | **完成** | `evidence/gemini-r4-original/reproduction/`：`11 tests / 5 pass / 6 fail`，与原日志一致；仅 6 处路径适配 |
| `IND-A1～A4`、`IND-B1 direct/provider` 核实 | **完成** | 失败集合与关键时间戳逐项一致（见 `ORIGINAL_PROBE_REPRODUCTION_REPORT.md`） |
| `R5-AUDIT-02/03/04` 最小独立验证 | **完成** | `evidence/design-probes-a2/`：3/3 RED |
| 五项设计收口 `R5-DESIGN-01～05` | **完成** | `TIME_COORDINATE_PROOF.md`、`LIFECYCLE_TRANSITION_DESIGN.md` §5–§7、`BACKGROUND_INTERVAL_OWNERSHIP_MATRIX.md`、`DESIGN_REVIEW_RESPONSE.md` |
| 设计文档终校 | **完成** | 10 份原文档已更新；额外 4 份已生成 |
| 零生产源码/契约/配置/测试断言改动 | **保持** | 本轮仅 `reports/backend/BE-010-R5/` 与 `evidence/` |

---

## 2. 仍未关闭的事项（不阻塞设计审核，进入 R5-B）

1. **R5-B 生产实现尚未授权**：本阶段完成设计与复审定点修订；`e0/δ` 关系、AHEAD_GAP、UNPROVEN 兼容、责任算法等需在 R5-B 实现后验证。
2. **平台/真机门禁**：微信真实广告 SDK、真实时间采样、真机文件系统、24h 性能、平台数据清除、发行专项、`ISS-005`、可靠存储锁、`IF-012` 继续 `NOT_RUN`。
3. **历史 `R-A10`**：按 D02 保留原失败，不修改。
4. **`BE10-OBS-A`**：维持非阻断观察项；`R5-AUDIT-01/02` 不以它为整改依据，也不重新打开热切配置支持。

---

## 3. 剩余风险（设计层面）

| 风险 | 说明 | 处理 |
|---|---|---|
| `AHEAD_GAP` 真机少见 | `δ` 只在墙钟/单调边界的已提交事务中出现；Node 红测可构造，真机难复现 | R5-B 用受控时钟 + 物理槽断言；不放大容差 |
| `UNPROVEN` 恢复门禁 | 必须证明"时钟正常不等于证据" | `IND-C2` 已有证据；R5-B 补 `ACC-UNPROVEN-*` |
| `SAVE_UNCERTAIN` 双开 | 写可能已落盘 | 恢复先读物理最新槽再决定合成/复用；`ACC-UNCERTAIN-*` |
| 自定义端口离线结算 | `OFFLINE_SETTLING` 属既有门禁 | 不在本阶段扩展；仅保证责任不丢失、广告坐标恢复 |
| 迁移窗口 | `AUDIT-02` 已红测，需实现 L3 门控 | `ACC-MIGRATE-01..03` + `r2-version` 5/5 |

---

## 4. R5-A2 收口条件核对

1. 原始审核包全部读取并登记哈希 — **是**；
2. 原探针在固定 R4 独立环境真实复跑并记录差异 — **是**；
3. 10 份设计文档结合原始证据终校、A1 `PROVISIONAL` 假设已核实或修正 — **是**（`TIME_MODEL_ANALYSIS.md` §4、`PROPOSED_TIME_MODEL.md` §3、`LIFECYCLE` §5）；
4. 零生产源码、零契约/配置/BE-009、零现有测试断言改动 — **是**；
5. 提交并推送 R5-A2 收口报告 — 见 `PROGRESS.md` 与提交记录（网络受限时如实报告远端状态）。

**结论**：`BE-010_R5_A_DESIGN_READY_FOR_REVIEW`；等待项目负责人设计审核与 R5-B 正式授权，不自行进入 R5-B。
