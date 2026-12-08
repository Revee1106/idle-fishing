# BE-004 / IF-004 实现报告

候选分支 `dev/be-004`，父基线 `143b4ea4494454e4be462fb05b0335f639189a43`。M04、M05、M06 独立路径和联合回归已实现。整体交付等待两项 RELEASE 配置冲突裁决。 [问题报告](ISSUE_REPORT.md)

## 正式入口

`@idle-fishing/game-core/models` 的 `coreModels` 扩展现有 `Pick<CoreApi, …>`，实现 `distribution`、`individual`、`combat`、`capture`，既有六个方法兼容。生产模型纯 TypeScript，由调用方提供快照、时间及随机值。

| 模块 | 实现 |
|---|---|
| M04 条件 | 复用已有条件树、持久事实和引用检查，增加 POPULATION A+B+C。等级、当前地区/钓位/饵/竿取抛竿快照，日相/天气取环境，持久事实取当刻状态。D/E、缺少上下文、超预算 fail closed |
| M04 投影 | 消费 BE-002-C 的有效事件和临时种群，按 UTF-16 eventId / population.id 排序；验证天气、日相、区域、有效事件范围及扁平修正序列；同位置重复种群/鱼种拒绝 |
| M04 权重 | 昼夜×天气×事件，匹配地区、位置、物种及档位/颜色，显式零优先；饵偏好逐层覆盖；六档及物种/颜色使用已审核 `ratio`。活动按结构候选的基础权重加权，用 `probability.activityBounds`；空池与非空零活动均可传给 M03 |
| M05 | `individual` 使用现成档、色分布及三个固定 draw，调用正式 `sampleWeightG`。D05 方案 C 线性 BigInt 路径覆盖全部合法 n，非线性使用原生 `Math.pow` 及冻结最终夹取。快照独立保存，颜色与对抗分离 |
| M06 | `combat` 使用实际克重、参考重量及冻结插值。capture 保留五项随机契约、正常/操作承载区分、等值通过、同限 LINE 优先和理论成功率。物理必败仍生成完整工作及节点 |

`ModelContext.environment` 的公共快照没有版本字段。调用方在转换正式 `EnvironmentProjection` 时用其 `configVersion` 校验来源；模型入口校验 cast 版本和快照在锁定配置中的身份及修正。仅凭一个内容相同的裸快照无法区分其来源版本。

D02/D06 对照采用 `workFromMs` 的既有语义：先验证未夹取的实际时间，再合法夹取和量化完整工作量。基础收线原始时长至少 1 ms。拆分选用已求值 binary64 基础与总时长的精确比例，基础份额取最近微工作、半单位向上，额外所得为精确余量。节点进度取 `Math.round(progress * 1_000_000)`，再用 BigInt 乘除向下取整；初始化 cursor=0。发布配置无安全量化域或未认证工作上界仍由既有 CFG04 检查。 [专项断言和结果](TEST_REPORT.md)

## 便携生产 M05

运行 `npm run build:cocos` 及 `node tests/backend/be-004/build-portable.mjs`。目标端使用 `dist/cocos/acceptance/be004/index.mjs` 的 `runProductionM05` 和同目录 `inputs.mjs` 的冻结输入。入口加载 `dist/cocos/models/index.mjs` 的正式 `sampleWeightG`，即 `individual` 调用的同一函数。将目标端返回的完整 JSON 原样保存，用 `node tests/backend/be-004/run-production-m05.mjs compare <raw-json>` 比较。线性或黄金不一致为 FAIL，真实非线性差异为 REVIEW_REQUIRED，007/013 为独立诊断项。本 sidecar 独立于旧 v3 和 core-math 报告。 [封包运行入口](../../../tests/backend/be-004/run-production-m05.mjs)
