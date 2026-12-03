# BE-002 FINAL-02 目标端验收交接

冻结生产 SHA 为 `6231b324bb6b2afbe94d3bd4af4dbeb46086f7d9`。从引入本文件的 FINAL-01 提交构建，完整提交 SHA 可用 `git log --diff-filter=A -1 --format=%H -- reports/backend/BE-002-FINAL/CROSS_RUNTIME_HANDOFF.md` 获取。FINAL-02 的工作是将交接产物接入目标端、运行和导出原始结果。源码、黄金与判定条件沿用此候选。

## 构建与复制

```powershell
npm run build:contracts
npm run build:cocos
node tests/backend/be-002/portable/build.mjs
```

以 `packages/game-core/dist/cocos/` 为根，将下列文件保留相对目录布局接入目标端。配套 `.d.mts` 来自同一 TypeScript 源。类型检查时契约类型由现有 `@idle-fishing/contracts` 提供。

| 路径 | 文件与作用 |
|---|---|
| `random/` | `index`、`random-api`、`streams`、`utf8`、`xoshiro` |
| `math/` | `index`、`draw`、`nat`、`numeric` |
| `time/` | `index`、`clock`、`work` |
| `environment/` | `index`、`condition`、`environment-data`、`projection`、`scheduler`、`weather`、`world-time` |
| `faults.mjs` 与 `faults.d.mts` | 正式 typed faults |
| `acceptance/` | 复制整个目录。目标入口 `index.mjs`，输入 `inputs.mjs`，子目录保留原结构。`oracle.mjs` 用于比较端 |

`spike/` 继续为原有构建消费者发出 9 对独立产物。上述验收入口依赖正式模块。

## 运行与原始导出

记录可区分目标的 `runtimeLabel`，同一个标签传给所有运行入口。通过目标平台导出完整 UTF-8 JSON 文件。下面的 `saveJson` 是平台接线应提供的函数，接收文件名和完整字符串。

```js
import {
  runTargetAcceptance, targetInputs, runEnvironmentPerformance, performanceInput,
} from './be002/acceptance/index.mjs';

const raw = runTargetAcceptance(targetInputs, runtimeLabel);
await saveJson('target-raw.json', JSON.stringify(raw, null, 2));

const timing = runEnvironmentPerformance(performanceInput, monotonicNowMs, timerLabel, runtimeLabel);
await saveJson('environment-performance.json', JSON.stringify(timing, null, 2));
```

分开执行正确性和性能，以便正确性原始报告先落盘。`monotonicNowMs` 返回单调毫秒，`timerLabel` 记录实际 API 与可用精度。性能沿用三个地区、六个事件、rootSeed 1314159、86,400,000 ms、48 节点预算、两次预热和五次采样。每次采样保存连续与分片的候选、投影及操作计数，比较完整环境、游标和随机状态。保存计时器缺失、倒退或测量失败的原始错误，以及 `matchesContinuous=false` 时的两份原始候选。这项测量的范围是环境模块。

原始正确性报告为 `be002-final-target-report-v1`，包含 `runtimeLabel`、A 基础 `foundation`、冻结的 `d05` v3、`coreMath` v2，以及 `environment` 的 `be002-environment-report-v1`。环境嵌套报告包含固定用例、配置身份、rootSeed、初始随机状态、逻辑时点、切片计划、连续及四种分片/恢复的完整轨迹。每个关键点含环境和 RNG、下一日相、快照、modifier、临时种群。切片模式还保存从初态无额外检查点约束的终点及一致性。提交 UTF-8 原始 JSON 文件，保留所有字段及数组顺序。

## 固定资产与比较

`build.mjs` 原样读取 `tests/backend/be-002/cross-runtime/` 的 `cross-runtime-vectors.json`（6 RNG + 52 抽样）、`golden-vectors-in.json`、`golden-exact-out.json` 和 `node-baseline-report.json`，以及 `tests/backend/be-002/golden/` 中 ratio、D06、core-math 和 `tests/fixtures/curve-golden.json`。运行器编译时仅把正式模块的导入定位到目标 `.mjs` 产物。12 条独立黄金的 actual 在目标运行时执行并进入原始报告。`environment-fixtures.json` 包含两个配置用例、手工时线 oracle 与已审核性能负载。`prepare-fixtures.ts` 记录封包、固定时线及随机消费账目，不依赖环境调度输出。

在 Node 比较工作区运行，参数为目标端原始 JSON。命令只读取目标报告和固定期望。

```powershell
node tests/backend/be-002/portable/run-node.mjs compare ./target-raw.json ./target-gates.json
```

| 判定 | 退出码 | 提交方式 |
|---|---:|---|
| `PASS` | 0 | 提交原始 JSON、比较输出及目标环境信息 |
| `REVIEW_REQUIRED` | 2 | 硬门禁通过且非线性最终层有差异。保留逐条差异和诊断，交负责人裁决 |
| `FAIL` | 1 | 提交原始失败报告或加载/运行错误及最小复现。核心 RNG、线性、黄金、结构和环境比较均为硬门禁 |

非线性诊断层差异可出现，最终层与夹取关系仍由原比较器严格校验。BigInt 编译、解析、加载或运行失败计为该目标端环境失败。记录失败阶段、完整错误、命令、日志和可复现产物身份。保留目标端失败证据，后续方案由负责人裁决。

如需后端完整复验，运行 `verify:be001`、`verify:be002`、`verify`、`typecheck`、`build:cocos`、`typecheck:cocos`、双包曲线联调、原 Node CLI 以及便携 CLI `run <output-dir>`。原 CLI 传入独立输出目录以保留历史证据。目标端 `runTargetAcceptance` 一次执行基础、原 D05、core-math 与新增环境正确性资产。

## 目标环境记录

每条证据记录最终候选与生产 SHA、Cocos Creator/构建模式、包或构建标识、运行时标签、OS/版本/设备/架构、浏览器与引擎或微信客户端与基础库、开始时间和实际计时 API。运行时无法直接提供的引擎版本标为未知。

| 证据来源 | 记录边界 |
|---|---|
| Node | Node/V8/OS/架构。区分正式源码、Node 包与加载 Cocos ESM |
| Cocos Web | 实际浏览器加载的 Web 构建及浏览器版本 |
| 微信开发者工具 | 工具、基础库与模拟设置 |
| Android 真机 | 设备、系统、微信版本、基础库及真实包 |
| iOS 真机 | 设备、系统、微信版本、基础库及真实包 |

每种实际环境分别导出原始 JSON、比较结果和日志。当前后端已完成 Node 验收，四种目标端均待 FINAL-02 实测。
