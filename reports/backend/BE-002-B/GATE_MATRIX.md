# BE-002-B G1/G2/G3 门禁矩阵

生产候选：`fix/be-002-b`（P1 `c93e350` → P2 `22a1faa` → P3 `fc8e608` → P4 本提交）。环境：Node v24.20.0 / V8 13.6.233.17-node.53 / Windows 10.0.19045 x64。

## G1（本轮必须全部通过）

| 门禁 | 入口 | 数量与结果 | 证据 | 状态 |
|---|---|---|---|---|
| G1-01 D01 认证与真实配置拒绝（X01–X02） | `span-certification.test.ts`；`rework02-invariants` R2-N05/X01/X02；真实 RELEASE 校验 | 13 必需向量 + 4602 点 oracle 4/4；X01 n=2、X02 n=11/n=100 真实入口拒绝/接受逐项通过 | `p4-span-oracle.txt`；`p4-verify-be001.txt` | **PASS** |
| G1-02 D03/D04 原语与双包一致性（X03–X04） | `math-golden.test.ts`；`curve-consistency.test.ts` | ratio 44 向量 10/10；curve 62 查询+5 ±0+8 非有限+10 扫描 10/10；双包 6/6（逐位 Object.is、静态最大、失败语义） | `p4-math-golden.txt`；`p4-joint-curve.txt`；`pre-fix-golden-failures.json` | **PASS** |
| G1-03 阶段工作、广告预检、WorkBound 组合（X04–X08） | `stage-work-quantization.test.ts` 真实 RELEASE；R2-N07 修订 | 12/12；前后对照 8 例（三阶段 1e12、广告 1e10、未认证、物理必败翻转；合法夹取/恢复/永久排除保持） | `p4-verify-be001.txt`；`configapi-before-after.json` | **PASS** |
| G1-04 D05/D06 原语、黄金资产与 v2 比较器（X07–X11） | `cross-runtime.test.ts`；`time-golden.test.ts`；`run-node.mjs` | 6/6 RNG 逐位；52 抽样结构/诊断；7 条 alpha=1 精确；12/12 独立黄金；硬门禁 `hardGatesPassed:true`（digest `907e22c4`）；time 8/8（28 量化 + 29 时间 + 4 调度 + 边界扩展） | `p4-cross-runtime.txt`；`cross-runtime-gates.json`；`p3-be002-full.txt` | **PASS** |
| G1-05 全量回归、类型、构建、依赖与配置版本 | `verify:be001`、`verify:be002`、`typecheck`、`build:cocos`、`typecheck:cocos`、联调测试 | BE-001 154/154、BE-002 85/85、联调 6/6；全部退出码 0；package/lock/contracts/index 无漂移；版本不变 | `p4-verify-be001.txt`、`p4-verify-be002.txt`、`p4-typecheck*.txt`、`p4-build-cocos.txt`、`p4-git-scope.txt`、`SCOPE.md` | **PASS** |

G1 结论：五项全部通过；本轮生产整改可交付独立审核。

## G2（需要业务模块，尚未具备）

| 门禁 | 状态 | 说明 |
|---|---|---|
| G2-01 M05 正式重量抽样（方案 C） | `NOT_RUN` | 生产 M05 尚未实现；本轮只交付测试侧候选验证资产与 58+12 黄金。 |
| G2-02 M03/M06/FSM、节点、事务、恢复 | `NOT_RUN` | 首失败、节点同刻、拆分守恒、替代恢复实际路径等均待业务模块；配置侧规则与验收资产已就绪。 |

## G3（发行前验收）

| 门禁 | 状态 | 说明 |
|---|---|---|
| G3-01 跨运行时数学与抽样硬门禁 | `NOT_RUN`（目标端） | Node 侧已通过；Cocos Web、微信 Android/iOS JSC 未运行。D01 认证器只要求配置部署环境（当前 Node）验收。 |
| G3-02 非 alpha=1 最终差异逐项裁决 | `NOT_RUN` | 无目标端报告；比较器已禁止自动放行并保留诊断层。 |
| G3-03 24h/单切片性能与连续=切片 | `NOT_RUN` | 完整业务未实现；仅专项微基准（`EVIDENCE/perf-be002b.*`）。 |
| G3-04 开发包整包、版本与旧档路径 | `NOT_RUN` | 首次发行前方案 A，无历史包/存档对象；仓库无正式内容包，已按缺件登记。 |

## 专项性能（非门禁，仅供参考）

`EVIDENCE/perf-be002b.json`：Node v24.20.0，2000 预热、41 批。中位数：ratio 普通 92 ns、溢出回退 2.4 µs；lerpCurve 段内 39 ns、缩放分支 42 ns；certifySpan 典型 1.2 µs、n=11 边界 6.1 µs、n=2 边界 14.5 µs；完整 RELEASE 配置校验 1.96 ms/次；roundMicro 76 ns、actionRateMicro 16 ns；24h 连续积分 222 ns、32 切片合计 11.2 µs；completionTimeMs 216 ns。微基准不构成 24h/单切片业务性能结论。

## 状态汇总

- G1-01…G1-05：**PASS**
- G2-01、G2-02：`NOT_RUN`
- G3-01…G3-04：`NOT_RUN`
- 结论：`BE-002-B_IMPLEMENTED_READY_FOR_REVIEW`（仅指本轮生产整改与 G1 门禁；不宣布 BE-002 / IF-002 整体通过）。
