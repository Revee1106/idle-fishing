# 版本装载与迁移

`loadPersistentVersions` 先验证当前 `ConfigProvider` 的包及声明的必要兼容包，再按版本三元组激活。RELEASE 使用正式 `validateConfig` 与 `ConfigVersionResolver`。活动或必要兼容配置的 experiment 包被拒绝。

生产版本仍为 `schemaVersion=1`、`engineVersion=engine.v0.3`。受控 Schema 0 夹具用于验证读取旧结构、失败保护及写新槽。没有正式历史 Schema 0 发行包。当前已知算法支持同引擎版本的配置切换。未来 Schema 或缺少必要包拒绝装载。

切换先在原配置下完成离线和世界推进，再验证新配置与持有物、档案和环境兼容。剩余 XP 使用 `grantXp(..., '0', current)` 进入新版阈值，不提高 totalXp，不撤回旧属性点。相同世界锚点初始化新环境，保留现有 Attempt/Prepare 的已锁旧环境与配置。持久条件的新增成就复用原奖励队列，捕获现场条件跳过。活跃广告阻断跨版本切换。运行覆盖和不足见 VER-T01～05。

旧版删除验证从正式应用生成并持久化鱼种和特殊体色，分别切到删鱼种或删体色的已验证配置。两次均返回 MIGRATION_FAILED，原始三个槽位字节保持一致。装备、鱼缸、库存容量使用各自的独立兼容性用例。
