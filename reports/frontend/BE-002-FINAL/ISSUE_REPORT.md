# BE-002 FINAL-02 门禁与问题报告（ISSUE_REPORT）

## 1. 本轮已知问题与待完成设备项

| ID | 类别 | 状态 | 说明与影响范围 |
|---|---|---|---|
| FE-BE002-DEV-01 | 人工/设备前置依赖 | `WAITING_FOR_DEVICE` | 微信开发者工具（`Stable v2.01.2510280`）CLI 服务端口关闭（见 [wechat-cli-check.log](evidence/wechat-devtools/wechat-cli-check.log)），且登录、导入运行、真机预览扫码必须由用户人工操作。已备妥经 14/14 静态审计通过的 `be002-wechatgame` 构建包及一键收集脚本。 |
| FE-BE002-DEV-02 | 真机实测待执行 | `NOT_RUN` | 目标端 C（Android 真机）与目标端 D（iOS 真机）尚未进行实机扫码运行与 JSON 导出；不以 Chrome 或微信开发者工具模拟器代替真机。 |
| FE-BE002-OBS-01 | 性能观察记录 | `OBSERVATION` | Cocos Web（Chrome 158 / V8 15.8）24h 环境专项前 2 次采样最大单片耗时为 `5.40 ms` / `5.70 ms`（后 3 次 `1.10–3.60 ms`），超过 4 ms 观察目标、低于 8 ms 参考硬上限（Node 基线同负载最大单片为 `5.54 ms`）。严格按规范如实记录，未修改后端算法。 |

## 2. 本轮未发现的技术缺陷

- 未发生 Cocos 3.8.8 编译失败、BigInt 语法转换失败、模块加载失败、DataView 能力不足或核心运行时报错（`web-mobile` 与 `wechatgame` 构建均成功且保留原生 `BigInt` 字面量与调用）。
- 目标端 A（Cocos Web）未发现任何 `FAIL`、`REVIEW_REQUIRED`、非线性最终差异、纯诊断层位差异或跨端全状态差异。

## 3. 继承的既有门禁与问题状态（严禁提前关闭）

| 事项 | 当前状态 | 依据 |
|---|---|---|
| `BE-002` 整体最终验收 | `PENDING_FINAL_03`（当前等待设备操作） | 需补齐微信开发者工具与可用真机实测并由负责人 FINAL-03 裁决 |
| `IF-002` 整体状态 | 未宣称整体 PASS | 待跨端实测全部收口与负责人裁决 |
| `G2-01`、`G2-02` | `NOT_RUN` | 正式 M05/M06、FSM、结算与存档事务不在本轮范围 |
| `G3-01`、`G3-02` | 子项部分实测（Node PASS、Cocos Web PASS；微信工具/Android/iOS `NOT_RUN`） | 由负责人 FINAL-03 最终裁决 |
| `G3-03`（完整 24h 捕鱼性能） | `NOT_RUN` | 本轮仅执行环境专项负载测量 |
| `G3-04`（正式发行与版本兼容） | `NOT_RUN` | 未执行整包发行验收 |
| 完整 `ENV-T01/T02`、`CONS-T01/T02`、`SAVE-T06` | `NOT_RUN` | 依赖后续 M04/M05/FSM 与存档事务实现 |
| `ISS-006` | `DEFERRED_NON_BLOCKING` | 按规范维持 |
| `ISS-007`、`ISS-008`、`ISS-009` | `OPEN` | 按规范维持 |
| `engineVersion` / `schemaVersion` | `engine.v0.3` / `1` | 未升级 |
