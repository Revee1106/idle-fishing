# P1-R1 · F01～F06 整改逐项矩阵（R1 交付，待主控预审）

2026-12-16 · 依据 TASK-S2A-R1-CP1-P1-R1.md v1.0 与 S2A_R1_CP1_ABORT_REWORK_PROPOSAL.md v0.1。所有证据为本目录 `red/`（修复前，旧代码 a691a06 树）与 `green/`（修复后，候选树）的原始命令输出。本轮新增真实域 0；未运行任何真实游戏推进、probe、diagnose 或正式运行键。

## 逐项矩阵

| 项 | 原缺陷（修复前证据） | 整改实现 | RED 原始输出 | GREEN 正反测试 |
|---|---|---|---|---|
| F01 调用等价 | `pair.ts` #compareCalls 对非 advance 调用也 `canonicalHash(context)`，`undefined` 即崩溃（原 E01 中止根因）；tryStart 未记录/比较 permit；输入哈希在调用后计算，变异被掩盖；视图缺分页鱼/报告 | `pair.ts`：唯一比较器 `compareCallRecords`（permit/command/target/context/attemptId × 存在性 × 值 × 版本解析器指纹 × 完整 Result）；调用前快照、调用后输入不变性硬断言；视图增加 fishPage/reports/records/encyclopedia；按步丢弃调用批次（内存有界） | `red/red-f01.txt`：TypeError: unsupported canonical JSON value: undefined | `green/green-f01.txt` + 测试「F01 comparator」×3：双缺失合法；permit/command/target/context(deadline/maxNodes)/attemptId 单侧缺失与值差拒绝；inputHash 前/后、resolver 指纹、RNG 结果篡改拒绝 |
| F02 路径 | 五级父路径使 evidenceRoot=apps/reports（实测 `budget` 读零）；无 realpath/Git/包身份校验；临时域无越界与未知目录拒绝 | `run.ts`：固定标记向上定位仓库根（package.json 名 + fixed.ts 标记 + .git + realpath 交叉校验）；证据树必须等于固定 CP1 目录且在仓库内；tempRoot 同盘且仓库外；每运行目录必须全新；junction 经 realpath 拒绝 | `red/red-f02.txt`：evidence root 逃逸到 `...\apps\reports\...` | `green/green-f02.txt`（新 evidenceRoot 正确）+ 测试「F02」：不同 cwd/错根标记/E 盘外基址/junction 逃逸/已有目录拒绝 |
| F03 预占与资源 | supervise 先 spawn 后 wx 回执；worker 直接 run 可绕过；无原子预占/单次领取；超时附加 15 秒宽限；预算投影不含虚拟/终态/证据；失败不入账；两域只记一侧虚拟时长 | `run.ts`：写前校验清单/指纹/路径/旧账目；`reserveUnit` 非递归 mkdir 原子预占 + reserved.json wx；worker 以 `--claim-token` 绑定 + claimed.json wx 单次领取；timeout=unit.wallMs（无宽限）；投影覆盖 domains/virtual/terminals/wall/evidence/searchWords；失败写 failure.json 并按最坏值保守入账；虚拟=REF+OBS 求和、终态=两侧求和；重放/影子单列 | `red/red-f03.txt`：旧投影越过虚拟/终态上限不报错 | `green/green-f03.txt` + 测试「F03」×2：竞态进程恰一方获准；错误 token/重复领取/banned 键/缺预占拒绝 |
| F04 重放与影子 | 整场景 Solo 重跑新增完整推进域；replay.settled 含 stateHash 而 observed 不含，结构不同永不相等；影子用 createFishingEngine 钩子而非 production.advanceUntil、只采结算内金币、强制 cursor 增长、shadow.matched 未断言 | 删除 Solo 整场景路径；`replay.ts` 用磁盘 trace 的 advance 检查点逐结算纯重放（前后哈希 + settlement/mustCommit/baitOverflow 全比对）；`shadow.ts` 仅 E04 首 >50 切片，production.advanceUntil + maxNodes=1，同刻合法推进判据、越界禁止、全量现金、matched 硬断言；逻辑 revision 归一仅限该影子 | `red/red-f04.txt`：两形状哈希恒不等 | `green/green-f04.txt` + 测试「F04」×2：逐结算重放 shape 匹配、篡改 settlement/state/checkpoint 拒绝；影子 true/假 matched 硬失败/无进展/越过 cursor 拒绝 |
| F05 C06 | 两终态单元各自重新 deriveProbe（超三域）；搜索按 3/5 词步长跳偏移；offset0 未初始化流写成 undefined（崩溃）；grade/color 顺序按数组猜测；无累计词表/Wall 硬界 | `c06.ts`：probe 单次运行并持久化 start/bite 全状态、cast/context/分布/hash；`verifyStoredProbe` 零推进重读并校验配置指纹；逐词连续滑窗（每流偏移 0..9999、最早命中、官方 individual/capture 谓词）；terminalState 只写已定义流并验证重采词逐字相等；端点 grade=官方枚举 GIVEN、color=BY_ID、midpoint 量化 U53；词耗/墙钟预算全程累计 | `red/red-f05.txt`：(a) `unsupported canonical JSON value: undefined`；(b) stride-3 搜索找不到 offset 1 窗口 | `green/green-f05.txt` + 测试「F05」×4：偏移 0/1/9999/越界/词额硬停；offset0 流缺省保持缺失；probe 重读零推进、配置漂移与状态篡改拒绝；GIVEN/BY_ID/U53 |
| F06 确认与审计 | domainId='obs' 跨 run 碰撞；终态时间被当唯一键（同刻合法被拒）；尾部 pending 断言恒真；confirmed 未按当期 pending 收支闭合；EvidenceWriter.records 全量留内存 | `trace.ts`：身份=runId+side+domainKey+epoch；attemptId 域内唯一、同刻不同 attempt 合法；`complete` 显式报告尾部未决，COMPLETE 单元硬断言；确认区间对物理 revision 链逐笔闭合（in/out/net/xp/terminals）；FAILED/CONFLICT 丢弃、UNCERTAIN 冻结；写盘后从磁盘 JSONL 只读审计，写入器零行内存；`replay.ts` 以哈希链验证输入复原 | `red/red-f06.txt`：(a) 旧审计无 complete（undefined）；(b) 同刻不同 attempt 被拒 | `green/green-f06.txt` + 测试「F06」及审计组：尾部未决=partial、UNCERTAIN 冻结、缺流水提交变化拒绝、跨 run/域同 ID 合法、epoch 混用拒绝 |

