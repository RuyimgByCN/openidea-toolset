## 0.7.0 (API 1.21)
- 升级至 OpenIDEA Plugin API `^1.21`，补全 `[capabilities.reasons]`、`DESCRIPTION.md` 与 `CHANGELOG.md` 市场元数据。
- 新增 `ts` 前缀 **Run Anything**：支持 55 款工具模糊跳转、内联生成 UUID/时间戳/Base64/哈希，以及快速启停番茄钟。
- 新增数据库表右键菜单 **生成实体类** 与 **生成 Mock 数据**，直接读取实时表结构预填 POJO 生成器与 Mock 生成器。
- 新增右下角可交互 **番茄钟悬浮窗**（`overlays`）与独立大窗弹窗（`dialogs`），并增加 **Open In › Plain Text**（以纯文本打开）。
- 支持将正则测试与颜色工具结果通过 `set_styled_decorations` 高亮标示到编辑器；HTTP Client 新增 SSE 流式请求支持；Hosts 工具支持本地文件选取与 `watch_paths` 变更同步。

## 0.6.3
- 按 `java.util.Properties` 规范正确转义与解析 `.properties` 键名与键值。
