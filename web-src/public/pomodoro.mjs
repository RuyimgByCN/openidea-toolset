const api = window.openidea;
const phaseEl = document.getElementById("phase");
const timeEl = document.getElementById("time");
const toggleBtn = document.getElementById("toggle-btn");
const resetBtn = document.getElementById("reset-btn");
const openBtn = document.getElementById("open-btn");
const closeBtn = document.getElementById("close-btn");

let state = { phase: "focus", running: false, remainingSeconds: 25 * 60, endEpochMs: null };
let zh = false;

function render() {
  const sec = state.running && state.endEpochMs
    ? Math.max(0, Math.ceil((state.endEpochMs - Date.now()) / 1000))
    : (state.remainingSeconds || 0);
  const m = String(Math.floor(sec / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  if (timeEl) timeEl.textContent = `${m}:${s}`;
  const phaseLabel = state.phase === "shortBreak"
    ? (zh ? "短休息" : "Short Break")
    : state.phase === "longBreak"
      ? (zh ? "长休息" : "Long Break")
      : (zh ? "专注" : "Focus");
  if (phaseEl) phaseEl.textContent = `🍅 ${phaseLabel}`;
  if (toggleBtn) toggleBtn.textContent = state.running ? (zh ? "暂停" : "Pause") : (zh ? "开始" : "Start");
  if (resetBtn) resetBtn.textContent = zh ? "重置" : "Reset";
  if (openBtn) openBtn.textContent = zh ? "详情" : "Open";
}

function send(op, extra = {}) {
  api?.postMessage(JSON.stringify({ op, ...extra }));
}

api?.onMessage((raw) => {
  try {
    const msg = JSON.parse(raw);
    if (msg.locale) zh = String(msg.locale).toLowerCase().startsWith("zh");
    if ((msg.op === "pomodoro-sync" || msg.op === "init") && msg.pomodoro) {
      state = msg.pomodoro;
      render();
    }
  } catch {
    // ignore invalid push payload
  }
});

toggleBtn?.addEventListener("click", () => send("pomodoro-action", { action: "toggle" }));
resetBtn?.addEventListener("click", () => send("pomodoro-action", { action: "reset" }));
openBtn?.addEventListener("click", () => send("pomodoro-action", { action: "open" }));
closeBtn?.addEventListener("click", () => send("pomodoro-action", { action: "hide" }));

setInterval(() => {
  if (state.running) render();
}, 1000);

render();
send("ready");
