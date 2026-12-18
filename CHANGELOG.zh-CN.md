## 0.7.3（适配 OpenIDEA v0.1.61 / API 1.24）
- 基于 OpenIDEA `v0.1.61`（`engines.openidea = "^1.24"`）构建。
- 将独立工具箱弹窗 `toolset-modal` 改为非模态（`modeless = true`），新增番茄钟结束后台弹出设置项 `pomodoroRevealDialogOnFinish` 并消除冷启动状态覆盖竞态。
- 为 `tool:pomodoro`、`tool:websocket` 与 `tool:http-client` WebTab 接入实时状态徽章/圆点（支持窗口恢复同步与 HTTP 错误态持久化）。
- 支持从文本对比与 Spring 配置对比直接按行打开原生 Diff（`open-diff` `at: { line, side }` / `host::open_file_diff_at`）。

## 0.7.2（适配 OpenIDEA v0.1.60 / API 1.23）
- 基于 OpenIDEA `v0.1.60`（`engines.openidea = "^1.23"`）构建。
- 新增编辑器标签页 `toolset-tab`（`open-in-tab`），并隔离侧边栏与 WebTab 待打开状态。
- 在图片转换、文件校验、Hex 查看器、二维码与 SVG Studio 中接入原生 `onFileDrop` / `onFileDragState` 拖放支持（含大小、二进制与 `.svg` 校验防护）。
- 将快速选择器升级为 `host::pick_at`（含 `host::pick` 回退），为上下文命令设置 `hidden = true`，并对齐 `#9865` 控件主题令牌。

## 0.7.1（适配 OpenIDEA v0.1.58 / API 1.21）
- 基于 OpenIDEA `v0.1.58`（`engines.openidea = "^1.21"`）构建。
- 接入后台自调度定时器（`host::schedule("pomodoro-tick")` / `Event::Timer`）与视图分钟角标（`host::set_view_badge`），即使关闭 Toolset 面板，状态栏倒计时、角标与周期结束提醒仍可持续运行。

## 0.7.0 (API 1.21)
- 升级至 OpenIDEA Plugin API `^1.21`，补全 `[capabilities.reasons]`、`DESCRIPTION.md` 与 `CHANGELOG.md` 市场元数据。
- 新增 `ts` 前缀 **Run Anything**：支持 55 款工具模糊跳转、内联生成 UUID/时间戳/Base64/哈希，以及快速启停番茄钟。
- 新增数据库表右键菜单 **生成实体类** 与 **生成 Mock 数据**，直接读取实时表结构预填 POJO 生成器与 Mock 生成器。
- 新增右下角可交互 **番茄钟悬浮窗**（`overlays`）与独立大窗弹窗（`dialogs`），并增加 **Open In › Plain Text**（以纯文本打开）。
- 支持将正则测试与颜色工具结果通过 `set_styled_decorations` 高亮标示到编辑器；HTTP Client 新增 SSE 流式请求支持；Hosts 工具支持本地文件选取与 `watch_paths` 变更同步。

## 0.6.3
- 按 `java.util.Properties` 规范正确转义与解析 `.properties` 键名与键值。
