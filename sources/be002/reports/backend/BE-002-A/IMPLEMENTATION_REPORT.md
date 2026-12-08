# BE-002-A 实现报告 — IF-002 确定性随机、数学与整数时间基础

## 1. 任务与基线

- 任务：BE-002-A（IF-002 第一工作包）。仅实现正式确定性随机、基础数学与采样、整数时间与工作量基础、可控虚拟 ClockProvider 及对应黄金向量/自动化测试。
- 仓库：`https://github.com/Revee1106/idle-fishing.git`
- 工作区：`E:\idle-fishing-backend`（中央库 linked worktree，`core.autocrlf=false`）。
- 基线：`6115f52e95866e577ac1424a8be8d8ab74c34253`（标签 `baseline/s1-gate01`）。
- 开发分支：`dev/be-002`（自基线创建；未提交、未推送、未进入 BE-002-B/C）。
- 工具链（未变更）：Node.js 24.20.0 / npm 11.4.2 / TypeScript 5.9.3 / Cocos Creator 3.8.8 / Python 3.12.6。

## 2. 实现范围（A1–A4）

| 工作项 | 产出 | 主要文件 |
|---|---|---|
| A1 确定性随机 | xoshiro128** v1 核心、FNV-1a 种子派生、U53、流名规则、`RandomApi.next` | `packages/game-core/src/random/*` |
| A2 数学与采样 | ratio / lerpCurve / clamp / roundMicro / ceilDiv / Nat-倍率工具 / weightDraw / probabilityDraw | `packages/game-core/src/math/*` |
| A3 整数时间与工作量 | workFromMs / actionRateMicro / integrateWork / completionTimeMs / 安全 Ms 工具 | `packages/game-core/src/time/work.ts` |
| A4 虚拟时钟 | 可控 `VirtualClock implements ClockProvider` | `packages/game-core/src/time/clock.ts` |
| 共享 | 类型化内部 fault | `packages/game-core/src/faults.ts` |

明确**未实现**（按任务边界，留后续）：M03 的 `castWork`/`waitDemand`/`waitRate`/`prepareWork`、世界环境调度、钓鱼状态机、鱼个体生成、战斗、经济、ApplicationApi、完整应用时钟高水位/离线/生命周期（IF-009）。未伪造任何 CoreApi 已经完成。

## 3. 实际文件变更

新增（源码）：
- `packages/game-core/src/faults.ts`
- `packages/game-core/src/random/{utf8,streams,xoshiro,random-api,index}.ts`
- `packages/game-core/src/math/{nat,numeric,draw,index}.ts`
- `packages/game-core/src/time/{work,clock,index}.ts`

新增（测试/证据/报告）：
- `tests/backend/be-002/{random-golden,random-validation,math,time-work,clock}.test.ts`
- `tests/backend/be-002/{helpers.ts,formal-consumer.mts,dist-consumer.mjs,tsconfig.node-consumer.json,tsconfig.cocos-consumer.json}`
- `reports/backend/BE-002-A/*`（本报告及证据）

修改（仅工程接入，经授权范围）：
- `package.json`：新增 `test:be002`、`typecheck:be002:consumers`、`smoke:be002:dist`、`verify:be002` 脚本；既有命令与语义保持不变。
- `packages/game-core/package.json`：`exports` 增加 `./random`、`./math`、`./time`、`./faults`；`.` 与 `./spike` 保持原样（不破坏 S0 入口）。
- `tsconfig.test.json`：`include` 增加 `tests/backend/be-002/**/*.ts`（使新测试进入类型检查）。

未修改（已核对 `git status` 为空）：`packages/contracts/src/index.ts`、`docs/interfaces/*`、`config/*`、`packages/game-config/*`、`packages/game-core/src/spike/*`（内容与 HEAD 逐字节一致）、`apps/game-client`、`tests/backend/be-000`、`tests/backend/be-001`。

## 4. 正式随机与数学模块导出说明

