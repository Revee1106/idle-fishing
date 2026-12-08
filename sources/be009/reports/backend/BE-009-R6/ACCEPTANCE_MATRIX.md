# BE-009-R6 验收矩阵

- 起点：`686c7da15ef7cdec9e02bf98862927c3760999d3`
- 结论：`BE-009_R6_READY_FOR_REVIEW`

## 1. R6-01 对象身份

| 验收项 | 证据 | 结果 |
|---|---|---|
| 复用未分配流水 ID 反例（`id == nextObjectSeq`） | `evidence/probes-r5-six.log`；`r6-object-identity.test.ts` ID-01 | CORRUPT，文件/历史/revision 不变 |
| `id > nextObjectSeq` | ID-02 | 拒绝 |
| 非法类别或世代 | ID-03 | 拒绝 |
| 同一共享序号被两个不同对象占用（金币/坦克/会话） | ID-04、ID-05、AL-07、AL-08 | 拒绝 |
| 合法报告与离线会话引用不被误判 | ID-06、AL-09/10 | 通过 |
| 合法初始预置对象不被误拒 | ID-07 | 首次提交 COMMITTED |
| 合法已裁剪历史缺口 | ID-08 | VALID 且不重写 |
| 真实 R1 兼容后连续执行真实业务 | ID-09/10；`real-r1-save` 探针 | rev13→14、9880、命令水位 12；购饵 9870/13；钓鱼报告正常 |
| 非法状态不得被兼容确认、原始文件/可信历史/物理 revision 不变 | ID-01、CP-03/04/05 | 全部满足 |
| 禁止推进水位/重编号/删除/伪造分配记录 | 实现：仅校验，不修复；ID-01 文件哈希不变 | 满足 |

## 2. R6-02 兼容授权

| 验收项 | 证据 | 结果 |
|---|---|---|
| 合法兼容恢复（REORDER / CLEAR_PREFIX） | CP-01、CP-02、CP-08/09；`D04_PENDING_EXACT` | RECOVERED_VALID |
| BEFORE/AFTER 兼容 × 事务性质 × 变换矩阵 | CP-01…CP-11 | 见兼容报告 §4 |
| 无损重排后全部流水保留 | CP-01、CP-09 | `[9, 11]` 保留 |
| 合法清理后保留精确授权结果 | CP-02 | 空流水，金币不变 |
| 额外删除拒绝（原反例） | CP-03；`D04_PENDING_EXTRA_DROP` | FAILED，rev1，文件不变 |
| 已确认明细改写拒绝 | CP-04 | FAILED |
| 金币/统计/RNG/资产/命令水位额外变化拒绝 | CP-05（7 种变化） | 全部 FAILED |
| 确认前失败、确认后清标失败、再次恢复 | CP-08（slot/history/clear） | FROZEN → RECOVERED_VALID |
| 不合法候选不推进确认历史 | CP-03/04/05/07/10/11 | rev1 不变 |
| 正常 pending 继续使用 R5 精确保留 | CP-06/07（另见 R5 矩阵 29/29） | 通过 |

## 3. R6-03 分配归属

| 验收项 | 证据 | 结果 |
|---|---|---|
| 合法购买新坦克及金币扣费 | AL-01 | COMMITTED |
| 合法零价坦克 | AL-02 | COMMITTED |
| 合法升级既有坦克，不产生新分配 | AL-03 | COMMITTED |
| 非法新增坦克 ID（原反例） | AL-04；`MALFORMED_NEW_TANK` | FAILED，文件不变 |
| 新对象序号位于事务区间之前 | AL-05 | FAILED `new tank allocation range` |
| 新对象序号达到或超过新水位 | AL-06 | 拒绝 |
| 坦克和金币流水占用同一序号 | AL-07 | FAILED |
| 离线会话和金币流水占用同一序号 | AL-08 | FAILED |
| 合法离线会话开启与关闭 | AL-09/10 | COMMITTED |
| 报告引用会话，不误增分配数 | AL-09/10 | nextObjectSeq 不变 |
| 金币流水与非金币分配混合 | AL-11 | COMMITTED |
| 无金币新增的零收益检查点 | AL-12 | COMMITTED |
| 正常流水容量裁剪与配置迁移 | AL-13；R4 探针 `CONFIG_SHRINK` | 通过 |
| 既有对象不可消失 / 不可重新标识 | AL-14、AL-15 | FAILED，文件不变 |

## 4. 统一入口审计

| 入口 | 覆盖方式 |
|---|---|
| 正常 load | ID-01…ID-08、真实 R1 |
| D04 兼容 load | ID-01、真实 R1、R4 D04 专项 |
| 初始 commit | ID-07、AL-02 |
| 普通 commit | AL-01…AL-15、R5 保留矩阵 |
| pending recovery | CP-06/07/08/09 |
| 已确认候选的检查点恢复 | CP-09、CP-08（history/clear） |
| corrupt marker 确认恢复 | be-009 corruption-boundary / recovery-diagnostics（原套件 246 通过） |
| 配置及版本迁移 | AL-13、VER-T02、R4 `CONFIG_SHRINK` |

## 5. 回归门禁

| 门禁 | 目标 | 实际 |
|---|---|---|
| 原 R5 六项独立探针 | 6/6（由 3/6） | **6/6** |
| BE-009 原套件 | 210/210 | 210/210（总计 246 含 R6 36） |
| R5 流水保留矩阵 | 29/29 | 29/29（R5 原日志 + 原套件） |
| 历史业务 | 807/807 | 807（82 + 199 + 155 + 40 + 64 + 25 + 45 + 60 + 137） |
| 曲线一致性 | 6/6 | 6/6 |
| R4 / R3 / R2 独立探针 | 9 / 3 / 16 | 9/9、21/21（R3+R2+capacity2） |
| D02 正式语义 | 9/9 | 9/9（原 19 项 18/19 保持原结果，不改旧断言） |
| 真实 R1 五文件 + 兼容后业务 | 1/1 | 1/1（另有真实 R1 五文件逐字节 + rev14…） |
| 自动出售 / 奖励级联 | 2/2 | 2/2 |
| SAVE-T06 | 通过 | 通过（原套件） |
| Node/Cocos ESM 消费 | 通过 | `verify:be009` 输出 PASS |
| 合法应用保存与重新打开 | 通过 | 多个 R6 用例 COMMITTED 后重开 VALID |

## 6. 交付证据索引

- `evidence/probes-r5-six.log`：审核方六项原始探针（6/6）
- `evidence/probes/`：九份探针源码（仅替换工作区路径，断言未改）
- `evidence/verify-be009.log`、`verify-be009-official.log`：246/246 + 消费者
- `evidence/r4-nine.log`、`r2-r3-boundaries.log`、`original-19.log`、`real-and-business.log`
- `evidence/verify.log`、`verify-be001.log` … `verify-be008.log`、`curve-consistency-6.log`
- `evidence/environment.txt`、`git-start.txt`、`git-scope.txt`、`remote-head.txt`
