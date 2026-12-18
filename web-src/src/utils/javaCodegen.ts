export interface ParsedJavaField {
  name: string;
  type: string;
  jsonName?: string;
  isBooleanPrimitive: boolean;
}

export interface ParsedJavaModel {
  rootClassName: string;
  fields: ParsedJavaField[];
  classes: Map<string, ParsedJavaField[]>;
}

const PRIMITIVE_TYPES = new Set([
  "byte",
  "short",
  "int",
  "long",
  "float",
  "double",
  "boolean",
  "char",
]);

function stripJavaCommentsPreservingStrings(src: string): string {
  let out = "";
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '"' || ch === "'") {
      const q = ch;
      out += ch;
      i++;
      while (i < src.length) {
        const c = src[i];
        out += c;
        if (c === "\\" && i + 1 < src.length) {
          out += src[i + 1];
          i += 2;
          continue;
        }
        i++;
        if (c === q) break;
      }
      continue;
    }
    if (ch === "/" && src[i + 1] === "/") {
      i += 2;
      while (i < src.length && src[i] !== "\n") i++;
      continue;
    }
    if (ch === "/" && src[i + 1] === "*") {
      i += 2;
      while (i + 1 < src.length && !(src[i] === "*" && src[i + 1] === "/")) i++;
      i = Math.min(i + 2, src.length);
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

function splitTopLevelParams(raw: string): string[] {
  const parts: string[] = [];
  let cur = "";
  let angle = 0;
  let paren = 0;
  let inQuote: string | null = null;
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (inQuote) {
      cur += c;
      if (c === "\\" && i + 1 < raw.length) {
        cur += raw[++i];
      } else if (c === inQuote) {
        inQuote = null;
      }
      continue;
    }
    if (c === '"' || c === "'") {
      inQuote = c;
      cur += c;
    } else if (c === "<") {
      angle++;
      cur += c;
    } else if (c === ">") {
      angle = Math.max(0, angle - 1);
      cur += c;
    } else if (c === "(") {
      paren++;
      cur += c;
    } else if (c === ")") {
      paren = Math.max(0, paren - 1);
      cur += c;
    } else if (c === "," && angle === 0 && paren === 0) {
      if (cur.trim()) parts.push(cur.trim());
      cur = "";
    } else {
      cur += c;
    }
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

function extractJsonAlias(annotationsText: string): string | undefined {
  const patterns = [
    /@JsonProperty\s*\(\s*(?:value\s*=\s*)?"([^"]+)"\s*\)/,
    /@SerializedName\s*\(\s*(?:value\s*=\s*)?"([^"]+)"/,
    /@JSONField\s*\([^)]*name\s*=\s*"([^"]+)"/,
  ];
  for (const re of patterns) {
    const m = annotationsText.match(re);
    if (m?.[1]) return m[1];
  }
  return undefined;
}

function stripLeadingAnnotationsAndModifiers(stmt: string): {
  jsonName?: string;
  cleaned: string;
} {
  let jsonName: string | undefined;
  let s = stmt.trim();

  // Extract annotations carefully (handling parentheses with strings).
  let annoBuf = "";
  while (s.startsWith("@")) {
    let i = 1;
    while (i < s.length && /[A-Za-z0-9_.$]/.test(s[i])) i++;
    while (i < s.length && /\s/.test(s[i])) i++;
    if (s[i] === "(") {
      let depth = 0;
      let q: string | null = null;
      while (i < s.length) {
        const c = s[i];
        if (q) {
          if (c === "\\" && i + 1 < s.length) i += 2;
          else {
            if (c === q) q = null;
            i++;
          }
          continue;
        }
        if (c === '"' || c === "'") {
          q = c;
          i++;
        } else if (c === "(") {
          depth++;
          i++;
        } else if (c === ")") {
          depth--;
          i++;
          if (depth === 0) break;
        } else {
          i++;
        }
      }
    }
    annoBuf += " " + s.slice(0, i);
    s = s.slice(i).trim();
  }
  jsonName = extractJsonAlias(annoBuf);

  const mods = /^(?:(?:public|private|protected|static|final|transient|volatile)\s+)+/;
  s = s.replace(mods, "").trim();
  return { jsonName, cleaned: s };
}

