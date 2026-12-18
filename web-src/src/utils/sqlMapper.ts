export interface SqlMapperOptions {
  statementId?: string;
  parameterType?: string;
  resultType?: string;
  dynamicTags?: boolean;
  checkEmptyString?: boolean;
}

export interface SqlMapperResult {
  xml: string;
  statementType: "select" | "insert" | "update" | "delete" | "sql";
  params: string[];
}

interface SqlToken {
  kind: "word" | "string" | "quotedIdent" | "comment" | "param" | "punct" | "ws";
  text: string;
}

function tokenizeSql(sql: string): SqlToken[] {
  const tokens: SqlToken[] = [];
  let i = 0;
  while (i < sql.length) {
    const ch = sql[i];
    if (/\s/.test(ch)) {
      let j = i + 1;
      while (j < sql.length && /\s/.test(sql[j])) j++;
      tokens.push({ kind: "ws", text: sql.slice(i, j) });
      i = j;
      continue;
    }
    if (ch === "-" && sql[i + 1] === "-") {
      let j = i + 2;
      while (j < sql.length && sql[j] !== "\n") j++;
      tokens.push({ kind: "comment", text: sql.slice(i, j) });
      i = j;
      continue;
    }
    if (ch === "/" && sql[i + 1] === "*") {
      let j = i + 2;
      while (j + 1 < sql.length && !(sql[j] === "*" && sql[j + 1] === "/")) j++;
      j = Math.min(j + 2, sql.length);
      tokens.push({ kind: "comment", text: sql.slice(i, j) });
      i = j;
      continue;
    }
    if (ch === "'") {
      let j = i + 1;
      while (j < sql.length) {
        if (sql[j] === "\\" && j + 1 < sql.length) {
          j += 2;
          continue;
        }
        if (sql[j] === "'") {
          if (sql[j + 1] === "'") {
            j += 2;
            continue;
          }
          j++;
          break;
        }
        j++;
      }
      tokens.push({ kind: "string", text: sql.slice(i, j) });
      i = j;
      continue;
    }
    if (ch === "`" || ch === '"') {
      const q = ch;
      let j = i + 1;
      while (j < sql.length) {
        if (sql[j] === "\\" && j + 1 < sql.length) {
          j += 2;
          continue;
        }
        if (sql[j] === q) {
          j++;
          break;
        }
        j++;
      }
      tokens.push({ kind: "quotedIdent", text: sql.slice(i, j) });
      i = j;
      continue;
    }
    if (ch === "?") {
      tokens.push({ kind: "param", text: "?" });
      i++;
      continue;
    }
    if (/[A-Za-z_][A-Za-z0-9_$]*/.test(ch)) {
      let j = i + 1;
      while (j < sql.length && /[A-Za-z0-9_$]/.test(sql[j])) j++;
      tokens.push({ kind: "word", text: sql.slice(i, j) });
      i = j;
      continue;
    }
    if (/[0-9]/.test(ch)) {
      let j = i + 1;
      while (j < sql.length && /[0-9.]/.test(sql[j])) j++;
      tokens.push({ kind: "word", text: sql.slice(i, j) });
      i = j;
      continue;
    }
    tokens.push({ kind: "punct", text: ch });
    i++;
  }
  return tokens;
}