`@idle-fishing/game-core/random`
- `PRNG_ALGORITHM = 'XOSHIRO128SS_V1'`；`rotl32`、`fnv1a32`、`deriveStreamWords`、`next32`、`u53FromTwoNext32`、`nextU53`、`assertValidWords`。
- `STREAM_WAIT/SPECIES/INDIVIDUAL/CAPTURE/PERSONAL_EVENT`、`BUSINESS_STREAMS`、`assertStreamKey`、`isContentId`、`environmentStreamName(configVersion, regionId)`。
- `drawU53(state, rootSeed, stream)` 与满足契约 `RandomApi` 的 `randomApi.next`。
- 契约类型直接复用 `@idle-fishing/contracts` 的 `RngState` / `RandomApi` / `Id`（`import type`），不另立平行业务类型。

`@idle-fishing/game-core/math`
- `ratio`、`lerpCurve`、`clamp`、`roundMicro`、`ceilDiv`。
- Nat：`isNat`、`natFromBigInt`、`natToBigInt`、`mulNatByMultiplier(value, multiplier, mode)`。
- 采样：`weightDraw(items, u, order?)`（`WeightedItem<T>`、`WeightOrder='BY_ID'|'GIVEN'`）、`probabilityDraw(p, u)`。

`@idle-fishing/game-core/time`
- `assertSafeMs`、`safeAddMs`、`workFromMs`、`actionRateMicro`、`integrateWork`、`completionTimeMs`。
- `VirtualClock`（`wallNowMs` / `monotonicNowMs` 及可控 `setWallMs`、`setMonotonicMs`、`advance`、`advanceWallMs`、`advanceMonotonicMs`、`resetMonotonic`）。

`@idle-fishing/game-core/faults`
- `CoreFault`（`code: ErrorCode`）、`invalidArgument`、`numericLimit`。

导出结构：均经 `src/<module>/index.ts` 聚合，`package.json#exports` 提供 Node ESM 产物入口（`dist/<module>/index.js` 与 `.d.ts`），并为后续 Cocos `.mjs` 共享构建预留同等结构（`dist/<module>/` 目录）。`dist/cocos/spike` 生成机制未改动。

## 5. 错误处理方式

- 纯函数在前置条件不满足时抛类型化 `CoreFault`，`code ∈ {INVALID_ARGUMENT, NUMERIC_LIMIT}`；`application` 层后续将其映射为契约错误码（doc 15 §4）。不使用任意 0 继续结算。
- 随机：rootSeed 每次校验（含已存在流）；算法标识、streams 容器、每个已存流四词（稠密、uint32、非全 0）、危险键、空/非法流名均校验；仅按自有键访问；失败先抛错，原输入不被污染；输出为深拷贝，各流数组互不共享。
- 数学：`ratio` 对不可有限表示的 Nat 报 `NUMERIC_LIMIT`；`roundMicro`/`mulNatByMultiplier` 对超出安全范围/百万分量化范围报 `NUMERIC_LIMIT`；其余非法输入报 `INVALID_ARGUMENT`。
- 时间：时基逆序、负速率、非法 Nat、`Ms` 非安全整数均拒绝；完成时间不可安全表示时报 `NUMERIC_LIMIT` 或返回 `null`（不可达）。

## 6. 工作量与时间边界说明

- 动作工作量：`workFromMs(ms)=round(ms*1e6)`；正但舍入为 0 取 1。工作量/进度/累计用 BigInt，序列化 Nat。
- 速率：`actionRateMicro(speedMultiplier, maxRateMicro?)` 一次量化为微/毫秒，`maxRateMicro` 为上限；正但低于 1 微/毫秒取 1。
- 推进：`integrateWork(done, required, startMs, untilMs, rate)` 以 `done += dt*R` 精确累加；达阈值夹到 `required`，超额丢弃；最早完成毫秒用 BigInt ceilDiv；`rate=0` 不除零且不产生完成时间；`dt=0` 为空操作；`required=0` 在起点即满足。返回 `reachedRequired` 明确区分"工作阈值达到"与"业务阶段真正结束"（后者仍需最小现实时间与有效鱼池，由后续 M03/IF-006 决定），本模块不结算 EMPTY/SUCCESS/FAILURE。
- 分片一致性：因未达阈值时 `done` 恒为精确整数、达阈值后夹紧，连续推进与任意（含零长度、不规则）分片推进在相同终止边界上得到相同工作量与首次完成毫秒（已用测试覆盖）。
- 测试 `integrateWork` 复现 M03-04 速率切换：前 400ms 速率 1、后速率 2，需求 1e9，恰在 700ms 完成；旧速率仅积分至切换时刻。

