import { useEffect, useState } from "react";
import { bridge } from "../bridge";
import { ToolActionBar } from "../components/ToolActionBar";
import { useToolState } from "../hooks/useToolState";
import { tx } from "../i18n";
import type { ToolProps } from "../types";
import { pojoToJson } from "../utils/javaCodegen";

const TARGETS = [
  { id: "java", en: "Java POJO", zh: "Java POJO", lang: "java", ext: "java" },
  { id: "java-record", en: "Java Record", zh: "Java Record", lang: "java", ext: "java" },
  { id: "typescript", en: "TypeScript Interface", zh: "TypeScript 接口", lang: "typescript", ext: "ts" },
  { id: "go", en: "Go Struct", zh: "Go 结构体", lang: "go", ext: "go" },
  { id: "rust", en: "Rust Serde Struct", zh: "Rust 结构体", lang: "rust", ext: "rs" },
];

const SAMPLE_POJO = `public class UserProfile {
    @JsonProperty("user_id")
    private Long userId;
    private String fullName;
    private Boolean active;
    private List<String> roles;
}`;

export default function PojoGenTool({ locale, initialInput, onConsumeInitial }: ToolProps) {
  const [saved, setSaved] = useToolState("pojo-gen", {
    subtab: "json2pojo" as "json2pojo" | "pojo2json",
    target: "java",
    rootName: "UserProfile",
    lombok: true,
    packageName: "",
    fieldNaming: "camel",
    jsonProperty: "auto",
    nestedStatic: false,
    input: '{\n  "user_id": 1001,\n  "full_name": "Ada Lovelace",\n  "active": true,\n  "roles": ["admin", "dev"]\n}',
    pojoInput: SAMPLE_POJO,
    fillSample: false,
  });
  const [output, setOutput] = useState("");
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (initialInput != null) {
      const trimmed = initialInput.trim();
      if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
        setSaved((p) => ({ ...p, subtab: "json2pojo", input: initialInput }));
      } else {
        setSaved((p) => ({ ...p, subtab: "pojo2json", pojoInput: initialInput }));
      }
      onConsumeInitial?.();
    }
  }, [initialInput]);

  const generate = async () => {
    setErr(null);
    try {
      if (saved.subtab === "pojo2json") {
        setOutput(pojoToJson(saved.pojoInput, { fillSample: saved.fillSample }));
        return;
      }
      const res = await bridge.rpc<{ result: string }>("format.pojo", {
        text: saved.input,
        target: saved.target,
        rootName: saved.rootName,
        lombok: saved.lombok,
        packageName: saved.packageName,
        fieldNaming: saved.fieldNaming,
        jsonProperty: saved.jsonProperty,
        nestedStatic: saved.nestedStatic,
      });
      setOutput(res.result);
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const targetMeta = TARGETS.find((t) => t.id === saved.target);
  const isPojoToJson = saved.subtab === "pojo2json";

  return (
    <div className="ts-tool">
      <div className="ts-tool-head">
        <span className="ts-tool-title">{tx(locale, "JSON ↔ POJO / Struct", "JSON ↔ 实体类互转")}</span>
        <ToolActionBar
          locale={locale}
          onImportEditor={(t) =>
            setSaved((p) => (isPojoToJson ? { ...p, pojoInput: t } : { ...p, input: t }))
          }
          onPaste={(t) =>
            setSaved((p) => (isPojoToJson ? { ...p, pojoInput: t } : { ...p, input: t }))
          }
          outputText={output}
          openTabTitle={isPojoToJson ? "Sample" : saved.rootName || "Model"}
          openTabLanguage={isPojoToJson ? "json" : targetMeta?.lang}
          openTabFileName={isPojoToJson ? "sample.json" : `${saved.rootName || "Model"}.${targetMeta?.ext || "txt"}`}
          onClear={() => {
            setOutput("");
            setErr(null);
          }}
        />
      </div>

      <div className="ts-row">
        <button
          type="button"
          className={`ts-pill ${!isPojoToJson ? "active" : ""}`}
          onClick={() => {
            setSaved((p) => ({ ...p, subtab: "json2pojo" }));
            setOutput("");
            setErr(null);
          }}
        >
          {tx(locale, "JSON → POJO / Struct", "JSON → 实体类")}
        </button>
        <button
          type="button"
          className={`ts-pill ${isPojoToJson ? "active" : ""}`}
          onClick={() => {
            setSaved((p) => ({ ...p, subtab: "pojo2json" }));
            setOutput("");
            setErr(null);
          }}
        >
          {tx(locale, "POJO → JSON", "POJO → JSON 骨架")}
        </button>
      </div>

      {!isPojoToJson ? (
        <>
          <div className="ts-row">
            <select className="ts-select" style={{ width: 155 }} value={saved.target} onChange={(e) => setSaved((p) => ({ ...p, target: e.target.value }))}>
              {TARGETS.map((t) => (
                <option key={t.id} value={t.id}>{tx(locale, t.en, t.zh)}</option>
              ))}
            </select>
            <input
              className="ts-input"
              style={{ width: 120 }}
              value={saved.rootName}
              onChange={(e) => setSaved((p) => ({ ...p, rootName: e.target.value }))}
              placeholder={tx(locale, "ClassName", "类名 (UserProfile)")}
            />
            {(saved.target === "java" || saved.target === "java-record") && (
              <>
                <input
                  className="ts-input mono"
                  style={{ width: 145 }}
                  value={saved.packageName}
                  onChange={(e) => setSaved((p) => ({ ...p, packageName: e.target.value }))}
                  placeholder={tx(locale, "package (optional)", "包名 (可选)")}
                />
                <select
                  className="ts-select"
                  style={{ width: 112 }}
                  value={saved.fieldNaming}
                  onChange={(e) => setSaved((p) => ({ ...p, fieldNaming: e.target.value }))}
                  title={tx(locale, "Field naming style", "字段命名规则")}
                >
                  <option value="camel">camelCase</option>
                  <option value="snake">snake_case</option>
                  <option value="keep">{tx(locale, "Keep original", "保留原名")}</option>
                </select>
                <select
                  className="ts-select"
                  style={{ width: 135 }}
                  value={saved.jsonProperty}
                  onChange={(e) => setSaved((p) => ({ ...p, jsonProperty: e.target.value }))}
                  title="@JsonProperty"
                >
                  <option value="auto">@JsonProperty ({tx(locale, "Auto", "按需")})</option>
                  <option value="always">@JsonProperty ({tx(locale, "Always", "总是")})</option>
                  <option value="never">@JsonProperty ({tx(locale, "Never", "不生成")})</option>
                </select>
              </>
            )}
            {saved.target === "java" && (
              <>
                <label className="ts-inline-check">
                  <input type="checkbox" checked={saved.lombok} onChange={(e) => setSaved((p) => ({ ...p, lombok: e.target.checked }))} />
                  Lombok @Data
                </label>
                <label className="ts-inline-check">
                  <input type="checkbox" checked={saved.nestedStatic} onChange={(e) => setSaved((p) => ({ ...p, nestedStatic: e.target.checked }))} />
                  {tx(locale, "Nested static class", "嵌套 static class")}
                </label>
              </>
            )}
            <button type="button" className="ts-btn primary" onClick={generate}>
              {tx(locale, "Generate", "生成")}
            </button>
          </div>

          <textarea className="ts-textarea mono" rows={6} value={saved.input} onChange={(e) => setSaved((p) => ({ ...p, input: e.target.value }))} />
        </>
      ) : (
        <>
          <div className="ts-row">
            <label className="ts-inline-check">
              <input
                type="checkbox"
                checked={saved.fillSample}
                onChange={(e) => setSaved((p) => ({ ...p, fillSample: e.target.checked }))}
              />
              {tx(locale, "Fill sample values (instead of empty defaults)", "填充示例数据（否则用类型默认值）")}
            </label>
            <button type="button" className="ts-btn primary" onClick={generate}>
              {tx(locale, "Generate JSON", "生成 JSON")}
            </button>
          </div>
          <textarea
            className="ts-textarea mono"
            rows={6}
            value={saved.pojoInput}
            onChange={(e) => setSaved((p) => ({ ...p, pojoInput: e.target.value }))}
            placeholder={tx(locale, "Paste Java POJO / Record / field list...", "粘贴 Java POJO / Record 或字段声明（支持 @JsonProperty）...")}
          />
        </>
      )}

      {err && <div className="ts-err">{err}</div>}
      <textarea className="ts-textarea mono" rows={9} readOnly value={output} />
    </div>
  );
}
