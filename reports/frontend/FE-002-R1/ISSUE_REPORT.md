# FE-002-R1 问题整改报告（ISSUE_REPORT）

## 1. 本轮整改闭环清单（Codex 3 项 P1）

| 编号 | 严重度 | 原问题 | 实际根因 | 红证据 | 绿证据 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| `FE002-R1-01` | P1 | 正式 Web 与微信包包含可执行开发/Mock/故障注入/S0 模块及测试隐藏标签 | Cocos 全量编译 `assets/scripts/`；`WeChatClockProvider` 混入 `VirtualClockProvider`；`GameTheme` 硬编码 `DEV_KEY_LABELS`；`build-cocos.mjs` 未隔离工程构建 | `evidence/red/red-build-isolation-audit.json`（正式包检出 15 个禁用模块、25 个禁用标记，exit 1） | `evidence/green/green-build-isolation-audit.json`（3 目标 PASS；`web-mobile` 25 文件 / 2,518,397 B，`wechatgame` 37 文件 / 2,449,871 B）；`evidence/green/negative-old-candidate-audit.json`（旧候选检出 18 模块/26 标记 FAIL，exit 1） | 已整改自验（待复审） |
| `FE002-R1-02` | P1 | 删档并显式新开后，旧购买信封被接受并将新档金币从 300 扣至 290；重试缺发布后状态核验 | `dispatchCommandWithEnvelope` 直接接受裸 `CommandEnvelope` 且缺少来源绑定、不可变快照、世代撤销及 Phase 3 实时核验 | `evidence/red/red-controller-replay-probe.json`（`reproduced300To290: true`，`forwarded: 1`） | `evidence/logs/06-fe002-r1-11.log`（`R1-02-01`..`R1-02-10` 全部 PASS；跨世代 0 次 `app.dispatch`，金币保持 `300`，不变量全守） | 已整改自验（待复审） |
| `FE002-R1-03` | P1 | BE-008 返回 `FROZEN/CONCURRENT_RECOVERY_STATE_CHANGED` 携带新预览后，界面禁用 `BtnSaveConfirmCorrupt` 并误启 `BtnSaveRecoverStd` | `FormalAppController` 多处硬编码 `reason === 'TX_STATE_CORRUPT'` 联合判断缺失；`SaveAndReportsPanel` 未作废过期确认框 | `evidence/red/red-corrupt-drift-ui.json`、`evidence/red/red-drift-disables-reconfirm.png`（`BtnSaveConfirmCorrupt.enabled=false`, `BtnSaveRecoverStd.enabled=true`） | `evidence/green/ui-corrupt-drift/green-corrupt-drift-ui.json` + 3 张实点击截图（`A -> B -> C` 真鼠标点击直接确认恢复至 `RUNNING/READY`）+ `R1-03-01..08` PASS | 已整改自验（待复审） |

---

## 2. Codex P2 问题登记（不在 FE-002-R1 整改范围，按指令保留）

依据授权书“本轮仅针对三项阻塞问题进行整改及必要回归，不重新开发 FE-002，不扩大业务范围”，以下 Codex 审核记录的 5 项 P2 问题如实保留登记，不在本轮顺带改动：

- `FE002-R1-03`（原清单 P2）：连续扩容鱼缸槽位旧档位提交问题（待设计确认槽位下一档公开投影）。
- `FE002-R1-04`（原清单 P2）：确认层背景输入穿透与保护报价滞留（待后续 UI 专项）。
- `FE002-R1-05`（原清单 P2）：`onListenerError` 抛异常时锁住命令通道（待后续控制器专项）。
- `FE002-R1-06`（原清单 P2）：原 FE-002 报告矩阵命名与覆盖表述差异（历史报告保持不动；本轮 R1 报告严格使用真实契约名与分层统计）。
- `FE002-R1-07`（原清单 P2）：仓库查询失败显示成空仓提示（待后续面板专项）。

---

## 3. 阻塞与未执行门禁

- **微信开发者工具运行态与真机（Android / iOS）**：`NOT_RUN`（本机无微信开发者工具 CLI 与真机测试设备；微信端仅完成静态构建产物与完整模块隔离审计）。
- **BE-009 真实三槽持久化与离线补算**：`BLOCKED`（后端 DeepSeek 正在独立执行 `BE-009-R1`，本轮严格禁止接入未冻结代码）。
- **BE-010 真实激励广告发奖与 ISS-005 正式配置**：`BLOCKED`（等待后端与设计交付）。
- **契约变更需求**：`无`（三项 P1 均在当前冻结契约内解决，未发生 `CONTRACT_BLOCKED`）。