## 7. 黄金向量独立来源

- RNG-01（`[1,2,3,4]` 连续 5 次 next32 及末态）来自冻结文档 20，并用实现核验一致。
- UTF-8 派生、U53 序列、U53 边界由**独立 Python 参考实现**生成并硬编码进测试，而非由被测函数自产自证：
  - `reports/backend/BE-002-A/evidence/gen_golden.py`（RNG-01、U53 序列与末态）
  - `reports/backend/BE-002-A/evidence/gen_utf8.py`（UTF-8 字节、FNV-1a、派生词，使用 `\u` 转义保证字节确定）
  - `reports/backend/BE-002-A/evidence/golden-values.txt`（汇总值）
- Python 输出与 TS 实现运行输出逐位一致（见 `log-dist-consumer.txt` 与 `log-test-be002.txt`）。

## 8. 构建与测试接入

- 新模块随 `npm run build`（`tsc -p packages/game-core/tsconfig.json`）编译至 `dist/{faults,random,math,time}`。
- `package.json#exports` 暴露 Node ESM 子路径；`dist/random|math|time/index.js` 已在 Node ESM 下被 `dist-consumer.mjs` 通过包名子路径消费验证。
- 平台无关类型消费者 `formal-consumer.mts` 以 `types: []` 分别经 NodeNext 与 Bundler 编译通过（无 Node/DOM 依赖）。
- S0 兼容：`dist/cocos/spike` 生成机制与 `.`/`./spike` 导出保持不变；`npm run verify` 的 `build:cocos` 仍产出 `9 .mjs + 9 .d.mts`。

## 9. 未完成事项与后续交接

- 完整等待模型（`waitDemand`/`waitRate`）、`castWork`、`prepareWork`：交 IF-003。
- 环境调度、状态机、个体/战斗/经济：IF-004~IF-007。
- 应用时钟高水位、离线会话、前/后台生命周期、持久化：IF-009。
- 跨 Node/Cocos Web/微信真实运行时黄金向量统一验收：BE-002 最终门禁。
- 正式 Cocos `.mjs` 共享产物迁移：BE-002 最终/IF-012；本轮仅预留结构，未改动 spike 生成机制。

## 10. 最终 SHA-256（生产源码 / 测试 / 接入配置）

见 `reports/backend/BE-002-A/evidence/sha256-source.txt`、`sha256-tests.txt`、`sha256-config.txt`。关键值：

生产源码
```
faults.ts        1e07773ce4e9a7d2e7ae34c49fc1059409ded3171084b7636627c940c5729319
random/xoshiro   4bf2ad5639744d75ee2fd0aa2afae9d168242aed0eb00b9fc8ac2f96b7edb2d3
random/streams   b0314883cc70f84a7ab09c1f36f9caab8a8a77a75e991f134b9d6c12d7ffd0c0
random/random-api 9d714e55fb4df39b3770c60ce8ca58f20c21be2e7ad7e241c149d02e499bb3e9
math/numeric     66f95c3f4b5cf4cd9f091a327b022cffc58ed9baa3eecf0c1719c6bc970788ef
math/draw        b5bdbd1befa06def217bbff17d7a3fe084f6e65db3c87e13d11ed0900d711445
time/work        429d99abc2157be25089ead740d5ef36cf046a9e3ecb96812d30c993208917d4
time/clock       cf2a0c500aa4f5e2fc1a19ba18e1598ef46b124d90c0c7e78e65d1c0b54db113
```
接入配置
```
package.json                 5c19237f802286526e146059a140d6a810326df9feb5a3d0ee2a1364e2c5dcb6
tsconfig.test.json           594941726183d8e6f56b891cc518fbcb0102610ed6a082e1615285b53856dfb9
packages/game-core/package.json 247f3285f8e72deab875aa6c09b7a54d47780b14ab32df6917cd8d0c473f82be
```
（全部 13 个源码文件与 10 个测试/消费者文件的完整清单见对应 `sha256-*.txt`。）

## 11. 交付状态

READY_FOR_STAGE_REVIEW。本工作包仅 BE-002 阶段性子交付，不宣布 IF-002 正式验收通过；未提交/推送/合并。
