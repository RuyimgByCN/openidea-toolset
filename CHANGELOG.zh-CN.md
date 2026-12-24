## 0.9.0（适配 OpenIDEA API 1.26）
- 升级至 OpenIDEA Plugin API `^1.26`。
- **WebSocket 客户端**：新增 Text/Binary 帧发送支持（`send_text`）。
- **主题自适应编辑器高亮**：基于 `appearance` 动态适配正则与颜色工具的编辑器高亮配色。
- **番茄钟独立后台任务**：接入 `begin_detached_task` 与 `task-cancelled`，支持后台独立运行与取消任务。
- **加解密预算保护**：为加解密工具增加 `call_budget` 防护，避免耗时计算阻塞宿主。

## 0.8.0（EveryTools 功能补齐 & JSON 折叠视图）
- 工具集由 **55 → 58 款**，全面补齐 **EveryTools** 功能（全本地离线计算，零新增高风险权限）：
  - **Java Setter/Builder 与 DTO↔VO (`java-bean-gen`)**：生成 `setXxx()` 链、Lombok `.builder().x(..).build()`（可选 `!= null` 判空）、`BeanUtils.copyProperties` 及支持 `旧字段:新字段` 映射的 DTO ↔ VO 骨架。
  - **中文乱码修复与拼音首字母 (`cn-text-tools`)**：逐行智能还原 UTF-8/GBK/Latin-1/Windows-1252 中文乱码（保留正常行并标记损坏字节）、快捷全半角切换，以及 GB2312 + 常用二级字拼音首字母提取。
  - **证件号校验与脱敏 (`cn-id-validator`)**：离线校验并自动脱敏 18/15→18 位身份证、统一社会信用代码（USCC）、Luhn 银行卡号与大陆手机号（输入仅驻留内存，绝不落盘）。
- **7 款现有工具增强**：
  - **JSON 工具箱**：格式化输出新增**可折叠视图**（支持单元素 `▾`/`▸` 折叠展开、`L1`/`L2`/`L3` 层级折叠、语法高亮、单元素复制与纯文本切换），并完整保留 64 位整数精度。
  - **JSON ↔ 实体类**：支持 `package` 包名、命名风格（`camel`/`snake`/`keep`）、`@JsonProperty` 策略、嵌套 `static class` 及 **POJO → JSON 骨架** 反向生成。
  - **SQL 工具箱**：新增 **SQL → MyBatis Mapper XML**（`#{param}` 参数推断、`<where>`/`<set>`/`<if>` 动态标签、XML 转义与引号字面量保护）。
  - **字符串与行处理**：新增汉字、英文词、数字、标点、段落与预计阅读时长统计。
  - **全半角 / 人民币大写**：新增**人民币大写 → 数字**反向解析。
  - **时间戳与日期时间**：新增**批量逐行互转**模式。
  - **颜色 / 编解码 / JWT**：颜色支持 `#RGBA` 与 148 个 CSS 颜色名及 Java/Android 代码片段；Base64 自动兼容 URL-safe 并对非 UTF-8 字节回退输出 Hex 视图；JWT 新增 `alg=none` 告警与 `iat`/`nbf`/`exp` UTC 时间徽标。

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
