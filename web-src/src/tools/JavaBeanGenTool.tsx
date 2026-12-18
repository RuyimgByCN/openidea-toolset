import { useEffect, useState } from "react";
import { copyToClipboard } from "../bridge";
import { ToolActionBar } from "../components/ToolActionBar";
import { useToolState } from "../hooks/useToolState";
import { tx } from "../i18n";
import type { ToolProps } from "../types";
import { generateDtoVo, generateSetterBuilder } from "../utils/javaCodegen";

const SAMPLE_JAVA = `public class UserDto {
    private Long id;
    private String username;
    private String email;
    private boolean active;
}`;

const SAMPLE_RENAME = `username:userName\nemail:contactEmail`;

export default function JavaBeanGenTool({ tabId, locale, initialInput, onConsumeInitial }: ToolProps) {
  const [saved, setSaved] = useToolState(`java-bean-${tabId}`, {
    subtab: "setter" as "setter" | "dtovo",
    input: SAMPLE_JAVA,
    style: "setter" as "setter" | "builder" | "copy",
    className: "",
    targetVar: "target",
    sourceVar: "source",
    nullCheck: false,
    voClassName: "",
    voPackage: "",
    voLombok: true,
    voStyle: "builder" as "setter" | "builder",
    voNullCheck: false,
    voBidirectional: false,
    renameRules: SAMPLE_RENAME,
  });

  const [output, setOutput] = useState("");
  const [voClassOut, setVoClassOut] = useState("");
  const [voConvOut, setVoConvOut] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    if (initialInput != null) {
      setSaved((p) => ({ ...p, input: initialInput }));
      onConsumeInitial?.();
    }
  }, [initialInput]);

  useEffect(() => {
    setErr(null);
    if (!saved.input.trim()) {
      setOutput("");
      setVoClassOut("");
      setVoConvOut("");
      return;
    }
    try {
      if (saved.subtab === "setter") {
        const res = generateSetterBuilder(saved.input, {
          style: saved.style,
          className: saved.className,
          targetVar: saved.targetVar,
          sourceVar: saved.sourceVar,
          nullCheck: saved.nullCheck,
        });
        setOutput(res);
      } else {
        const res = generateDtoVo(saved.input, {
          targetClassName: saved.voClassName,
          renameRules: saved.renameRules,
          packageName: saved.voPackage,
          lombok: saved.voLombok,
          style: saved.voStyle,
          nullCheck: saved.voNullCheck,
          bidirectional: saved.voBidirectional,
        });
        setVoClassOut(res.voClass);
        setVoConvOut(res.converter);
        setOutput(res.combined);
      }
    } catch (e) {
      setErr((e as Error).message);
      setOutput("");
    }
  }, [
    saved.subtab,
    saved.input,
    saved.style,
    saved.className,
    saved.targetVar,
    saved.sourceVar,
    saved.nullCheck,
    saved.voClassName,
    saved.voPackage,
    saved.voLombok,
    saved.voStyle,
    saved.voNullCheck,
    saved.voBidirectional,
    saved.renameRules,
  ]);

  return (
    <div className="ts-tool">
      <div className="ts-tool-head">
        <span className="ts-tool-title">{tx(locale, "Java Setter / Builder & DTO↔VO", "Java Setter/Builder 与 DTO↔VO")}</span>
        <ToolActionBar
          locale={locale}
          onImportEditor={(t) => setSaved((p) => ({ ...p, input: t }))}
          onPaste={(t) => setSaved((p) => ({ ...p, input: t }))}
          outputText={output}
          openTabTitle={saved.subtab === "setter" ? "JavaAssignment" : saved.voClassName || "TargetVo"}
          openTabLanguage="java"
          openTabFileName={`${saved.subtab === "setter" ? "JavaAssignment" : saved.voClassName || "TargetVo"}.java`}
          onClear={() => {
            setSaved((p) => ({ ...p, input: "" }));
            setOutput("");
            setVoClassOut("");
            setVoConvOut("");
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
          className={`ts-pill ${saved.subtab === "setter" ? "active" : ""}`}
          onClick={() => setSaved((p) => ({ ...p, subtab: "setter" }))}
        >
          {tx(locale, "Setter / Builder Chain", "Setter / Builder 链")}
        </button>
        <button
          type="button"
          className={`ts-pill ${saved.subtab === "dtovo" ? "active" : ""}`}
          onClick={() => setSaved((p) => ({ ...p, subtab: "dtovo" }))}
        >
          {tx(locale, "DTO ↔ VO Skeleton", "DTO ↔ VO 骨架")}
        </button>
      </div>

      {saved.subtab === "setter" ? (
        <>
          <div className="ts-row">
            <select
              className="ts-select"
              style={{ width: 175 }}
              value={saved.style}
              onChange={(e) => setSaved((p) => ({ ...p, style: e.target.value as "setter" | "builder" | "copy" }))}
            >
              <option value="setter">{tx(locale, "setXxx() Chain", "setXxx() 链式赋值")}</option>
              <option value="builder">{tx(locale, ".builder().x().build()", "Lombok Builder 链")}</option>
              <option value="copy">BeanUtils.copyProperties</option>
            </select>
            <input
              className="ts-input mono"
              style={{ width: 120 }}
              value={saved.className}
              onChange={(e) => setSaved((p) => ({ ...p, className: e.target.value }))}
              placeholder={tx(locale, "ClassName", "类名 (自动识别)")}
            />
            <input
              className="ts-input mono"
              style={{ width: 95 }}
              value={saved.targetVar}
              onChange={(e) => setSaved((p) => ({ ...p, targetVar: e.target.value }))}
              placeholder="target"
              title={tx(locale, "Target variable", "目标变量名")}
            />
            <input
              className="ts-input mono"
              style={{ width: 95 }}
              value={saved.sourceVar}
              onChange={(e) => setSaved((p) => ({ ...p, sourceVar: e.target.value }))}
              placeholder="source"
              title={tx(locale, "Source variable (empty = placeholder)", "源变量名（留空输出占位符）")}
            />
            {saved.style !== "copy" && (
              <label className="ts-inline-check">
                <input
                  type="checkbox"
                  checked={saved.nullCheck}
                  onChange={(e) => setSaved((p) => ({ ...p, nullCheck: e.target.checked }))}
                />
                {tx(locale, "!= null check", "!= null 判空")}
              </label>
            )}
          </div>

          <textarea
            className="ts-textarea mono"
            rows={6}
            value={saved.input}
            onChange={(e) => setSaved((p) => ({ ...p, input: e.target.value }))}
            placeholder={tx(locale, "Paste Java class or field lines...", "粘贴 Java 类或字段列表（如 private Long id; 或每行一个字段名）...")}
          />
          {err && <div className="ts-err">{err}</div>}
          {status && <div className="ts-ok">{status}</div>}
          <textarea className="ts-textarea mono" rows={9} readOnly value={output} />
        </>
      ) : (
        <>
          <div className="ts-row">
            <input
              className="ts-input mono"
              style={{ width: 130 }}
              value={saved.voClassName}
              onChange={(e) => setSaved((p) => ({ ...p, voClassName: e.target.value }))}
              placeholder={tx(locale, "Target VO (auto)", "目标 VO 类名 (自动)")}
            />
            <input
              className="ts-input mono"
              style={{ width: 150 }}
              value={saved.voPackage}
              onChange={(e) => setSaved((p) => ({ ...p, voPackage: e.target.value }))}
              placeholder={tx(locale, "package (optional)", "包名 (可选)")}
            />
            <select
              className="ts-select"
              style={{ width: 120 }}
              value={saved.voStyle}
              onChange={(e) => setSaved((p) => ({ ...p, voStyle: e.target.value as "setter" | "builder" }))}
            >
              <option value="builder">Builder</option>
              <option value="setter">Setter</option>
            </select>
            <label className="ts-inline-check">
              <input
                type="checkbox"
                checked={saved.voLombok}
                onChange={(e) => setSaved((p) => ({ ...p, voLombok: e.target.checked }))}
              />
              Lombok
            </label>
            <label className="ts-inline-check">
              <input
                type="checkbox"
                checked={saved.voNullCheck}
                onChange={(e) => setSaved((p) => ({ ...p, voNullCheck: e.target.checked }))}
              />
              != null
            </label>
            <label className="ts-inline-check">
              <input
                type="checkbox"
                checked={saved.voBidirectional}
                onChange={(e) => setSaved((p) => ({ ...p, voBidirectional: e.target.checked }))}
              />
              {tx(locale, "Bidirectional", "双向互转")}
            </label>
          </div>

          <div className="ts-split">
            <label className="ts-label">
              {tx(locale, "Source DTO Class / Fields", "源 DTO 类或字段列表")}
              <textarea
                className="ts-textarea mono"
                rows={7}
                value={saved.input}
                onChange={(e) => setSaved((p) => ({ ...p, input: e.target.value }))}
              />
            </label>
            <label className="ts-label">
              {tx(locale, "Rename Rules (oldField:newField per line)", "字段改名映射（每行一条：旧字段:新字段）")}
              <textarea
                className="ts-textarea mono"
                rows={7}
                value={saved.renameRules}
                onChange={(e) => setSaved((p) => ({ ...p, renameRules: e.target.value }))}
                placeholder={"user_id:userId\nemail:contactEmail"}
              />
            </label>
          </div>

          {err && <div className="ts-err">{err}</div>}
          {status && <div className="ts-ok">{status}</div>}

          <div className="ts-split">
            <div className="ts-col">
              <div className="ts-row" style={{ justifyContent: "space-between" }}>
                <span className="ts-label">{tx(locale, "Target VO Class", "目标 VO 类")}</span>
                <button
                  type="button"
                  className="ts-btn sm"
                  disabled={!voClassOut}
                  onClick={async () => {
                    await copyToClipboard(voClassOut);
                    setStatus(tx(locale, "Copied VO class", "已复制 VO 类"));
                  }}
                >
                  {tx(locale, "Copy VO", "复制 VO")}
                </button>
              </div>
              <textarea className="ts-textarea mono" rows={8} readOnly value={voClassOut} />
            </div>
            <div className="ts-col">
              <div className="ts-row" style={{ justifyContent: "space-between" }}>
                <span className="ts-label">{tx(locale, "Mapping Converter", "转换方法")}</span>
                <button
                  type="button"
                  className="ts-btn sm"
                  disabled={!voConvOut}
                  onClick={async () => {
                    await copyToClipboard(voConvOut);
                    setStatus(tx(locale, "Copied converter", "已复制转换方法"));
                  }}
                >
                  {tx(locale, "Copy Converter", "复制转换")}
                </button>
              </div>
              <textarea className="ts-textarea mono" rows={8} readOnly value={voConvOut} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
