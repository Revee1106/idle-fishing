# BE-002-A-FIX01 — 基础数学边界定点修正（简化证据）

## 范围
仅修正三个基础数学边界问题；不重开 A，不进入 B/C。父提交 `88a6df99de9d4252b487eca6acc02ebbc2145e76`。

## 修正与前后结果
| 项 | 文件 | 反例 | 修改前 | 修改后 |
|---|---|---|---|---|
| A-F01 ratio 中间乘法溢出 | `math/numeric.ts` | `ratio('1'+'0'.repeat(308), 1e308, 2)` | `0` | `0.3333333333333333`（≈1/3） |
| A-F02 weightDraw U=0 下溢 | `math/draw.ts` | `[{a:MIN_VALUE},{b:MAX_VALUE}]`, U=0 | `b` | `a` |
| A-F03 lerpCurve 中间差值溢出 | `math/numeric.ts` | `[{x:-MAX,y:0},{x:MAX,y:1}]`, x=0 | `0` | `0.5` |

## 方法
- A-F01：等价改写为 `(A/M)/(A/M + (K/M)*D)`，`M=max(A,K,D)`；`A/M,K/M∈(0,1]`、`(K/M)*D≤D`，避免 `K*D` 及分母/除法溢出。中间下溢不影响（正确趋向 1）；结果真下溢到不可表示时报 `NUMERIC_LIMIT`，不伪造 0。A 不可有限表示的既有 NUMERIC_LIMIT 门禁不变。
- A-F02：完成校验与稳定排序后，`U===0` 直接返回首个原始正权候选（稳定序）；真正零权仍被排除；BY_ID/GIVEN 契约不变；其余 U 的归一化/严格大于/尾项回退不变；不额外消耗 RNG。
- A-F03：线段 `b.x-a.x`（或 `x-a.x`）溢出时按 `max(|a.x|,|b.x|,|x|)` 缩放计算插值分数；`b.y-a.y` 溢出时用凸组合；确实不可表示时报 `NUMERIC_LIMIT`。区间外端点夹取、单点曲线、正常插值不变。

## 测试
- BE-002：`60/60`（原 57 + 新增 3：A-F01/A-F02/A-F03）。
- BE-001：`137/137`。S0：`82/82`。类型检查：`0` 错误。Node ESM 消费与平台无关消费者：通过。

## 变更文件（SHA-256）
- `packages/game-core/src/math/numeric.ts` — `ebdd703ae227eb2d868601e8bbf9142f4d966ec0414f159751ecff00813e3774`
- `packages/game-core/src/math/draw.ts` — `ddda94cd6800c5d10cbde23b63efccfd6698bd7c36915ad22db0f4d9fad287e8`
- `tests/backend/be-002/math.test.ts` — `98539502e37558cc3ab26bf8f07024646bc38f984e8711cfee8a0c96d4aef81d`

## 冗余证据包处置
`reports/backend/BE-002-A/evidence.zip` 经核验为同样 14 份证据的冗余压缩包（14 files, 32471 bytes）。原始 SHA-256 `8ff1bf91a79ce06371b016c71a60fbee214740786c4a40c519ffadcf770b3bbe`，已移动至 `E:\idle-fishing-backups\be002-a-review\evidence.zip`，移动后 SHA-256 一致；未提交、未删除。

## 证据
`evidence/`：`before-after.txt`、`fix01.diff.patch`、`sha256-changed-files.txt`、`log-typecheck.txt`、`log-verify-be002.txt`、`log-verify-be001.txt`、`log-verify-s0.txt`。
