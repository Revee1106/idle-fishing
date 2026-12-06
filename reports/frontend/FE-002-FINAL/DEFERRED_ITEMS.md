# FE-002 延期事项与后续平台门禁（Deferred Items & Platform Gates）

- 最终裁决：**`FE-002_FINAL_PASS`**
- 正式冻结代码 SHA：`66b702425a41a7cd64be2f7a09eac131fb845e39`

> [!IMPORTANT]
> **`FE-002_FINAL_PASS` 仅表示当前前端工作包在已批准范围内（基于 BE-008 运行时、Web 构建与 Chrome E2E、正式隔离阻断）通过验收，不表示正式存档平台接入或微信小游戏发行验收已完成。**
> 严禁将 Node 套件、Chrome E2E 或微信静态产物审计结果冒充真实微信小游戏运行态与真机验收。

---

## 1. 正式延期未解决事项（不得写成已解决）

| 编号 | 类别 / 原严重度 | 状态 | 说明与后续承接 |
| --- | --- | --- | --- |
| **`NEW-05`** | 构建清理（P2） | **DEFERRED** | 正式 `wechatgame` 构建产物中仍包含不可达的历史遗留 `subpackages/spike-pack`；留待 `IF-012` 发行前清理 |
| **`ORIG-03`**（原 `FE002-R1-03` P2） | UI 面板行为（P2） | **DEFERRED** | 连续扩容鱼缸槽位旧档位提交问题（待设计确认槽位下一档公开投影后处理） |
| **`ORIG-04`**（原 `FE002-R1-04` P2） | UI 弹窗交互（P2） | **DEFERRED** | 确认层背景输入穿透与保护报价滞留（留待后续 UI 专项） |
| **`ORIG-05`**（原 `FE002-R1-05` P2） | 控制器边界（P2） | **DEFERRED** | `onListenerError` 抛异常时锁住命令通道（留待后续控制器专项） |
| **`ORIG-06`**（原 `FE002-R1-06` P2） | 历史文档差异（P2） | **DEFERRED** | 原 FE-002 首版报告矩阵命名与覆盖表述差异（历史报告保持原样不动） |
| **`ORIG-07`**（原 `FE002-R1-07` P2） | UI 错误展示（P2） | **DEFERRED** | 仓库查询失败显示成空仓提示（留待后续面板专项） |

---

## 2. 阻塞与未验收平台/集成门禁（保持 OPEN / NOT_RUN）

以下事项未在 FE-002 中完成，必须由后续独立授权任务逐项推进与验收：

1. **BE-009 正式存档运行时接入**（状态：`NOT_INTEGRATED` in FE-002）
   - BE-009 已于 `03c64fc6e1057c9cee8c813450d1b43b447384f4` 正式冻结，但 FE-002 验收运行时仍为 BE-008（`90fb179b029bbe3a894118bfe2fd93d53eacec3d`）。
   - 前端后续需在独立授权下升级同步后端运行时并接入 `createPersistentGameApplication` / `ThreeSlotSaveRepository` 与 `SaveDomainLock`。
2. **BE-010 正式广告事务接入**（状态：`NOT_READY / DOWNSTREAM`）
   - 当前前端 `ProductionRuntimeAssembly` 未绑定 `AdCoordinator`，保持真实 `AD_UNAVAILABLE`；待 BE-010 完成真实广告事务后接入。
3. **微信文件系统适配及相关平台验证**（状态：`NOT_RUN`）
   - 包括 `wx.getFileSystemManager` 下的 `FilePort`、存储域互斥锁及跨重载持久化验证。
4. **微信开发者工具真实运行**（状态：`NOT_RUN`）
   - FE-002 仅完成 `wechatgame` 构建与静态隔离审计，尚未在微信开发者工具中执行运行态验证。
5. **Android / iOS 真机运行态**（状态：`NOT_RUN`）
   - 真实设备性能、内存、`wx.getPerformance` 单调时钟单位、生命周期 `onShow`/`onHide` 行为均待真机验证。
6. **真实广告 SDK 与已批准广告位**（状态：`NOT_RUN / BLOCKED`）
   - `ISS-001` 真实激励视频加载/播放/回调去重待真实 SDK 与广告位配置就绪。
7. **`ISS-005` 对应门禁**（状态：`OPEN`）
   - `config/rules/` 与 `config/content/` 正式发行数值与内容包尚未由设计方交付，正式入口 `MainGame.scene` 仍因缺少 `VersionResolver` 而阻断为 `PRODUCTION_UNBOUND`。
8. **`IF-012` 相关性能、视觉及发行验收**（状态：`NOT_RUN`）
   - 正式美术资源、字体、动效包装、多设备性能压测、包体与发行专项验收。
9. **正式设计规定的其他延期事项**
   - 包括 `docs/interfaces/21-S1第一批设计补充与技术债务.md` 登记的相关技术债务及 `FE002-H02`（`FROZEN` 态下删档在真实 BE-009 持久化接入后的全链路复验）等。

---

## 3. 非阻塞观察（已记录，不转为 R6）

- `OBS-01`（R2/R3/R4 测试前置构建顺序）、`OBS-02`（Cocos 构建非逐字节复现差异）、`OBS-03`（L4 审核探针断言自我修正）、`OBS-04`（R5-02 GC 断言阈值保留原状）、`OBS-05`（R4 已有 BE-009/BE-010 提示文字）、`OBS-06`（`ELECTRON_RUN_AS_NODE=1` 环境变量清除）均已归档处置于 [`FINAL_ISSUE_CLOSURE_MATRIX.md`](FINAL_ISSUE_CLOSURE_MATRIX.md) §3。
