# FE-001-R1 测试验证

Windows 独立目录 `E:\idle-fishing-fe001-review-r1`，远程固定候选 detached HEAD。Node v24.20.0、npm 11.4.2、TypeScript 5.9.3、Cocos Creator 3.8.8、Chrome 158.0.8127.37。依赖由本次 npm ci 安装，构建产物由此次检出生成。所有原测试断言保留。Web 两条命令使用原脚本支持的 --out-dir 参数，将截图与 JSON 写入审核目录。

### 工程回归

| 顺序 | 实际命令 | 退出码和结果 |
|---|---|---|
| 1 | npm ci --ignore-scripts --no-audit --no-fund | 0，[安装日志](evidence/ci.log) |
| 2 | npm run build:contracts | 0，[契约构建](evidence/contracts-build.log) |
| 3 | npm run verify:contracts | 0，3/3，[契约验证](evidence/contracts.log) |
| 4 | npm run build:cocos | 0，[共享核心构建](evidence/cocos-core.log) |
| 5 | node tests/frontend/fe-001/run-fe001-tests.mjs | 0，16/16，[FE Node](evidence/fe-node.log) |
| 6 | npm --prefix apps/game-client run build:web | 0，Cocos raw 36，36 个文件，校验通过。[Web 构建](evidence/web-build.log) |
| 7 | npm --prefix apps/game-client run typecheck | 0，官方构建生成声明后 0 错误。[客户端类型](evidence/client-types.log) |
| 8 | node tests/frontend/fe-001/verify-fe001-web.mjs --out-dir=reports/review/FE-001-R1/evidence/fe-web | 0，6/6，[FE Chrome](evidence/fe-web.log) |
| 9 | npm --prefix apps/game-client run test:frontend | 0，36/36，[S0 Node](evidence/s0-node.log) |
| 10 | node tests/frontend/fe-000/verify-web-build.mjs --out-dir=reports/review/FE-001-R1/evidence/s0-web | 0，40/40，[S0 Chrome](evidence/s0-web.log) |
| 11 | npm --prefix apps/game-client run build:wechat | 0，Cocos raw 36，41 个文件，校验通过。[微信构建](evidence/wechat-build.log) |
| 12 | npm --prefix apps/game-client run verify:wechat | 0，静态审计 10/10，[微信审计](evidence/wechat.log) |
| 13 | npm run verify | 0，后端 82/82，[S0 后端](evidence/backend.log) |

[命令、退出码和耗时](evidence/regression.json) · [工程回归执行脚本](evidence/run-regression.py)

### 独立测试及复跑

从上述检出的根目录先完成表内步骤 1–7。Node 测试导入本次严格编译生成的候选 JS。Chrome 测试只向回环地址提供此次 Web 构建，使用独立临时浏览器配置。CDP 传输层取自候选测试的通用连接、静态服务和截图代码，复用范围止于 transport，测试场景、输入与断言由本轮实现。业务注入对象独立控制读元数据、持久化投影、订阅及可延迟的写请求；仅基础只读展示样本和离线样本复用候选夹具。写请求不经过开发方 Mock 的门禁。

```powershell
node --test reports/review/FE-001-R1/evidence/node-review.mjs
node reports/review/FE-001-R1/evidence/chrome-review.mjs
```

| 测试组 | 通过 | 失败 | 退出码 |
|---|---:|---:|---:|
| 独立 Node N01–N20 | 7 | 13 | 1 |
| 独立 Chrome W01–W21 | 9 | 12 | 1 |
| 合计 | 16 | 25 | 两组均完整执行 |

| 独立用例 | 实际验证和结果 |
|---|---|
| N01–N03 | 同/不同意图占用同 seq、逆序回执覆盖新版本，全部复现 |
| N04、N05 | BUSY/STALE_REVISION/SAVE_UNCERTAIN、手动重试、无自动重放、无乐观加金币、固定业务版本下八种运行态与独立存储门禁通过 |
| N06、N13 | RUNNING/READY 已发布但初始化/新建 Promise 仍待决，两者均放行业务请求 |
| N07–N10、N20 | 无有效预览、非冻结、过期显式凭证、不适配原因均可发送；N09 的合法凭证、在途去重与漂移拒绝后不自动确认通过 |
| N11、N12、N19 | 正常新建去重、拒绝稳定冻结/非双 DELETED、成功后 NO_CHANGE 通过。失败后的可用性投影和最新读状态前置失败 |
| N14–N16 | 四类异步完成后的显式销毁保护、订阅隔离与幂等退订、通知与报告重读、未绑定/无效 Mock 标志通过 |
| N17、N18 | 旧挂载 context 重新有效、读元数据已是 BACKGROUND 仍发出写请求，均复现 |
| W01–W04、W07、W09、W12、W17、W20 | 默认入口、工厂注入、真实点击、重复导航、重复恢复及新建、控制器挡住锁定命令、手动横屏布局可点和主动清理，共 9 项通过 |
| W05、W06、W08、W10、W11、W13–W16、W18、W19、W21 | 异常路由、授权漂移、按钮仍响应、标准恢复缺口、失败后门禁、实际安全边界、旋转、前后台与销毁、过时确认提示，共 12 项失败 |

[独立 API 记录器](evidence/controlled-api.mjs) · [Node 场景与断言](evidence/node-review.mjs) · [Node 失败断言与实际值](evidence/node-review.log) · [Chrome 场景与输入](evidence/chrome-review.mjs) · [Chrome 原始结果](evidence/chrome-review.json) · [独立脚本退出码](evidence/independent-exits.json)

### 证据完整性

FE 清单自身 SHA-256 为 `e63ef574c97b0c9e50574e82f3a01989afc0f2a49fae3a455ef3f0b5cd347be4`，逐文件原始字节 25/25。BE-A 取唯一父提交 blob 复核，19 项原字节匹配，5 项按原清单声明用内存中的 CRLF 表示匹配，合计 24/24。两份契约 blob、远程引用、所有增量路径与 8 个新增 meta 的 UUID 归属均在身份记录中。

工程验证完成后逐一计算 467 个跟踪文件的原始 Git blob ID，全部与索引匹配；git diff HEAD 为空。Web/微信的 main/index.js 都有六模块的注册名，记录了各自的字节数与 SHA-256。本轮生成的日志、截图与独立脚本位于审核目录，未使用开发者的依赖或旧产物，无需历史路径适配。工作区未执行提交或远程写操作。[身份记录](evidence/identity.json) · [源码及构建身份](evidence/worktree-proof.json)