## 预算与命令

- 纯静态/合成测试实际墙钟（本轮、均已计入累计 1,800,000 ms）：cp1 tsc 4,296 ms、s2 tsc 5,024 ms、r1-cp1 测试 4,368 ms、s2 测试 644 ms、s1 测试 1,247 ms、registration 674 ms、RED+GREEN 工装 11,252 ms，合计 27,505 ms（明细 `green/static-checks.txt` 与 `red/*`、`green/*`）。
- 新增证据字节：p1-r1 目录全部文件（见 SHA256SUMS），另账本追加 R1 一行；无真实域、无虚拟推进、无真实终态。
- 修复前 RED 必须复现具体缺陷而非编译缺符号；本目录 red 脚本从 a691a06 Git 树检出旧 cp1 源码到仓外 `E:/idle-fishing-cp1-red`（node_modules 为 junction），以真实旧代码执行同一断言。
- GREEN 全量：cp1 tsc=0、s2 tsc=0、r1-cp1 21/21、s2 7/7、s1 4/4、registration 输出与 manifest.json SHA256 相等（f974c4e2fead83cd2f92c9fa52b27446fce36fb22a695e3f71f3d60a217effb7）、validate exit=0、budget 读到真实累计（domains 2/17、wall 5546 ms、evidence 22914 B）。
- 新 codeFingerprint=17925fb214f1c8b4f73648353f3bf61b22a9268d4d67bddc1274df78aa28a42b（完整值见 `green/static-checks.txt` 与 manifest.json）；新 manifest SHA256=f974c4e2fead83cd2f92c9fa52b27446fce36fb22a695e3f71f3d60a217effb7；旧清单/旧证据未动。
- 未运行（NOT_RUN，待 P2 且须主控放行）：E01 attempt-2、E02～E06、C06 三域、任何真实推进/整场景重放/旧 diagnose。UNKNOWN：第二次 supervise 墙钟（见 R0 账，未按零处理）。
