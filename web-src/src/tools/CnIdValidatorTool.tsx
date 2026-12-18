import { useEffect, useMemo, useState } from "react";
import { bridge, copyToClipboard } from "../bridge";
import { ToolActionBar } from "../components/ToolActionBar";
import { useToolState } from "../hooks/useToolState";
import { tx } from "../i18n";
import type { ToolProps } from "../types";
import { validateAndMaskBatch, type CnIdKind } from "../utils/cnIdValidator";

const SAMPLE_DATA = `11010519491231002X
110105491231002
91350100M000100Y43
6222020200000000006
13800138000`;

export default function CnIdValidatorTool({ tabId, locale, initialInput, onConsumeInitial }: ToolProps) {
  // Persist only non-sensitive selector; keep actual ID/card/phone input memory-only.
  const [saved, setSaved] = useToolState(`cn-id-${tabId}`, {
    kind: "auto" as CnIdKind,
  });
  const [input, setInput] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (initialInput != null) {
      setInput(initialInput);
      onConsumeInitial?.();
    }
  }, [initialInput]);

  const report = useMemo(() => validateAndMaskBatch(input, saved.kind), [input, saved.kind]);

  return (
    <div className="ts-tool">
      <div className="ts-tool-head">
        <span className="ts-tool-title">{tx(locale, "CN ID / USCC / Card Validator & Masker", "证件号校验与脱敏")}</span>
        <ToolActionBar
          locale={locale}
          onImportEditor={(t) => setInput(t)}
          onPaste={(t) => setInput(t)}
          outputText={report.maskedText}
          onApplyEditor={async (masked) => {
            await bridge.rpc("editor.applyText", { text: masked });
            setStatus(tx(locale, "Applied masked output to editor", "已将脱敏结果写回编辑器"));
          }}
          onClear={() => {
            setInput("");
            setStatus(null);
            setErr(null);
          }}
          onStatus={(m, isErr) => {
            if (isErr) setErr(m);
            else setStatus(m);
          }}
        />
      </div>

      <div className="ts-row" style={{ justifyContent: "space-between" }}>
        <div className="ts-row">
          <select
            className="ts-select"
            style={{ width: 210 }}
            value={saved.kind}
            onChange={(e) => setSaved((p) => ({ ...p, kind: e.target.value as CnIdKind }))}
          >
            <option value="auto">{tx(locale, "Auto Detect (Per Line)", "逐行自动识别")}</option>
            <option value="idcard">{tx(locale, "CN Resident ID (18 / 15→18)", "中国居民身份证 (18位 / 15升18)")}</option>
            <option value="uscc">{tx(locale, "Unified Social Credit Code", "统一社会信用代码 (18位)")}</option>
            <option value="bankcard">{tx(locale, "Bank Card (Luhn)", "银行卡号 (Luhn 校验)")}</option>
            <option value="phone">{tx(locale, "CN Mobile Phone", "中国大陆手机号")}</option>
          </select>
          <button type="button" className="ts-btn sm" onClick={() => setInput(SAMPLE_DATA)}>
            {tx(locale, "Load Samples", "加载测试样例")}
          </button>
          <button
            type="button"
            className="ts-btn sm primary"
            disabled={!report.maskedText}
            onClick={async () => {
              await copyToClipboard(report.maskedText);
              setStatus(tx(locale, "Copied all masked values", "已复制全部脱敏结果"));
            }}
          >
            {tx(locale, "Copy All Masked", "复制全部脱敏")}
          </button>
        </div>
        <span className="ts-badge">
          {tx(locale, "Memory-only · Auto-masked", "仅驻留内存 · 输出自动脱敏")}
        </span>
      </div>

      <textarea
        className="ts-textarea mono"
        rows={5}
        value={input}
        onChange={(e) => setInput(e.target.value)}
        placeholder={tx(
          locale,
          "Enter one or more IDs, USCCs, bank cards, or phone numbers (1 per line, never saved to storage)...",
          "每行输入一个身份证号（15/18位）、统一社会信用代码、银行卡号或手机号（仅驻留内存，不落盘，结果一律脱敏）...",
        )}
      />

      {err && <div className="ts-err">{err}</div>}
      {status && <div className="ts-ok">{status}</div>}

      {report.items.length > 0 && (
        <div className="ts-box" style={{ overflowX: "auto" }}>
          <table className="ts-table">
            <thead>
              <tr>
                <th style={{ width: 38 }}>#</th>
                <th style={{ width: 130 }}>{tx(locale, "Type", "类型")}</th>
                <th style={{ width: 78 }}>{tx(locale, "Status", "状态")}</th>
                <th style={{ width: 185 }}>{tx(locale, "Masked Output", "脱敏结果")}</th>
                <th>{tx(locale, "Parsed Details", "解析与校验说明")}</th>
              </tr>
            </thead>
            <tbody>
              {report.items.map((item) => (
                <tr key={item.lineNumber}>
                  <td className="ts-mono">{item.lineNumber}</td>
                  <td>{tx(locale, item.kindLabelEn, item.kindLabelZh)}</td>
                  <td>
                    <span className={`ts-badge ${item.valid ? "good" : "bad"}`}>
                      {item.valid ? tx(locale, "Valid", "有效") : tx(locale, "Invalid", "无效")}
                    </span>
                  </td>
                  <td className="ts-mono">
                    <div className="ts-row" style={{ justifyContent: "space-between", gap: 4 }}>
                      <span>{item.masked}</span>
                      <button
                        type="button"
                        className="ts-btn sm"
                        onClick={async () => {
                          await copyToClipboard(item.masked);
                          setStatus(tx(locale, `Copied ${item.masked}`, `已复制 ${item.masked}`));
                        }}
                      >
                        {tx(locale, "Copy", "复制")}
                      </button>
                    </div>
                  </td>
                  <td>
                    {item.valid
                      ? tx(locale, item.detailsEn, item.detailsZh)
                      : tx(locale, item.errorEn || item.detailsEn, item.errorZh || item.detailsZh)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
