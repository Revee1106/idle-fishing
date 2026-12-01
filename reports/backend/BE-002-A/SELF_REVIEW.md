# BE-002-A 自审

按任务 §12 逐项回答，附源码位置与测试依据。

## 1. 随机算法及随机调用次数是否与文档完全一致？
是。
- 核心 `next32` 与文档 19 §3 逐行一致：`r=imul(rotl(imul(s1,5),7),9)`、`t=s1<<9`、`s2^=s0;s3^=s1;s1^=s2;s0^=s3;s2^=t;s3=rotl(s3,11)`。源码 `packages/game-core/src/random/xoshiro.ts:64`。
- 种子派生：FNV-1a（初值 0x811c9dc5，乘 0x01000193，对 UTF-8 字节）；`z=rootSeed^fnv`；4 次 `z=(z+0x9e3779b9)>>>0` 后 `mix32`（0x85ebca6b、0xc2b2ae35）；全 0 则 s0=1。`xoshiro.ts:21`（fnv）、`:42`（derive）。
- U53：首次 `>>>5`、二次 `>>>6`，`(a*2^26+b)/2^53`，每逻辑抽样两次 next32。`xoshiro.ts:84`（u53FromTwoNext32）、`:91`（nextU53）。
- 依据：`random-golden.test.ts`（RNG-01 冻结向量、U53 黄金、`each logical sample consumes exactly two next32 calls`）。

## 2. RNG 状态是否存在输入污染、继承属性或共享可变数组？
不存在。
- 纯函数、不修改输入；仅 `Object.keys`（自有键）遍历，存在性用 `hasOwnProperty`。`random-api.ts:58`（drawU53）、`assertStreamsContainer`。
- 输出为全新对象与全新数组，各流数组互不共享。`random-api.ts` 拷贝循环。
- 依据：`random-validation.test.ts` 的 "input state is not mutated and can be deep-frozen"、"output ... never shares mutable arrays"、"an inherited stream property is not treated as an existing stream"、"a failed draw does not pollute the input state"。

## 3. 每次调用是否都验证 rootSeed？
是，`drawU53` 第一行即 `assertRootSeed(rootSeed)`，无论流是否已存在。`random-api.ts:59`。
- 依据：`an invalid rootSeed is rejected even when the stream already exists`。

## 4. 时间和工作量是否存在 number 精度泄漏？
否。
- 工作量/进度/累计用 BigInt（`natToBigInt`/`natFromBigInt`），序列化 Nat；`integrateWork` 用 BigInt 乘加与 BigInt ceilDiv。`time/work.ts:78`。
- 毫秒值经 `assertSafeMs`/`safeAddMs` 校验为安全整数；完成毫秒不可安全表示时报 `NUMERIC_LIMIT`（积分）或 `null`（`completionTimeMs`）。
- `roundMicro`/`mulNatByMultiplier` 对不可安全表示或超百万分量化范围报 `NUMERIC_LIMIT`。`math/numeric.ts:80`、`math/nat.ts`。
- 依据：`integrateWork: work beyond 2^53 uses BigInt exactly`、`safe ms helpers reject non-safe values`。

## 5. 零速率、已经完成及安全整数边界是否有真实测试？
有。
- 零速率：`zero rate never divides and never fabricates a completion time`。
- 已完成/已达阈值：`dt=0 is a no-op; already-satisfied work reports completion at the start`、`zero work threshold is satisfied at the interval start`。
- 安全整数：`safe ms helpers reject non-safe values`（`safeAddMs(MAX_SAFE_INTEGER,1) -> NUMERIC_LIMIT`）、`completionTimeMs ... null when unreachable/unsafe`。

## 6. 连续与分片推进是否严格一致？
是。
- `continuous and sharded integration agree at the same terminal boundary`：对固定分片、含零长度分片、不规则分片分别与一次连续推进比较 `done` 与首次完成毫秒，全部相等。
- 原理：未达阈值时 `done` 恒为精确整数，达阈值即夹紧；故任意分片在相同终止边界结果一致。

## 7. 新正式模块是否破坏 S0 兼容路径？
未破坏。
- `package.json#exports` 仅新增子路径，`.` 与 `./spike` 不变；`main`/`types` 仍指向 `dist/spike`。
- `dist/cocos/spike` 生成机制（`emit-cocos-mjs.mjs`）未改动，`npm run verify` 产出 `9 .mjs + 9 .d.mts`。
- 依据：`log-verify-s0.txt`（82/82 通过，cocos artifacts 9/9）。

## 8. 是否擅自实现了后续工作包的职责？
否。
- 未实现 `castWork`/`waitDemand`/`waitRate`/`prepareWork`，未实现状态机、环境调度、鱼种/个体/战斗/经济、ApplicationApi、完整应用时钟。
- `integrateWork` 仅为基础积分原语，返回 `reachedRequired` 但**不**结算 EMPTY/SUCCESS/FAILURE，也不判定业务阶段真正结束。

## 9. 是否修改已验收配置校验模块？
否。
- `packages/game-config/*`、`packages/game-config/src/semantics.ts` 未改（`git status` 为空）。
- ISS-007/ISS-008/ISS-009 未触碰、未宣称关闭（见 ISSUE_REPORT）。

## 10. 数学黄金向量是否有独立依据？
有。
- RNG-01 来自冻结文档 20。
- UTF-8 派生、U53 序列与边界来自**独立 Python 参考实现**（`evidence/gen_golden.py`、`evidence/gen_utf8.py`），硬编码进测试，与 TS 运行输出逐位一致；未由被测函数自产自证。

## 附加核对
- 禁止修改范围（contracts、docs、config、game-config、spike、apps/game-client、be-000/be-001）`git status` 为空；`src/spike/*` 与 HEAD 逐字节一致（sha256 相同）。
- 未提交、未推送、未合并；分支 `dev/be-002` 位于基线 `6115f52`。
