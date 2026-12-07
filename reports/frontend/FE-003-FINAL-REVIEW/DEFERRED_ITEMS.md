# DEFERRED_ITEMS（保留开放项 / 未运行门禁 / 平台边界）

本文件列出**不在本任务范围或受外部依赖阻塞**的项。这些项**未**被本轮验收通过，也**不**作为 `PASS` 的依据。

## 1. 外部依赖未交付（OPEN）

| ID | 项目 | 状态 | 影响 | 证据/依据 |
|---|---|---|---|---|
| ISS-005 | 正式内容/规则配置包（`config/rules`、`config/content`） | **OPEN** | 正式入口 `MainGame.scene` 保持 `PRODUCTION_UNBOUND`；不能进入真实运行态 | 真实 Chrome：`bindingMode=PRODUCTION_UNBOUND`、`blockedReasons=["FORMAL_CONTENT_CONFIG_MISSING (ISS-005…)"]`、`hasProdDb=false` |
| IF-012 | 前后端联调验收 | **OPEN / NOT_RUN** | 联调未执行 | 任务书 §7 |
| 真实广告 SDK | 广告接入与发奖 | **NOT_RUN** | `AdsPanel` 显示"不可用"；不发奖 | 无广告平台凭证 |
| FE-003-WX-SPIKE | 微信侧专项（可靠锁/单位） | **未授权，未启动** | 微信锁仍 BLOCKED | 授权边界 |

## 2. 平台能力未验证（BLOCKED / NOT_RUN）

| 项目 | 状态 | 说明 |
|---|---|---|
| 微信真机 L5 | **NOT_RUN** | 无真机/账号；Node 模拟 ≠ 真机行为 |
| 微信开发者工具 L6 | **NOT_RUN** | 同上 |
| 微信可靠跨实例存储锁 | **BLOCKED** | `FormalGameBootEntry` 固定 `lock = null` 并追加 `WECHAT_RELIABLE_LOCK_UNSUPPORTED`；DEC-03 禁止内存锁或自动过期租约替代 |
| 微信 `wx.getPerformance()` 时间单位 | **UNVERIFIED** | 采用 `>1e12 → µs` 启发式并标注 `unverified_on_device`；`WECHAT_CLOCK_UNIT_UNVERIFIED (ISS-003)` 随阻断原因上报 |
| 进程强杀/崩溃时的 Web Locks 回收 | **NOT_RUN** | 本轮只覆盖"暂停后关闭标签页"（CDP 关闭目标） |

## 3. 非阻断观察（不影响本轮裁决，建议后续跟进）

| ID | 观察 | 位置 | 建议 |
|---|---|---|---|
| O-1 | 构建产物内嵌运行时字节未与冻结指纹绑定；`--strict-cache` 不覆盖 `build/` 输出 | `apps/game-client/scripts/sync-be009-runtime.mjs`、`tests/frontend/fe-002-r1/audit-build-isolation.mjs` | 打包阶段把 `runtime-dist` 清单哈希写入产物并在审计中比对（OBS-04 B2/B3） |
| O-2 | 历史测试依赖宿主绝对路径与前置产物（`NEW-06-02` 归档路径、fe-002-r2/r3/r4 需先构建 `build/web-mobile`、fe-001 需先 sync BE-009 运行时） | `tests/frontend/fe-002-r2/fe002-r2-tests.mjs:205` 等 | 用环境变量 + 显式前置检查替代硬编码路径；runner 内自带 sync |
| O-3 | `read()` 首次访问会创建空库（容器级，不写业务数据） | `WebIndexedDbFilePort.read` | 在正式接线（ISS-005 交付后）明确"首次读是否允许建库"口径 |
| O-4 | `deleteOwnedProbeDatabase()` 超时文案混用两个时间量 | 同上 | 统一文案 |
| O-5 | 探针默认 `cleanupTimeoutMs=250` 在慢设备可能偏紧（保守报 BLOCKED，不伪报成功） | 同上 | 真机阶段评估默认值 |
| O-6 | dev 入口 `recoveryOwner.isDestroyed` 未包含 `controller.isDestroyed()` | `assets/scripts/testing/Fe003DevBootEntry.ts` | 与正式入口统一，便于 dev 复现销毁取消 |
| O-7 | 正式微信包携带历史 `subpackages/spike-pack`（仅图标 + manifest，无 dev 代码） | `build-cocos.mjs` 允许清单 | 发布打包时决定是否移除 |
| O-8 | `FormalAppController.ts` 2571 行，命令类型继续扩张会推高复杂度 | `app/FormalAppController.ts` | 后续按命令族拆分 |
| O-9 | 未知结果被包装成 `BUSY` + `DISPATCH_EXCEPTION:` 前缀 | `dispatchCommand` catch | 可考虑专用错误码（需设计方批准，属契约变更） |

## 4. 本轮明确**未做**的事

- 未修改候选源码、测试断言、契约、配置或冻结设计文档。
- 未覆盖/改写任何历史证据目录（仅在本输出目录生成新证据）。
- 未提交、未推送、未合并、未打标签。
- 未触碰后端模块与 BE-010；未启动 FE-004 / BE-011 / WX-SPIKE / IF-012。
- 未对 `E:\idle-fishing-review-output\FE-002-R1\candidate` 运行 `recover-r2-04-candidate.mjs`，也未重建该归档。
- 未声明 `FINAL_PASS`，未冻结。

## 5. 结论

`FE-003_INDEPENDENT_REVIEW_PASS` **仅表示**：本轮定义的强制非平台门禁全部完成且通过、原始问题闭环、未发现新增阻断缺陷。
**不表示**可发布：ISS-005、微信 L5/L6、微信可靠锁、真实广告 SDK、IF-012 仍全部开放。
