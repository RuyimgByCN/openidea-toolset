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