function toCamel(col: string): string {
  const clean = col.replace(/^[`"\[]|[`"\]]$/g, "").trim();
  const seg = clean.includes(".") ? clean.slice(clean.lastIndexOf(".") + 1) : clean;
  const parts = seg.split(/[^A-Za-z0-9]+/).filter(Boolean);
  if (parts.length === 0) return "";
  return parts
    .map((p, idx) =>
      idx === 0 ? p.toLowerCase() : p[0].toUpperCase() + p.slice(1).toLowerCase(),
    )
    .join("");
}

function extractInsertColumnNames(tokens: SqlToken[]): string[] {
  // Look for `INSERT INTO tbl (col1, col2, ...) VALUES (...)`
  const sig = tokens
    .map((t, idx) => ({ t, idx }))
    .filter((x) => x.t.kind !== "ws" && x.t.kind !== "comment");
  for (let i = 0; i < sig.length - 3; i++) {
    if (sig[i].t.kind === "word" && sig[i].t.text.toUpperCase() === "INSERT") {
      // Find first `(` before `VALUES`
      let j = i + 1;
      while (j < sig.length && sig[j].t.text !== "(" && sig[j].t.text.toUpperCase() !== "VALUES") {
        j++;
      }
      if (j < sig.length && sig[j].t.text === "(") {
        const cols: string[] = [];
        let k = j + 1;
        while (k < sig.length && sig[k].t.text !== ")") {
          const tok = sig[k].t;
          if (tok.kind === "word" || tok.kind === "quotedIdent") {
            cols.push(toCamel(tok.text));
          }
          k++;
        }
        return cols;
      }
    }
  }
  return [];
}

function inferParamBaseName(
  tokens: SqlToken[],
  paramIdx: number,
  insertCols: string[],
  valuesParamIndex: number,
): string {
  // If inside INSERT ... VALUES (...), map by column position
  if (valuesParamIndex >= 0 && valuesParamIndex < insertCols.length && insertCols[valuesParamIndex]) {
    return insertCols[valuesParamIndex];
  }

  // Scan backwards among significant tokens for column reference
  const prevSig: SqlToken[] = [];
  for (let i = paramIdx - 1; i >= 0 && prevSig.length < 10; i--) {
    const t = tokens[i];
    if (t.kind !== "ws" && t.kind !== "comment") {
      prevSig.push(t);
    }
  }

  // Handle `col = ?`, `col != ?`, `col <> ?`, `col >= ?`, `col LIKE ?`, `col IN (?, ?)`
  for (let i = 0; i < prevSig.length; i++) {
    const tok = prevSig[i];
    const upper = tok.kind === "word" ? tok.text.toUpperCase() : "";
    if (
      tok.kind === "word" &&
      !["AND", "OR", "NOT", "IN", "LIKE", "ILIKE", "IS", "BETWEEN", "SET", "WHERE", "VALUES", "HAVING", "ON"].includes(upper)
    ) {
      // Skip function names right before `(`
      if (i > 0 && prevSig[i - 1].text === "(" && !["IN", "VALUES"].includes(prevSig[i].text.toUpperCase())) {
        continue;
      }
      const camel = toCamel(tok.text);
      if (camel) return camel;
    }
    if (tok.kind === "quotedIdent") {
      const camel = toCamel(tok.text);
      if (camel) return camel;
    }
    if (upper === "WHERE" || upper === "SET" || tok.text === ",") {
      if (tok.text === ",") {
        // Might be `IN (?, ?)` — keep scanning back to the column name before `IN`
        continue;
      }
      break;
    }
  }
  return "";
}

function detectStatementType(tokens: SqlToken[]): SqlMapperResult["statementType"] {
  for (const t of tokens) {
    if (t.kind === "ws" || t.kind === "comment") continue;
    if (t.kind === "word") {
      const u = t.text.toUpperCase();
      if (u === "SELECT" || u === "WITH") return "select";
      if (u === "INSERT") return "insert";
      if (u === "UPDATE") return "update";
      if (u === "DELETE") return "delete";
    }
    break;
  }
  return "sql";
}

interface TopRange {
  keywordIdx: number;
  bodyStartIdx: number;
  bodyEndIdx: number;
}

function findTopLevelClause(
  tokens: SqlToken[],
  startKeyword: string,
  stopKeywords: Set<string>,
  fromIdx = 0,
): TopRange | null {
  let depth = 0;
  let kwIdx = -1;
  for (let i = fromIdx; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.kind === "punct") {
      if (t.text === "(") depth++;
      else if (t.text === ")") depth = Math.max(0, depth - 1);
      else if (t.text === ";" && depth === 0 && kwIdx >= 0) {
        return { keywordIdx: kwIdx, bodyStartIdx: kwIdx + 1, bodyEndIdx: i };
      }
      continue;
    }
    if (t.kind !== "word" || depth !== 0) continue;
    const u = t.text.toUpperCase();
    if (kwIdx < 0) {
      if (u === startKeyword) {
        kwIdx = i;
      }
    } else if (stopKeywords.has(u)) {
      return { keywordIdx: kwIdx, bodyStartIdx: kwIdx + 1, bodyEndIdx: i };
    }
  }
  if (kwIdx >= 0) {
    return { keywordIdx: kwIdx, bodyStartIdx: kwIdx + 1, bodyEndIdx: tokens.length };
  }
  return null;
}

function splitTopLevelBy(
  tokens: SqlToken[],
  startIdx: number,
  endIdx: number,
  mode: "comma" | "logic",
): Array<{ connector: string; text: string }> {
  const segments: Array<{ connector: string; text: string }> = [];
  let curConnector = "";
  let buf = "";
  let depth = 0;

  for (let i = startIdx; i < endIdx; i++) {
    const t = tokens[i];
    if (t.kind === "punct") {
      if (t.text === "(") depth++;
      else if (t.text === ")") depth = Math.max(0, depth - 1);
      if (mode === "comma" && t.text === "," && depth === 0) {
        if (buf.trim()) segments.push({ connector: "", text: buf.trim() });
        buf = "";
        continue;
      }
      buf += t.text;
      continue;
    }
    if (mode === "logic" && t.kind === "word" && depth === 0) {
      const u = t.text.toUpperCase();
      if (u === "AND" || u === "OR") {
        // Check we are not inside `BETWEEN ... AND ...`
        const upBuf = buf.toUpperCase();
        const betweenMatch = /\bBETWEEN\b[^;]*$/i.test(upBuf) && !/\bAND\b/i.test(upBuf.slice(upBuf.lastIndexOf("BETWEEN")));
        if (!betweenMatch) {
          if (buf.trim()) segments.push({ connector: curConnector, text: buf.trim() });
          curConnector = u;
          buf = "";
          continue;
        }
      }
    }
    buf += t.text;
  }
  if (buf.trim()) segments.push({ connector: curConnector, text: buf.trim() });
  return segments;
}

function buildIfTestExpr(paramName: string, checkEmptyString: boolean): string {
  if (!checkEmptyString) return `${paramName} != null`;
  return `${paramName} != null and ${paramName} != ''`;
}

function escapeXmlAttr(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeSqlForXml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function collectParamNames(segText: string): string[] {
  return Array.from(
    new Set(Array.from(segText.matchAll(/#\{([A-Za-z0-9_]+)\}/g), (m) => m[1])),
  );
}

export function sqlToMybatisMapper(
  sql: string,
  options: SqlMapperOptions = {},
): SqlMapperResult {
  const raw = sql.trim().replace(/;+\s*$/, "").trim();
  if (!raw) {
    throw new Error("Enter a SQL statement");
  }
  const tokens = tokenizeSql(raw);
  const stmtType = detectStatementType(tokens);
  const insertCols = stmtType === "insert" ? extractInsertColumnNames(tokens) : [];

  const params: string[] = [];
  const usedCounts = new Map<string, number>();
  let inValues = false;
  let valuesDepth = 0;
  let valuesParamCursor = 0;
  let fallbackCounter = 0;

  // Replace `?` tokens outside strings/comments with `#{param}`
  const mappedTokens: SqlToken[] = tokens.map((tok, idx) => {
    if (tok.kind === "word" && tok.text.toUpperCase() === "VALUES") {
      inValues = true;
      valuesDepth = 0;
    } else if (inValues && tok.kind === "punct") {
      if (tok.text === "(") valuesDepth++;
      else if (tok.text === ")") {
        valuesDepth--;
        if (valuesDepth <= 0) inValues = false;
      }
    }

    if (tok.kind !== "param") return tok;

    const base = inferParamBaseName(
      tokens,
      idx,
      insertCols,
      inValues && valuesDepth > 0 ? valuesParamCursor++ : -1,
    );
    let finalName: string;
    if (base) {
      const seen = usedCounts.get(base) ?? 0;
      usedCounts.set(base, seen + 1);
      finalName = seen === 0 ? base : `${base}${seen + 1}`;
    } else {
      fallbackCounter++;
      finalName = `param${fallbackCounter}`;
    }
    params.push(finalName);
    return { kind: "word", text: `#{${finalName}}` };
  });

  const dynamicTags = options.dynamicTags ?? true;
  const checkEmptyString = options.checkEmptyString ?? false;

  let bodySql = "";
  if (dynamicTags && (stmtType === "select" || stmtType === "update" || stmtType === "delete")) {
    const setRange =
      stmtType === "update"
        ? findTopLevelClause(mappedTokens, "SET", new Set(["WHERE", "ORDER", "LIMIT"]))
        : null;
    const whereRange = findTopLevelClause(
      mappedTokens,
      "WHERE",
      new Set(["GROUP", "HAVING", "ORDER", "LIMIT", "OFFSET", "FOR", "UNION"]),
      setRange ? setRange.bodyEndIdx : 0,
    );

    const replacements: Array<{ start: number; end: number; text: string }> = [];
    if (setRange) {
      const segs = splitTopLevelBy(mappedTokens, setRange.bodyStartIdx, setRange.bodyEndIdx, "comma");
      const lines = ["\n    <set>"];
      for (const seg of segs) {
        const paramNames = collectParamNames(seg.text);
        if (paramNames.length > 0) {
          const testExpr = paramNames.map((p) => buildIfTestExpr(p, checkEmptyString)).join(" and ");
          lines.push(`        <if test="${testExpr}">`);
          lines.push(`            ${escapeSqlForXml(seg.text)},`);
          lines.push(`        </if>`);
        } else {
          lines.push(`        ${escapeSqlForXml(seg.text)},`);
        }
      }
      lines.push("    </set>");
      replacements.push({ start: setRange.keywordIdx, end: setRange.bodyEndIdx, text: lines.join("\n") });
    }

    if (whereRange) {
      const segs = splitTopLevelBy(mappedTokens, whereRange.bodyStartIdx, whereRange.bodyEndIdx, "logic");
      const lines = ["\n    <where>"];
      for (const seg of segs) {
        const prefix = seg.connector ? `${seg.connector} ` : "AND ";
        const paramNames = collectParamNames(seg.text);
        if (paramNames.length > 0) {
          const testExpr = paramNames.map((p) => buildIfTestExpr(p, checkEmptyString)).join(" and ");
          lines.push(`        <if test="${testExpr}">`);
          lines.push(`            ${prefix}${escapeSqlForXml(seg.text)}`);
          lines.push(`        </if>`);
        } else {
          lines.push(`        ${seg.connector ? `${seg.connector} ` : ""}${escapeSqlForXml(seg.text)}`);
        }
      }
      lines.push("    </where>");
      replacements.push({ start: whereRange.keywordIdx, end: whereRange.bodyEndIdx, text: lines.join("\n") });
    }

    if (replacements.length > 0) {
      replacements.sort((a, b) => a.start - b.start);
      let cursor = 0;
      const chunks: string[] = [];
      for (const rep of replacements) {
        chunks.push(
          escapeSqlForXml(
            mappedTokens
              .slice(cursor, rep.start)
              .map((t) => t.text)
              .join("")
              .replace(/[ \t]+$/, ""),
          ),
        );
        chunks.push(rep.text);
        cursor = rep.end;
      }
      const tail = escapeSqlForXml(
        mappedTokens
          .slice(cursor)
          .map((t) => t.text)
          .join(""),
      );
      if (tail.trim()) chunks.push("\n    " + tail.trimStart());
      bodySql = chunks.join("").trim();
    }
  }

  if (!bodySql) {
    bodySql = escapeSqlForXml(mappedTokens.map((t) => t.text).join("").trim());
  }

  const tag = stmtType === "sql" ? "select" : stmtType;
  const id =
    options.statementId?.trim() ||
    (tag === "select"
      ? "selectList"
      : tag === "insert"
        ? "insertRecord"
        : tag === "update"
          ? "updateRecord"
          : "deleteRecord");

  const attrs = [`id="${escapeXmlAttr(id)}"`];
  if (options.parameterType?.trim()) attrs.push(`parameterType="${escapeXmlAttr(options.parameterType.trim())}"`);
  if (tag === "select" && options.resultType?.trim()) {
    attrs.push(`resultType="${escapeXmlAttr(options.resultType.trim())}"`);
  }

  const indentedBody = bodySql
    .split("\n")
    .map((l) => (l.trim() ? `    ${l.replace(/^\s{4}/, "")}` : ""))
    .join("\n");

  const xml = `<${tag} ${attrs.join(" ")}>\n${indentedBody}\n</${tag}>`;
  return { xml, statementType: stmtType, params };
}
