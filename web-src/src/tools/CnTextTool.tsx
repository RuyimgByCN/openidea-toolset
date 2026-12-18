import { useEffect, useMemo, useState } from "react";
import { bridge } from "../bridge";
import { ToolActionBar } from "../components/ToolActionBar";
import { useToolState } from "../hooks/useToolState";
import { tx } from "../i18n";
import type { ToolProps } from "../types";
import {
  hanziToPinyinInitials,
  repairMojibake,
  type MojibakeMode,
} from "../utils/cnTextTools";

const SAMPLE_MOJIBAKE = `娴嬭瘯涓枃涔辩爜淇\nNormal Chinese line stays clean: 正常中文行不会被破坏\nÃ¤Â¸Â­Ã¦Â–Â‡UTF-8\n损坏行示例：锟斤拷`;
const SAMPLE_PINYIN = `中华人民共和国\nOpenIDEA 工具箱`;

export default function CnTextTool({ tabId, locale, initialInput, onConsumeInitial }: ToolProps) {
  const [saved, setSaved] = useToolState(`cn-text-${tabId}`, {
    subtab: "mojibake" as "mojibake" | "pinyin",
    mojibakeInput: SAMPLE_MOJIBAKE,
    mojibakeMode: "auto" as MojibakeMode,
    pinyinInput: SAMPLE_PINYIN,
    uppercase: true,
    separator: "",
    keepNonHanzi: true,
  });
  const [widthOut, setWidthOut] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    if (initialInput != null) {
      setSaved((p) => ({
        ...p,
        mojibakeInput: initialInput,
        pinyinInput: initialInput,
      }));
      setWidthOut(null);
      onConsumeInitial?.();
    }
  }, [initialInput]);

  const mojibakeReport = useMemo(
    () => repairMojibake(saved.mojibakeInput, saved.mojibakeMode),
    [saved.mojibakeInput, saved.mojibakeMode],
  );

  const pinyinOut = useMemo(
    () =>
      hanziToPinyinInitials(saved.pinyinInput, {
        uppercase: saved.uppercase,
        separator: saved.separator,
        keepNonHanzi: saved.keepNonHanzi,
      }),
    [saved.pinyinInput, saved.uppercase, saved.separator, saved.keepNonHanzi],
  );

  const runWidth = async (toFull: boolean) => {
    setErr(null);
    try {
      const base = mojibakeReport.output;
      const res = await bridge.rpc<{ result: string }>("text.fullwidth", {
        text: base,
        toFull,
        cjkPunct: true,
      });
      setWidthOut(res.result);
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const activeInput = saved.subtab === "mojibake" ? saved.mojibakeInput : saved.pinyinInput;
  const activeOutput = saved.subtab === "mojibake" ? (widthOut ?? mojibakeReport.output) : pinyinOut;

  return (
    <div className="ts-tool">
      <div className="ts-tool-head">
        <span className="ts-tool-title">{tx(locale, "Mojibake Repair & Pinyin Initials", "中文乱码修复与拼音首字母")}</span>
        <ToolActionBar
          locale={locale}
          onImportEditor={(t) => {
            setWidthOut(null);
            if (saved.subtab === "mojibake") setSaved((p) => ({ ...p, mojibakeInput: t }));
            else setSaved((p) => ({ ...p, pinyinInput: t }));
          }}
          onPaste={(t) => {
            setWidthOut(null);
            if (saved.subtab === "mojibake") setSaved((p) => ({ ...p, mojibakeInput: t }));
            else setSaved((p) => ({ ...p, pinyinInput: t }));
          }}
          outputText={activeOutput}
          diffLeft={activeInput}
          diffRight={activeOutput}
          onClear={() => {
            setWidthOut(null);
            if (saved.subtab === "mojibake") setSaved((p) => ({ ...p, mojibakeInput: "" }));
            else setSaved((p) => ({ ...p, pinyinInput: "" }));
          }}
          onStatus={(m, isErr) => {
            if (isErr) setErr(m);
            else setStatus(m);
          }}
        />
      </div>

      <div className="ts-row">
        <button
          type="button"
          className={`ts-pill ${saved.subtab === "mojibake" ? "active" : ""}`}
          onClick={() => setSaved((p) => ({ ...p, subtab: "mojibake" }))}
        >
          {tx(locale, "Chinese Mojibake Repair", "中文乱码修复")}
        </button>
        <button
          type="button"
          className={`ts-pill ${saved.subtab === "pinyin" ? "active" : ""}`}
          onClick={() => setSaved((p) => ({ ...p, subtab: "pinyin" }))}
        >
          {tx(locale, "Hanzi → Pinyin Initials", "汉字转拼音首字母")}
        </button>
      </div>

      {saved.subtab === "mojibake" ? (
        <>
          <div className="ts-row">
            <select
              className="ts-select"
              style={{ width: 215 }}
              value={saved.mojibakeMode}
              onChange={(e) => {
                setWidthOut(null);
                setSaved((p) => ({ ...p, mojibakeMode: e.target.value as MojibakeMode }));
              }}
            >
              <option value="auto">{tx(locale, "Auto Detect (Line-by-Line)", "逐行智能检测 (推荐)")}</option>
              <option value="utf8-as-gbk">{tx(locale, "UTF-8 read as GBK", "UTF-8 被当成 GBK 读取")}</option>
              <option value="utf8-as-latin1">{tx(locale, "UTF-8 read as Latin-1", "UTF-8 被当成 Latin-1 读取")}</option>
              <option value="utf8-as-cp1252">{tx(locale, "UTF-8 read as Windows-1252", "UTF-8 被当成 Windows-1252")}</option>
              <option value="gbk-as-latin1">{tx(locale, "GBK read as Latin-1", "GBK 被当成 Latin-1 读取")}</option>
              <option value="gbk-as-utf8">{tx(locale, "GBK read as UTF-8", "GBK 被当成 UTF-8 读取")}</option>
            </select>
            <button type="button" className="ts-btn sm" onClick={() => runWidth(false)}>
              {tx(locale, "→ Half-Width", "结果转半角")}
            </button>
            <button type="button" className="ts-btn sm" onClick={() => runWidth(true)}>
              {tx(locale, "→ Full-Width", "结果转全角")}
            </button>
            {widthOut !== null && (
              <button type="button" className="ts-btn sm" onClick={() => setWidthOut(null)}>
                {tx(locale, "Reset Width", "还原宽度")}
              </button>
            )}
            <span className="ts-badge good">
              {tx(locale, `Repaired: ${mojibakeReport.repairedCount}`, `已修复: ${mojibakeReport.repairedCount}`)}
            </span>
            {mojibakeReport.damagedCount > 0 && (
              <span className="ts-badge bad">
                {tx(locale, `Damaged: ${mojibakeReport.damagedCount}`, `字节损坏: ${mojibakeReport.damagedCount}`)}
              </span>
            )}
          </div>

          <textarea
            className="ts-textarea mono"
            rows={5}
            value={saved.mojibakeInput}
            onChange={(e) => {
              setWidthOut(null);
              setSaved((p) => ({ ...p, mojibakeInput: e.target.value }));
            }}
            placeholder={tx(locale, "Paste garbled text (supports mixed clean + mojibake lines)...", "粘贴乱码文本（支持正常行与乱码行混合，逐行识别修复）...")}
          />

          <textarea className="ts-textarea mono" rows={5} readOnly value={activeOutput} />

          <div className="ts-box" style={{ maxHeight: 190, overflowY: "auto" }}>
            <table className="ts-table">
              <thead>
                <tr>
                  <th style={{ width: 42 }}>#</th>
                  <th style={{ width: 140 }}>{tx(locale, "Detection", "识别方式")}</th>
                  <th style={{ width: 90 }}>{tx(locale, "Status", "状态")}</th>
                  <th>{tx(locale, "Detail / Result", "详情与结果")}</th>
                </tr>
              </thead>
              <tbody>
                {mojibakeReport.lines.map((line) => (
                  <tr key={line.lineNumber}>
                    <td className="ts-mono">{line.lineNumber}</td>
                    <td className="ts-mono">{line.detected}</td>
                    <td>
                      <span
                        className={`ts-badge ${
                          line.status === "repaired" ? "good" : line.status === "damaged" ? "bad" : ""
                        }`}
                      >
                        {line.status === "repaired"
                          ? tx(locale, "Repaired", "已修复")
                          : line.status === "damaged"
                            ? tx(locale, "Damaged", "已损坏")
                            : tx(locale, "Clean", "未改动")}
                      </span>
                    </td>
                    <td className="ts-mono">
                      {line.note ? `${line.note} — ${line.result}` : line.result}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <>
          <div className="ts-row">
            <label className="ts-inline-check">
              <input
                type="checkbox"
                checked={saved.uppercase}
                onChange={(e) => setSaved((p) => ({ ...p, uppercase: e.target.checked }))}
              />
              {tx(locale, "UPPERCASE", "大写首字母")}
            </label>
            <label className="ts-inline-check">
              <input
                type="checkbox"
                checked={saved.keepNonHanzi}
                onChange={(e) => setSaved((p) => ({ ...p, keepNonHanzi: e.target.checked }))}
              />
              {tx(locale, "Keep non-Hanzi", "保留非汉字字符")}
            </label>
            <label className="ts-label" style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              {tx(locale, "Separator", "分隔符")}
              <input
                className="ts-input mono"
                style={{ width: 64 }}
                value={saved.separator}
                onChange={(e) => setSaved((p) => ({ ...p, separator: e.target.value }))}
                placeholder="- / _"
              />
            </label>
          </div>

          <textarea
            className="ts-textarea mono"
            rows={5}
            value={saved.pinyinInput}
            onChange={(e) => setSaved((p) => ({ ...p, pinyinInput: e.target.value }))}
            placeholder={tx(locale, "Enter Chinese text...", "输入中文文本...")}
          />
          <textarea className="ts-textarea mono" rows={5} readOnly value={pinyinOut} />
        </>
      )}

      {err && <div className="ts-err">{err}</div>}
      {status && <div className="ts-ok">{status}</div>}
    </div>
  );
}
