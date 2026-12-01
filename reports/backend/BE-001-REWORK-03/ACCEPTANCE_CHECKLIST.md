# BE-001-REWORK-03 逐项验收清单

基线 `4ea4b1c0d1540e406d9a2b8acc94c5834edfb1fc`；工作区 `E:\idle-fishing-be001-rework03`（`dev/be-001`）。
本清单为交付自检；正式验收由公司 LLM 冻结候选后独立裁断。

## 1. 身份、隔离与范围

- [x] 归档已完整读取（CODE_REVIEW / DEFECT_CLOSURE_VERIFICATION / TEST_VERIFICATION / ISSUE_DISPOSITION / r3-audit.mjs / r3-oracle.py 及结果文件），确认 REWORK 结论与四项缺陷后才开始修改。
- [x] 独立克隆自固定候选；首次检出前设置 `core.autocrlf=false`、`core.longpaths=true`；HEAD = 固定候选 SHA `4ea4b1c...`。
- [x] 未在 R3 审核工作区或其他历史工作区修改；基线构建工作区仅只读执行探针。
- [x] 生产代码仅修改 `packages/game-config/src/semantics.ts` 与 `packages/game-config/src/json-schema.ts`；未修改契约、冻结设计、工作包 A、S0、根构建配置、锁文件、前端、历史夹具与 R1/R2/R3 证据。
- [x] 未启动 BE-002。

## 2. 四项整改

- [x] **R3-N01**：`evalPotentialAtom` 不再将 `STAT LTE` 折叠恒真；GTE 0 恒真保留；无上界证明的 LTE/EQ 保持 `unknown`；`evalInitialAtom` 零改动；两个合法钓位反例与重型鱼种 fight 漏检反例均闭环；恒假种群仍排除；天气/日相/装备条件保守；unknown 未被用于证明必然成立。
- [x] **R3-N02**：`maxPiecewiseYInRange` 按 `lerpCurve` 端点夹取求实际重量闭区间最大值；左右域外、单点常量、部分重叠、全区间覆盖、内部峰值、最小合法区间与退化单克区间、零额外时间、等于/超过硬时限全部实测；500000ms 单点反例命中 `CFG04_STAGE_WORK@/config/timing/fight`；工作量/微单位/硬上限规则与曲线定义域未改。
- [x] **R3-N03**：`selectBranchByConst` 要求分支全部自有 const 匹配且唯一才走快速路径，否则完整 oneOf；未调整分支顺序；合法 EXTRA/DISCOVERY（共享 AFTER_SETTLEMENT）等五类事件通过；错误 category、错误/缺失 trigger、交叉非法字段、其他判别联合与未知标签诊断全部通过；32 层/1024 节点与 33/1025 预算边界精确；Python `Draft202012Validator` 33/33 一致。
- [x] **R3-N04**：`speciesBounds`/`gradeBounds`/`colorBounds` 增加 `maxPositive`；`{0,0}` 拒绝且 `CFG03_BOUNDS` 路径准确；`{0,2}`、`{2,2}` 合法；活动度既有规则与显式零权语义保持。

## 3. 测试门禁

- [x] 原 9 条工程命令全部 EXIT=0（`evidence/logs/01..09`）。
- [x] BE-001 137/137（原 106 + 新增 31）。
- [x] S0 82/82。
- [x] 公共契约 172 导出消费 PASS（NodeNext/Bundler，4/4 负向断言）。
- [x] R1 48/48 场景 + 32 项精确诊断匹配。
- [x] R2 33 行增量 0 expected/actual mismatch。
- [x] R3 原始反例：基线 9 处 MISMATCH → 整改后 16/16 MATCH（门禁 before EXIT=1 / after EXIT=0）。
- [x] R3 33 项标准 Schema 对照：32/33 → 33/33（门禁 before EXIT=1 / after EXIT=0）。
- [x] 原 34 项高精度参考回归：34/34 一致。
- [x] 新增回归全部断言真实校验器结果与完整路径；未删除或弱化既有断言；expected/actual 不一致均导致非零退出。
- [x] 每项整改完成相邻边界自审并实测（`SELF_REVIEW.md` + `evidence/logs/16-self-review-probes.log` 37/37）。

## 4. 交付规范与硬停

- [x] 报告目录 `reports/backend/BE-001-REWORK-03/` 包含 IMPLEMENTATION_REPORT、DEFECT_CLOSURE_MATRIX、TEST_REPORT、SELF_REVIEW、ISSUE_REPORT、ACCEPTANCE_CHECKLIST、EVIDENCE_MANIFEST.sha256、evidence/。
- [x] 新生成文本全部 LF（全目录 CR 扫描 0 命中）。
- [x] `EVIDENCE_MANIFEST.sha256` 按原始文件字节生成并自检通过（清单自身 SHA-256 见交付说明）。
- [x] 未 commit、未 push、未 merge、未移动任何远程分支；未宣布正式验收通过。
- [x] ISS-R02-01 / ISS-R02-02 / ISS-R02-05 状态按裁决维持并登记。
