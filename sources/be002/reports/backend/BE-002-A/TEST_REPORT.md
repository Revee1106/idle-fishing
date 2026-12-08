# BE-002-A 测试报告

## 1. 环境

- 平台：Windows 10 x64（家庭电脑），Git Bash。
- Node.js 24.20.0 / npm 11.4.2 / TypeScript 5.9.3 / Python 3.12.6。
- 工作区：`E:\idle-fishing-backend`，分支 `dev/be-002`，HEAD `6115f52`（基线）。
- 依赖：已执行 `npm ci --ignore-scripts --no-audit --no-fund`；`packages/contracts` 已构建（类型解析需要）。
- 测试执行：Node 原生 `node --test`（TypeScript 原生类型剥离），测试直接以 `.ts` 源消费正式模块。

## 2. 命令、退出码与结果（canonical 顺序）

原始日志：`reports/backend/BE-002-A/evidence/log-*.txt`（每条末尾含 `EXIT_CODE=`）。

| 顺序 | 命令 | 退出码 | 结果 |
|---|---|---|---|
| 1 | `npm run build:contracts` | 0 | contracts dist 生成 |
| 2 | `npm run build` | 0 | game-core 编译至 dist（含新模块） |
| 3 | `npm run typecheck` | 0 | 零类型错误（含 be-002 测试进入类型检查范围） |
| 4 | `npm run test:be002` | 0 | **57/57 通过，0 失败** |
| 5 | `npm run typecheck:be002:consumers` | 0 | NodeNext + Bundler 平台无关消费者均通过 |
| 6 | `npm run smoke:be002:dist` | 0 | Node ESM 构建产物消费通过 |
| 7 | `npm run verify:be001` | 0 | **BE-001 137/137 通过** |
| 8 | `npm run verify` | 0 | **S0 后端 82/82 通过**；`build:cocos` 9 .mjs + 9 .d.mts；类型检查零错误 |

> 注：doc-20 门禁 `npm run build:contracts / build / test:be002 / verify:be001 / verify` 已按此顺序全部通过。`typecheck:be002:consumers` 与 `smoke:be002:dist` 为新增、用于证明材料三态消费，作为附加门禁一并执行通过。

## 3. BE-002 测试明细（57 项）

| 测试文件 | 用例数 | 覆盖要点 |
|---|---|---|
| `random-golden.test.ts` | 12 | RNG-01；RNG-02（1000+序列化恢复 vs 连续 2000 尾段）；RNG-03（环境流 100 次不影响 wait）；UTF-8 派生独立黄金；next U53 独立黄金；U53=0 与 max=1-2^-53；rootSeed 0 与 0xffffffff；已存在流下非法种子仍拒绝；每抽样严格两步 next32；环境组合键；不同环境组合键派生不同；算法常量 |
| `random-validation.test.ts` | 10 | 错误算法；null/数组容器；长度/非整数/负/越界/全 0/稀疏字；危险键 `__proto__`；空与危险流名；继承属性不被误识别为既有流；输入不变且可深冻结；输出深拷贝与数组隔离；懒初始化不消耗他流；失败不污染输入 |
| `math.test.ts` | 15 | ratio（M01-02 及 NUMERIC_LIMIT/非法 K,D）；lerpCurve（端点/插值/空/重复/倒序/非有限）；clamp（边界/不复活零/min>max）；roundMicro（含正→1、负数拒绝）；ceilDiv；mulNatByMultiplier（round/floor/ceil、>2^53）；weightDraw（M04-01 严格大于、U 边界、零权、全 0、精确边界、极大有限权、BY_ID 重排无关、GIVEN 序、非法权/重复 id）；probabilityDraw（严格 U<p、p=0/1、非法） |
| `time-work.test.ts` | 13 | workFromMs；actionRateMicro（一次量化、maxRateMicro 上限、非正拒绝）；integrateWork（精确完成毫秒、部分区间、速率切换=700ms 且非 500ms、零速率不除零、dt=0、已达阈值、零阈值、>2^53 工作量、逆序/负速率/非法 Nat 拒绝）；completionTimeMs（可达/零速率/已达/零阈值/不可安全表示→null）；安全 Ms 工具；连续 vs 多种分片（含零长度、不规则）一致性 |
| `clock.test.ts` | 7 | 初值/接口；正常推进；墙钟回退与前跳；单调重置与独立推进；非法 Ms 拒绝；**不读取真实 Date.now/performance.now**（运行时替换为抛错后仍工作）；确定性 |

合计 7+15+12+10+13 = **57**，与 `node --test` 计数一致。

## 4. 与验收条目的对应

- RNG-01 / RNG-02 / RNG-03：直接以冻结文档 20 向量与独立 Python 参考核验（`random-golden.test.ts`）。
- IF-002 随机调用次数（每抽样两次 next32）：`each logical sample consumes exactly two next32 calls` 通过 `nextU53` 对照验证。
- 数学/采样（doc 16 §1）：ratio/lerpCurve/clamp/roundMicro/ceilDiv/weightDraw/probabilityDraw 及 M01-02、M04-01 逐项覆盖。
- 时间/工作量（doc 16 §4, E01）：量化、速率、积分、完成时间、分片一致性；以通用 `integrateWork` 复现 M03-04 的速率切换 700ms（不涉及 `waitRate` 业务实现）。
- ClockProvider（doc 19 §1-2）：墙钟回退/前跳、单调重置、正常推进、非法输入、与真实时钟隔离。

明确未纳入本轮（属后续工作包）：M03-01/02（castWork/waitDemand）、M04-M08、FSM/TX/SAVE/LIFE/CLOCK 集成、跨运行时真机验收。

## 5. 回归结果

- BE-001：`npm run verify:be001` → 137/137，退出码 0（契约映射、Schema、语义、版本/用途、rework 回归全部保持）。
- S0：`npm run verify` → 82/82，退出码 0；`build:cocos` 仍生成 `9 .mjs + 9 .d.mts`；类型检查零错误。原 S0 入口与 `dist/cocos/spike` 行为不变。

## 6. 消费证明

- TS 源码消费：be-002 测试直接 `import ... from '../../../packages/game-core/src/<module>/index.ts'`。
- Node ESM 构建产物消费：`smoke:be002:dist` 以包名子路径 `@idle-fishing/game-core/{random,math,time}` 导入 `dist` 产物并与黄金向量比对。
- 平台无关类型消费：`formal-consumer.mts` 于 `types: []` 下经 NodeNext 与 Bundler 双模式编译通过。

## 7. 备注

- 所有断言失败即非 0 退出，非"仅打印通过"。
- 未见 flaky：多次执行结果稳定。
