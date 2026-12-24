## 0.9.0 (OpenIDEA API 1.26)
- Upgraded to OpenIDEA Plugin API `^1.26`.
- **WebSocket Client**: Added Text and Binary frame sending support (`send_text` alongside binary frames).
- **Theme-Aware Editor Highlights**: Adapted regex and color editor highlight colors dynamically using `appearance`.
- **Pomodoro Detached Task**: Upgraded Pomodoro countdown to a detached background task with user cancellation support (`begin_detached_task` / `task-cancelled`).
- **Crypto Safeguards**: Added `call_budget` guards around intensive cryptographic operations to keep the host responsive.

## 0.8.0 (EveryTools Parity & Foldable JSON Viewer)
- Expanded the toolset from **55 → 58 tools** with full **EveryTools** feature parity (all offline, zero new permissions):
  - **Java Setter / Builder & DTO↔VO (`java-bean-gen`)**: Generate `setXxx()` chains, Lombok `.builder().x(..).build()` (with optional `!= null` checks), `BeanUtils.copyProperties`, and DTO ↔ VO skeletons with `old:new` field rename mapping.
  - **Mojibake Repair & Pinyin Initials (`cn-text-tools`)**: Line-by-line UTF-8/GBK/Latin-1/Windows-1252 Chinese mojibake repair (preserving clean lines & flagging damaged bytes), width toggle, and GB2312 Level-1 + Level-2 Hanzi Pinyin initials.
  - **CN ID / USCC / Card Validator & Masker (`cn-id-validator`)**: Memory-only GB 11643-1999 18/15→18 Resident ID, GB 32100-2015 USCC, Luhn bank card, and CN mobile validation with automatic masking.
- Upgraded **7 existing tools**:
  - **JSON Toolkit**: Added an interactive **Foldable** formatted JSON viewer (per-element collapse/expand, `L1`/`L2`/`L3` depth folding, syntax highlighting, single-element JSON copy, and Raw Text toggle) preserving 64-bit integer precision.
  - **JSON ↔ POJO / Struct**: Added `package`, `fieldNaming` (`camel`/`snake`/`keep`), `@JsonProperty` mode, nested `static class` toggle, and bidirectional **POJO → JSON** skeleton generation.
  - **SQL Toolkit**: Added **SQL → MyBatis Mapper XML** (`#{param}` inference, `<where>`/`<set>`/`<if>` generation, XML escaping, quoted literal preservation).
  - **String & Line Manipulation**: Added Hanzi, English word, digit, punctuation, paragraph, and estimated reading-time statistics.
  - **Text & Numeral Converter**: Added bidirectional **RMB Capitals → Number** parsing.
  - **Timestamp & DateTime**: Added **Batch (1 per line)** timestamp conversion mode.
  - **Color & Contrast / Codec / JWT**: Added 4-digit `#RGBA`, 148 CSS named colors, Java/Android color snippets, suggested text color, URL-safe/binary hex fallback for Base64 decode, `alg=none` warning, and `iat`/`nbf`/`exp` UTC claim badges.

## 0.7.3 (OpenIDEA v0.1.61 / API 1.24)
- Built against OpenIDEA `v0.1.61` (`engines.openidea = "^1.24"`).
- Made `toolset-modal` non-blocking (`modeless = true`) with optional `pomodoroRevealDialogOnFinish` background reveal and race-free cold-open handling.
- Added live `set_web_tab_badge` status pills/dots for `tool:pomodoro`, `tool:websocket`, and `tool:http-client` (with restored WebTab sync and persistent HTTP error state).
- Added line-level native diff opening from TextDiff and SpringConfig tools via `open-diff` `at: { line, side }` / `host::open_file_diff_at`.

## 0.7.2 (OpenIDEA v0.1.60 / API 1.23)
- Build against OpenIDEA `v0.1.60` (`engines.openidea = "^1.23"`).
- Add `toolset-tab` Editor WebTab (`open-in-tab`) with isolated pending-open state so opening tools in a tab does not clobber sidebar navigation.
- Add native `window.openidea.onFileDrop` and `onFileDragState` across Image Converter, File Verify, Hex Viewer, QR Code, and SVG Studio tools (with size, binary NUL-byte, and `.svg` validation guards).
- Upgrade quick pickers to `host::pick_at` with `host::pick` fallback, mark contextual `hide-pomodoro-overlay` with `hidden = true`, and adopt `#9865` control theme tokens.

## 0.7.1 (OpenIDEA v0.1.58 / API 1.21)
- Build against OpenIDEA `v0.1.58` (`engines.openidea = "^1.21"`).
- Add background Pomodoro timer scheduling (`host::schedule("pomodoro-tick")` / `Event::Timer`) so status bar countdowns, stripe view badges (`host::set_view_badge`), and completion notifications continue updating even when the Toolset panel is closed.

## 0.7.0 (API 1.21)
- Upgrade to OpenIDEA Plugin API `^1.21` (`rev = 9ad7f91`) with `[capabilities.reasons]`, `description-file`, and `change-notes-file`.
- Add `[[contributes.runAnything]]` (`ts` prefix) for instant tool launch, inline UUID/timestamp/Base64/hash generation, and Pomodoro control.
- Add Database Explorer table context menu actions (`generate-pojo-from-table`, `generate-mock-from-table`) using `database_table_schema`.
- Add floating `pomodoro-timer` overlay (`[[contributes.overlays]]`) synced with status bar & sidebar, plus standalone `toolset-modal` dialog (`[[contributes.dialogs]]`) and `Open In › Plain Text` (`open_editor_as_text`).
- Add editor live match & color swatch highlighting via `set_styled_decorations`, HTTP Client SSE streaming via `fetch_stream`, local file picking (`pick_file`) & `watch_paths` reload events, and richer Settings UI (`segmented` & `slider`).

## 0.6.3
- Escape Java `.properties` keys and values per java.util.Properties specification across Config Diff Format Convert and Format Converter.
