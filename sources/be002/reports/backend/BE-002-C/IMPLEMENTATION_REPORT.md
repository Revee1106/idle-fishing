# BE-002-C 实现报告

| 项目 | 值 |
|---|---|
| 工作区与分支 | `E:/idle-fishing-backend`，`dev/be-002` |
| 父基线 | `a4555729bc6dd10d3f98f7ae73b5565f0aa5b6e1`（BE-002-B 已验收） |
| 最终候选 | 引入本报告的提交。完整 SHA 可通过 `git log --diff-filter=A -1 --format=%H -- reports/backend/BE-002-C/IMPLEMENTATION_REPORT.md` 查询 |
| 远程状态证据 | 本地 `evidence/git-delivery.log` 含提交父节点、普通推送回执和推送后 `ls-remote` 的完整引用。沿用仓库已有的 `*.log` 忽略规则 |

## C1–C7 实现

| 项 | 正式入口与结果 |
|---|---|
| C1 | `world-time.ts` 的 `worldTimeAt` 和 `nextDayPhaseAt` 按固定 12 倍锚点公式计算，使用 BigInt 中间值，检查非负安全整数。日相采用配置定义的半开区间，向未来毫秒向上取整。锚点之前可计算，只要结果仍可表示 |
| C2 | `initializeEnvironment` 遍历传入的每个有效版本的全部发布地区，含隐藏及未解锁地区。`weather.ts` 使用正式 `weightDraw` 与 `RandomApi`，每个初始天气或切换恰好抽两次 U53，同天气重选同样更新持续时间 |
| C3 | `evaluateEnvironmentCondition` 支持 ALL、ANY、NOT、CURRENT_REGION、DAY_PHASE、WEATHER。先核验整个条件树和引用，再求值，所需上下文缺失抛 `CONFIG_INVALID`。最大深度 32、节点 1024 |
| C4 | `scheduler.ts` 同刻移除到期事件、切换天气、解析当前日相、按 `regionId,eventId,configVersion` 的 UTF-16 顺序检查事件。末项只用于跨版本同名条目的稳定排序。检查周期从原到期点推进，互斥按地区与版本隔离 |
| C5 | `projectEnvironment` 读取已推进时点，返回正式 `EnvironmentSnapshot`、版本与有效事件的稳定原始修正，另列出临时种群。保留显式禁止、零权重及种群的个人 eligibility，返回对象与配置和存档独立 |
| C6 | `advanceEnvironment(configs,input,rootSeed,target,maxNodes)` 返回候选环境、RNG、实际游标、完成标志、节点数、下一边界和测量计数。预算检查在同刻整组之间进行，失败时保留输入 |
| C7 | 依赖正式 `RegionEnvironment`、`RngState` 和逻辑游标即可 JSON 恢复。连续、时间切片、节点切片、交替预算及边界恢复比较全部业务结果、快照、投影及随机流 |

天气持续期采用等宽整数逆 CDF。设 `j = U×2^53`、`n = max−min+1`，选择 `min+floor(j×n/2^53)`。有限 U53 网格上的乘积和边界使用 BigInt，保持升序等权区间和单次抽取。天气及事件游戏毫秒持续期向上转换为真实毫秒，再用安全整数加法建立绝对时点。

环境字典键为 `JSON.stringify([configVersion,regionId])`。随机流复用 `environmentStreamName(configVersion,regionId)`，格式为 `JSON.stringify(['environment',configVersion,regionId])`。调用方明确提供所有仍有效的配置，同一逻辑时间轴下各版本的锚点须一致。未来版本切换事务可在生效时单独初始化新版本，并按键加入既有环境集合。

## 工程接入

正式子路径为 `@idle-fishing/game-core/environment`。现有 Cocos 转换脚本将同一份 TypeScript 构建产物转换为 `.mjs` 和 `.d.mts`，包含环境模块及其依赖。类型消费者覆盖 NodeNext、Bundler 和实际 Cocos 声明产物，构建产物冒烟在 Node 执行。生产代码只引用 contracts 类型和 game-core 正式模块。

完整验证和性能数据见 [测试报告](TEST_REPORT.md)。后续接线及未执行门禁见 [问题报告](ISSUE_REPORT.md)。
