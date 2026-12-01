# 事项处置与验收边界

R3-01（原 P1）、R3-02、R3-03、R3-04（原 P2）全部关闭。当前阶段无待整改实现缺陷，无新增阻塞设计问题。以下观察保留给负责人。

| 编号 | 类型和优先级 | 文件及证据 | 处置 |
|---|---|---|---|
| R4-OBS-01 | 文档 P3，非阻塞 | reports/frontend/FE-001-REWORK-03/SELF_REVIEW.md:41 声称 destroy 同步调用 pendingInitDestroyResolver；apps/game-client/assets/scripts/app/FormalAppController.ts:524、531、547、560、1305 及 evidence/r4-boundaries.log 显示实际时序。 | 后续引用采用下述实测描述。冻结候选及历史报告保留原样。 |
| R4-OBS-02 | 文档 P3，非阻塞 | 同目录 IMPLEMENTATION_REPORT.md §2 的行数与父子提交的 Git numstat 不符，见 evidence/candidate-numstat.txt。 | 按负责人已裁决口径，以 REVIEW_REPORT 的四文件 +1171/-256 为准。 |
| R4-OBS-03 | 兼容性边界，非阻塞 | apps/game-client/assets/scripts/ui/FormalShellView.ts:610、652、672；evidence/r4-input.json 中 neither 场景。 | 极旧环境若两项输入来源能力均缺失，取消后且未产生兼容事件，首个独立鼠标可能被消费一次。Chrome 能力遮蔽实测第二次点击有效，失效手势零请求。保留披露。 |

## 初始化销毁的实际语义

开始通知期间销毁时，共享结果已登记，通知返回后立即走取消分支，零次底层初始化。底层调用已经挂起时，destroy 释放引用、关闭门禁并解除订阅，等待者仍等候本次底层操作。底层随后成功、返回业务失败或拒绝时，两个等待者都得到 NOT_RUNNING / SHELL_DESTROYED，旧结果不能复活壳状态。文档 19 §6 要求共享进行中的初始化，§4 要求销毁后不得重启组件；本次冻结要求中未约定取消底层初始化或立即结算所有等待者。没有把底层尚未结算判为永久挂起。

## 后续阶段

| 项目 | 状态 | 保留条件 |
|---|---|---|
| 真实后端 ApplicationApi 联调 | NOT_RUN | 此次公开前端工厂接入受控 API；待真实前后端联合环境。 |
| 微信真机 | NOT_RUN | 仅有静态构建审计及 Web 证据；待真实设备与运行环境。 |
| T09 真实广告 | BLOCKED | 待真实广告资源和可用平台环境。 |
| 正式发行隔离、真机性能 | 原门禁保留 | 按后续授权、发布配置及真机测量验收。 |
| BE-001 | FINAL PASS | 沿用既有裁决与全部后续技术债务；本轮审核范围为 FE-001。 |

建议负责人按固定 SHA 裁决 FE-001。后续开发任务等待单独安排。