function parseFieldDeclaration(stmt: string): ParsedJavaField | null {
  const { jsonName, cleaned } = stripLeadingAnnotationsAndModifiers(stmt);
  if (!cleaned) return null;
  // Drop initializer `= ...` outside generic/parens
  let lhs = cleaned;
  let angle = 0;
  let q: string | null = null;
  for (let i = 0; i < cleaned.length; i++) {
    const c = cleaned[i];
    if (q) {
      if (c === "\\" && i + 1 < cleaned.length) i++;
      else if (c === q) q = null;
      continue;
    }
    if (c === '"' || c === "'") q = c;
    else if (c === "<") angle++;
    else if (c === ">") angle = Math.max(0, angle - 1);
    else if (c === "=" && angle === 0) {
      lhs = cleaned.slice(0, i).trim();
      break;
    }
  }
  if (!lhs || lhs.includes("(") || lhs.includes(")")) return null;
  // Find final identifier token
  const m = lhs.match(/^([\s\S]+?)\s+([A-Za-z_$][A-Za-z0-9_$]*(?:\[\])*)$/);
  if (!m) {
    // Support bare field name (e.g. `userId` on its own line)
    if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(lhs)) {
      return {
        name: lhs,
        type: "Object",
        jsonName,
        isBooleanPrimitive: false,
      };
    }
    return null;
  }
  let type = m[1].replace(/\s+/g, " ").trim();
  let name = m[2].trim();
  while (name.endsWith("[]")) {
    name = name.slice(0, -2);
    type += "[]";
  }
  if (!name || /^(return|class|interface|enum|record|package|import)$/.test(type)) {
    return null;
  }
  return {
    name,
    type,
    jsonName,
    isBooleanPrimitive: type === "boolean",
  };
}

function parseStatementsFromBlock(blockText: string): ParsedJavaField[] {
  const fields: ParsedJavaField[] = [];
  const seenNames = new Set<string>();
  const addField = (f: ParsedJavaField | null) => {
    if (f && !seenNames.has(f.name)) {
      seenNames.add(f.name);
      fields.push(f);
    }
  };

  // Split by `;` or `\n` at angle/paren depth 0 (skipping `{ ... }` bodies)
  let buf = "";
  let brace = 0;
  let paren = 0;
  let angle = 0;
  let q: string | null = null;

  for (let i = 0; i < blockText.length; i++) {
    const c = blockText[i];
    if (q) {
      buf += c;
      if (c === "\\" && i + 1 < blockText.length) {
        buf += blockText[++i];
      } else if (c === q) {
        q = null;
      }
      continue;
    }
    if (c === '"' || c === "'") {
      q = c;
      buf += c;
      continue;
    }
    if (c === "{") {
      if (brace === 0) {
        // Method / inner block header: discard so methods aren't misread as fields
        buf = "";
      }
      brace++;
      continue;
    }
    if (c === "}") {
      brace = Math.max(0, brace - 1);
      if (brace === 0) buf = "";
      continue;
    }
    if (brace > 0) continue;

    if (c === "(") paren++;
    else if (c === ")") paren = Math.max(0, paren - 1);
    else if (c === "<") angle++;
    else if (c === ">") angle = Math.max(0, angle - 1);

    if (c === ";" && paren === 0 && angle === 0) {
      const trimmed = buf.trim();
      if (trimmed && !/^(package|import)\s/.test(trimmed)) {
        addField(parseFieldDeclaration(trimmed));
      }
      buf = "";
    } else if (c === "\n" && paren === 0 && angle === 0) {
      const trimmed = buf.trim();
      // Only treat newline as delimiter for annotation-free bare lines without trailing `;`
      if (
        trimmed &&
        !trimmed.startsWith("@") &&
        !/^(package|import)\s/.test(trimmed) &&
        /^[A-Za-z_$][A-Za-z0-9_$<>[\].,\s]*$/.test(trimmed)
      ) {
        addField(parseFieldDeclaration(trimmed));
        buf = "";
      } else {
        buf += "\n";
      }
    } else {
      buf += c;
    }
  }
  const tail = buf.trim();
  if (tail && !/^(package|import)\s/.test(tail)) {
    addField(parseFieldDeclaration(tail));
  }
  return fields;
}

