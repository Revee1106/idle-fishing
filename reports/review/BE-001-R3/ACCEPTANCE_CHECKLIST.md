 BE-001-R3 逐项验收清单（ACCEPTANCE_CHECKLIST）

候选对象：`candidate/be-001-rework02`（`4ea4b1c0d1540e406d9a2b8acc94c5834edfb1fc`）。最终结论：**REWORK**。

## 1. 候选身份、隔离与范围

- [x] 固定候选 SHA `4ea4b1c0d1540e406d9a2b8acc94c5834edfb1fc` 与远程 `candidate/be-001-rework02` 及公司 LLM 冻结报告完全一致。
- [x] 唯一父提交为 `0e21bdf934c0ac74e6d93934496405bbf4d9970b`。
- [x] 审核工作区 `E:\idle-fishing-r3-be001` 为干净 detached HEAD，全部 558 项历史跟踪文件零修改（见 `evidence/zero-modification-proof.json`）。
- [x] 公共契约两份文件 blob 均为 `9339334b866627a024ace505c0ecf560cf5c92d2`，与 `250f377f` 零差异。
- [x] 工作包 A、冻结设计（`94a306f2`）、S0 实现及测试、根构建配置与锁文件、R1/R2 审核归档与 REWORK-01 报告零修改。
- [x] REWORK-02 证据清单 73/73 原始字节 SHA-256 匹配，清单自身 SHA-256 为 `3b3f5593eead848ce2bb4d3d213a72c29147c450ff3dca891ff14f9fd2c8be98`。
- [x] 未提前实现 BE-002。

## 2. R2 十项发现复验

- [x] **R2-N01（完整不可变性）**：CLOSED。首次与幂等注册、查询与失败无副作用全部通过。
- [ ] **R2-N02（Schema 执行一致性）**：**OPEN（R3-N03 P1）**。继承属性修复通过 25/25；但 `selectBranchByConst` 导致所有合法 `DISCOVERY` 事件被拒，与 Draft 2020-12 存在差异（32/33）。
- [x] **R2-N03（初始生态事实）**：CLOSED。`POSITION_DISCOVERED` 恒 `false`，初始事实符合文档 18 §1。
- [ ] **R2-N04（初始/常规静态资格）**：**OPEN（R3-N01 P1）**。`evalPotentialAtom` 对 `STAT LTE` 折叠为 `true`，导致 `NOT(STAT(..., 'LTE', N))` 被误判为永久不可满足（误拒 `CFG02_EMPTY_POOL` 且绕过 `maxFightBaseMs`）。
- [x] **R2-N05（离散抽样数值边界）**：CLOSED。直接调用 `dist/index.js` `validateConfig` 对比 100 位 Decimal 34/34 一致。
- [ ] **R2-N06（Bounds 定义域）**：**OPEN（R3-N04 P2）**。负活动度与 `{0,0}` 活动度已拒、合法 `min=0` 已保留；但 `speciesBounds`/`gradeBounds`/`colorBounds` 仍接受 `{min:0,max:0}`。
- [ ] **R2-N07（时间阶段可完成性）**：**OPEN（R3-N02 P1 / R3-N01 P1）**。`maxPiecewiseYInRange` 在曲线节点全在 `[minWeightG,maxWeightG]` 外侧时返回 `0`，单点常量 `500000ms` 曲线绕过 `CFG04_STAGE_WORK`；叠加 R3-N01 漏检。
- [x] **R2-N08（临时种群引用）**：CLOSED。外层 `regionId`、事件一致性、内嵌位置归属、水域、ID 唯一、重叠与条件作用域均生效，合法共享 `stackGroup` 保持通过。
- [x] **R2-N09（JSON Pointer）**：CLOSED。`a~/b` → `/a~0~1b` 在 `inspect`/`validate`/JSON_TEXT/pack/Dict 均成立，`byDay`/`byWeather` 保持精确。
- [x] **R2-N10（实验映射隔离）**：CLOSED。`runConfigValidation`/`ValidationOptions` 已退出公开面与声明，`package.json exports` 仅 `["."]`，底层对 `RELEASE` 强制正式空映射。

## 3. 原 17 项缺陷与回归

- [x] R2 已关闭 9 项（D02、D03、D06、D11、D12、D13、D14、D15、D16）回归保持 CLOSED。
- [x] 本轮新关闭 4 项（D01、D04、D10、D17）。
- [ ] 仍有 4 项未完全关闭：**D05（R3-N03）、D07（R3-N01）、D08（R3-N04）、D09（R3-N02/R3-N01）**。
- [x] 工程与回归基线可复现：BE-001 106/106、S0 82/82、WP-A 172/172、R1 48/48 + 32 精确诊断、R2 33/33 0 mismatches。
- [x] REWORK-01 原 7 项适配 + REWORK-02 2 项适配全部审查并 ACCEPTED。

## 4. 未决事项裁决与交付规范

- [x] `ISS-R02-01`、`ISS-R02-02`、`ISS-R02-05` 已在 `ISSUE_DISPOSITION.md` 逐项裁决并附实证。
- [x] 本目录全部新生成文本采用 LF，无 CR 字节。
- [x] `EVIDENCE_MANIFEST.sha256` 按原始文件字节计算并全量自检通过。
- [x] 未修改候选源码、测试断言或历史证据；未 commit、push、merge 或启动 BE-002。