export function parseJavaFields(input: string): ParsedJavaModel {
  const clean = stripJavaCommentsPreservingStrings(input);
  const classes = new Map<string, ParsedJavaField[]>();
  let rootClassName = "Root";

  // Detect Java record header with balanced parens (annotations may contain parens)
  const recordStart = clean.match(/\brecord\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*\(/);
  if (recordStart && recordStart.index !== undefined) {
    rootClassName = recordStart[1];
    const openIdx = recordStart.index + recordStart[0].length;
    let depth = 1;
    let i = openIdx;
    let q: string | null = null;
    while (i < clean.length && depth > 0) {
      const c = clean[i];
      if (q) {
        if (c === "\\" && i + 1 < clean.length) i += 2;
        else {
          if (c === q) q = null;
          i++;
        }
        continue;
      }
      if (c === '"' || c === "'") q = c;
      else if (c === "(") depth++;
      else if (c === ")") depth--;
      i++;
    }
    const headerBody = depth === 0 ? clean.slice(openIdx, i - 1) : clean.slice(openIdx);
    const params = splitTopLevelParams(headerBody);
    const recFields: ParsedJavaField[] = [];
    for (const p of params) {
      const f = parseFieldDeclaration(p);
      if (f) recFields.push(f);
    }
    classes.set(rootClassName, recFields);
    return { rootClassName, fields: recFields, classes };
  }

  // Extract classes by scanning `{ ... }` blocks preceded by `class Name`
  const classHeaderRe = /\bclass\s+([A-Za-z_$][A-Za-z0-9_$]*)(?:\s+(?:extends|implements)[^{]*)?\s*\{/g;
  const spans: Array<{ name: string; bodyStart: number; bodyEnd: number }> = [];
  let m: RegExpExecArray | null;
  while ((m = classHeaderRe.exec(clean)) !== null) {
    const name = m[1];
    const bodyStart = classHeaderRe.lastIndex;
    let depth = 1;
    let i = bodyStart;
    let q: string | null = null;
    while (i < clean.length && depth > 0) {
      const c = clean[i];
      if (q) {
        if (c === "\\" && i + 1 < clean.length) i += 2;
        else {
          if (c === q) q = null;
          i++;
        }
        continue;
      }
      if (c === '"' || c === "'") q = c;
      else if (c === "{") depth++;
      else if (c === "}") depth--;
      i++;
    }
    spans.push({ name, bodyStart, bodyEnd: depth === 0 ? i - 1 : clean.length });
  }

  if (spans.length > 0) {
    rootClassName = spans[0].name;
    for (const span of spans) {
      // Mask nested class spans so outer class only sees its own fields
      let ownBody = clean.slice(span.bodyStart, span.bodyEnd);
      for (const other of spans) {
        if (other !== span && other.bodyStart > span.bodyStart && other.bodyEnd <= span.bodyEnd) {
          const relStart = other.bodyStart - span.bodyStart;
          const relEnd = other.bodyEnd - span.bodyStart;
          const maskLen = Math.max(0, relEnd - relStart);
          ownBody = ownBody.slice(0, relStart) + " ".repeat(maskLen) + ownBody.slice(relEnd);
        }
      }
      classes.set(span.name, parseStatementsFromBlock(ownBody));
    }
    return {
      rootClassName,
      fields: classes.get(rootClassName) ?? [],
      classes,
    };
  }

  // Fallback: raw field lines without class wrapper
  const fields = parseStatementsFromBlock(clean);
  classes.set(rootClassName, fields);
  return { rootClassName, fields, classes };
}

function splitGenericArgs(inner: string): string[] {
  return splitTopLevelParams(inner);
}

function simpleTypeName(rawType: string): string {
  const noGenerics = rawType.replace(/<.*>$/, "").trim();
  const dotIdx = noGenerics.lastIndexOf(".");
  return dotIdx >= 0 ? noGenerics.slice(dotIdx + 1) : noGenerics;
}

function defaultForJavaType(
  rawType: string,
  classes: Map<string, ParsedJavaField[]>,
  fillSample: boolean,
  visited: Set<string>,
  fieldName = "value",
): unknown {
  const t = rawType.trim();
  if (t.endsWith("[]")) {
    if (!fillSample) return [];
    const elem = t.slice(0, -2).trim();
    return [defaultForJavaType(elem, classes, fillSample, visited, fieldName)];
  }

  const genMatch = t.match(/^([A-Za-z0-9_.$]+)\s*<([\s\S]+)>$/);
  if (genMatch) {
    const outer = simpleTypeName(genMatch[1]);
    const args = splitGenericArgs(genMatch[2]);
    if (["List", "ArrayList", "LinkedList", "Set", "HashSet", "LinkedHashSet", "Collection", "Iterable"].includes(outer)) {
      if (!fillSample && !(args[0] && classes.has(simpleTypeName(args[0])))) {
        return [];
      }
      if (!args[0]) return [];
      return [defaultForJavaType(args[0], classes, fillSample, visited, fieldName)];
    }
    if (["Map", "HashMap", "LinkedHashMap", "TreeMap", "ConcurrentHashMap"].includes(outer)) {
      if (fillSample && args.length >= 2) {
        return { key: defaultForJavaType(args[1], classes, fillSample, visited, "key") };
      }
      return {};
    }
    if (outer === "Optional" && args[0]) {
      return defaultForJavaType(args[0], classes, fillSample, visited, fieldName);
    }
  }

  const base = simpleTypeName(t);
  if (classes.has(base)) {
    if (visited.has(base)) return {};
    const nextVisited = new Set(visited);
    nextVisited.add(base);
    const obj: Record<string, unknown> = {};
    for (const f of classes.get(base) ?? []) {
      obj[f.jsonName || f.name] = defaultForJavaType(f.type, classes, fillSample, nextVisited, f.name);
    }
    return obj;
  }

  switch (base) {
    case "String":
    case "CharSequence":
    case "char":
    case "Character":
      return fillSample ? `${fieldName}_sample` : "";
    case "int":
    case "Integer":
    case "long":
    case "Long":
    case "short":
    case "Short":
    case "byte":
    case "Byte":
    case "BigInteger":
      return fillSample ? 1 : 0;
    case "double":
    case "Double":
    case "float":
    case "Float":
    case "BigDecimal":
      return fillSample ? 99.5 : 0.0;
    case "boolean":
    case "Boolean":
      return fillSample;
    case "LocalDate":
      return fillSample ? "2026-01-01" : "";
    case "LocalTime":
      return fillSample ? "12:00:00" : "";
    case "LocalDateTime":
    case "Instant":
    case "ZonedDateTime":
    case "OffsetDateTime":
    case "Date":
    case "Timestamp":
      return fillSample ? "2026-01-01T00:00:00Z" : "";
    case "UUID":
      return fillSample ? "550e8400-e29b-41d4-a716-446655440000" : "";
    case "List":
    case "Set":
    case "Collection":
      return [];
    case "Map":
    case "Object":
      return {};
    default:
      return {};
  }
}

export function pojoToJson(
  input: string,
  options: { fillSample?: boolean; indent?: number } = {},
): string {
  const fillSample = options.fillSample ?? false;
  const indent = options.indent ?? 2;
  const model = parseJavaFields(input);
  if (model.fields.length === 0) {
    throw new Error("No Java fields detected");
  }
  const visited = new Set<string>([model.rootClassName]);
  const obj: Record<string, unknown> = {};
  for (const f of model.fields) {
    obj[f.jsonName || f.name] = defaultForJavaType(f.type, model.classes, fillSample, visited, f.name);
  }
  return JSON.stringify(obj, null, indent);
}

function capFirst(name: string): string {
  return name ? name[0].toUpperCase() + name.slice(1) : "";
}

function getterCall(srcVar: string, field: ParsedJavaField): string {
  if (!srcVar) return `/* ${field.name} */`;
  const prefix = field.isBooleanPrimitive ? "is" : "get";
  return `${srcVar}.${prefix}${capFirst(field.name)}()`;
}

export function generateSetterBuilder(
  input: string,
  options: {
    style: "setter" | "builder" | "copy";
    className?: string;
    targetVar?: string;
    sourceVar?: string;
    nullCheck?: boolean;
  },
): string {
  const model = parseJavaFields(input);
  if (model.fields.length === 0) {
    throw new Error("No Java fields detected");
  }
  const cls = options.className?.trim() || (model.rootClassName !== "Root" ? model.rootClassName : "TargetDto");
  const targetVar = options.targetVar?.trim() || "target";
  const sourceVar = options.sourceVar?.trim() || "";
  const nullCheck = options.nullCheck ?? false;

  if (options.style === "copy") {
    const src = sourceVar || "source";
    const fieldList = model.fields.map((f) => f.name).join(", ");
    return [
      `BeanUtils.copyProperties(${src}, ${targetVar});`,
      `// Copied ${model.fields.length} field(s) to ${cls}: ${fieldList}`,
    ].join("\n");
  }

  if (options.style === "builder") {
    if (nullCheck && sourceVar) {
      const builderVar = "builder";
      const lines = [`${cls}.${cls}Builder ${builderVar} = ${cls}.builder();`];
      for (const f of model.fields) {
        const g = getterCall(sourceVar, f);
        if (PRIMITIVE_TYPES.has(f.type)) {
          lines.push(`${builderVar}.${f.name}(${g});`);
        } else {
          lines.push(`if (${g} != null) {`);
          lines.push(`    ${builderVar}.${f.name}(${g});`);
          lines.push(`}`);
        }
      }
      lines.push(`${cls} ${targetVar} = ${builderVar}.build();`);
      return lines.join("\n");
    }

    const lines = [`${cls} ${targetVar} = ${cls}.builder()`];
    for (const f of model.fields) {
      lines.push(`    .${f.name}(${getterCall(sourceVar, f)})`);
    }
    lines.push("    .build();");
    return lines.join("\n");
  }

  // setter style
  const lines = [`${cls} ${targetVar} = new ${cls}();`];
  for (const f of model.fields) {
    const valExpr = getterCall(sourceVar, f);
    const stmt = `${targetVar}.set${capFirst(f.name)}(${valExpr});`;
    if (nullCheck && sourceVar && !PRIMITIVE_TYPES.has(f.type)) {
      lines.push(`if (${valExpr} != null) {`);
      lines.push(`    ${stmt}`);
      lines.push("}");
    } else {
      lines.push(stmt);
    }
  }
  return lines.join("\n");
}

function deriveVoClassName(srcName: string): string {
  if (srcName === "Root") return "TargetVo";
  if (srcName.endsWith("DTO")) return `${srcName.slice(0, -3)}VO`;
  if (srcName.endsWith("Dto")) return `${srcName.slice(0, -3)}Vo`;
  if (srcName.endsWith("Entity")) return `${srcName.slice(0, -6)}Vo`;
  return `${srcName}Vo`;
}

function parseRenameRules(raw: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#") || line.startsWith("//")) continue;
    const m = line.match(/^([A-Za-z_$][A-Za-z0-9_$]*)\s*(?::|->|=)\s*([A-Za-z_$][A-Za-z0-9_$]*)$/);
    if (m) {
      map.set(m[1], m[2]);
    }
  }
  return map;
}

export function generateDtoVo(
  input: string,
  options: {
    targetClassName?: string;
    renameRules?: string;
    packageName?: string;
    lombok?: boolean;
    style: "setter" | "builder";
    nullCheck?: boolean;
    bidirectional?: boolean;
  },
): { voClass: string; converter: string; combined: string } {
  const model = parseJavaFields(input);
  if (model.fields.length === 0) {
    throw new Error("No Java fields detected");
  }
  const srcCls = model.rootClassName === "Root" ? "SourceDto" : model.rootClassName;
  const voCls = options.targetClassName?.trim() || deriveVoClassName(model.rootClassName);
  const renames = parseRenameRules(options.renameRules ?? "");
  const lombok = options.lombok ?? true;
  const nullCheck = options.nullCheck ?? false;
  const pkg = (options.packageName ?? "").trim().replace(/;+$/, "");

  const voFields = model.fields.map((f) => ({
    ...f,
    voName: renames.get(f.name) ?? f.name,
  }));

  const classLines: string[] = [];
  if (pkg) classLines.push(`package ${pkg};`, "");
  if (lombok) {
    classLines.push("@Data");
    if (options.style === "builder") {
      classLines.push("@Builder", "@NoArgsConstructor", "@AllArgsConstructor");
    }
  }
  classLines.push(`public class ${voCls} {`);
  for (const f of voFields) {
    classLines.push(`    private ${f.type} ${f.voName};`);
  }
  if (!lombok) {
    for (const f of voFields) {
      const m = capFirst(f.voName);
      const getPrefix = f.isBooleanPrimitive ? "is" : "get";
      classLines.push(
        "",
        `    public ${f.type} ${getPrefix}${m}() { return ${f.voName}; }`,
        `    public void set${m}(${f.type} ${f.voName}) { this.${f.voName} = ${f.voName}; }`,
      );
    }
  }
  classLines.push("}");
  const voClass = classLines.join("\n");

  const renderMappingMethod = (
    fnName: string,
    fromCls: string,
    toCls: string,
    fromVar: string,
    toVar: string,
    pairs: Array<{ fromField: ParsedJavaField; toName: string; toType: string }>,
  ): string => {
    const out: string[] = [
      `public static ${toCls} ${fnName}(${fromCls} ${fromVar}) {`,
      `    if (${fromVar} == null) {`,
      `        return null;`,
      `    }`,
    ];
    if (options.style === "builder") {
      if (nullCheck) {
        out.push(`    ${toCls}.${toCls}Builder builder = ${toCls}.builder();`);
        for (const p of pairs) {
          const g = getterCall(fromVar, p.fromField);
          if (PRIMITIVE_TYPES.has(p.fromField.type)) {
            out.push(`    builder.${p.toName}(${g});`);
          } else {
            out.push(`    if (${g} != null) {`);
            out.push(`        builder.${p.toName}(${g});`);
            out.push(`    }`);
          }
        }
        out.push(`    return builder.build();`);
      } else {
        out.push(`    return ${toCls}.builder()`);
        for (const p of pairs) {
          out.push(`        .${p.toName}(${getterCall(fromVar, p.fromField)})`);
        }
        out.push(`        .build();`);
      }
    } else {
      out.push(`    ${toCls} ${toVar} = new ${toCls}();`);
      for (const p of pairs) {
        const g = getterCall(fromVar, p.fromField);
        const stmt = `${toVar}.set${capFirst(p.toName)}(${g});`;
        if (nullCheck && !PRIMITIVE_TYPES.has(p.fromField.type)) {
          out.push(`    if (${g} != null) {`);
          out.push(`        ${stmt}`);
          out.push(`    }`);
        } else {
          out.push(`    ${stmt}`);
        }
      }
      out.push(`    return ${toVar};`);
    }
    out.push("}");
    return out.join("\n");
  };

  const toVoMethod = renderMappingMethod(
    `to${capFirst(voCls)}`,
    srcCls,
    voCls,
    "src",
    "vo",
    voFields.map((f) => ({ fromField: f, toName: f.voName, toType: f.type })),
  );

  const methods = [toVoMethod];
  if (options.bidirectional) {
    const toDtoMethod = renderMappingMethod(
      `to${capFirst(srcCls)}`,
      voCls,
      srcCls,
      "vo",
      "dto",
      voFields.map((f) => ({
        fromField: { ...f, name: f.voName },
        toName: f.name,
        toType: f.type,
      })),
    );
    methods.push(toDtoMethod);
  }

  const converter = methods.join("\n\n");
  return {
    voClass,
    converter,
    combined: `${voClass}\n\n// --- Mapping Helper ---\n${converter}`,
  };
}
