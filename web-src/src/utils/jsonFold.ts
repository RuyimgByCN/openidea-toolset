export type JsonSpanKind =
  | "ws"
  | "key"
  | "string"
  | "number"
  | "boolean"
  | "null"
  | "punct";

export interface JsonSpan {
  kind: JsonSpanKind;
  text: string;
}

export interface JsonFoldBlock {
  startLine: number;
  endLine: number;
  openChar: "{" | "[";
  closeChar: "}" | "]";
  depth: number;
  childCount: number;
}

export interface JsonFoldDocument {
  lines: string[];
  spansByLine: JsonSpan[][];
  blocksByStart: Map<number, JsonFoldBlock>;
  foldableCount: number;
}

export type VisibleJsonRow =
  | {
      lineIndex: number;
      lineNumber: number;
      collapsed: false;
      block?: JsonFoldBlock;
      spans: JsonSpan[];
    }
  | {
      lineIndex: number;
      lineNumber: number;
      endLineNumber: number;
      collapsed: true;
      block: JsonFoldBlock;
      prefixSpans: JsonSpan[];
      suffixText: string;
    };

function tokenizeJsonLine(line: string): JsonSpan[] {
  const raw: JsonSpan[] = [];
  let i = 0;
  while (i < line.length) {
    const ch = line[i];
    if (ch === " " || ch === "\t") {
      let j = i + 1;
      while (j < line.length && (line[j] === " " || line[j] === "\t")) j++;
      raw.push({ kind: "ws", text: line.slice(i, j) });
      i = j;
      continue;
    }
    if (ch === '"') {
      let j = i + 1;
      while (j < line.length) {
        if (line[j] === "\\" && j + 1 < line.length) {
          j += 2;
          continue;
        }
        if (line[j] === '"') {
          j++;
          break;
        }
        j++;
      }
      raw.push({ kind: "string", text: line.slice(i, j) });
      i = j;
      continue;
    }
    if (ch === "{" || ch === "}" || ch === "[" || ch === "]" || ch === ":" || ch === ",") {
      raw.push({ kind: "punct", text: ch });
      i++;
      continue;
    }
    if (ch === "-" || (ch >= "0" && ch <= "9")) {
      let j = i + 1;
      while (j < line.length && /[0-9eE.+\-]/.test(line[j])) j++;
      raw.push({ kind: "number", text: line.slice(i, j) });
      i = j;
      continue;
    }
    if (line.startsWith("true", i) && !/[A-Za-z0-9_$]/.test(line[i + 4] ?? "")) {
      raw.push({ kind: "boolean", text: "true" });
      i += 4;
      continue;
    }
    if (line.startsWith("false", i) && !/[A-Za-z0-9_$]/.test(line[i + 5] ?? "")) {
      raw.push({ kind: "boolean", text: "false" });
      i += 5;
      continue;
    }
    if (line.startsWith("null", i) && !/[A-Za-z0-9_$]/.test(line[i + 4] ?? "")) {
      raw.push({ kind: "null", text: "null" });
      i += 4;
      continue;
    }
    // Fallback character for non-JSON text
    let j = i + 1;
    while (
      j < line.length &&
      !/[\s"{}\[\]:,0-9\-]/.test(line[j]) &&
      !line.startsWith("true", j) &&
      !line.startsWith("false", j) &&
      !line.startsWith("null", j)
    ) {
      j++;
    }
    raw.push({ kind: "punct", text: line.slice(i, j) });
    i = j;
  }

  // Reclassify `"key"` strings followed by `:`
  for (let k = 0; k < raw.length; k++) {
    if (raw[k].kind !== "string") continue;
    let next = k + 1;
    while (next < raw.length && raw[next].kind === "ws") next++;
    if (next < raw.length && raw[next].kind === "punct" && raw[next].text === ":") {
      raw[k].kind = "key";
    }
  }
  return raw;
}

interface StackFrame {
  startLine: number;
  openChar: "{" | "[";
  closeChar: "}" | "]";
  depth: number;
  childCount: number;
  hasValueAtLevel: boolean;
}

export function analyzeJsonFoldLines(text: string): JsonFoldDocument {
  if (!text.trim()) {
    return { lines: [], spansByLine: [], blocksByStart: new Map(), foldableCount: 0 };
  }
  const lines = text.split(/\r?\n/);
  const spansByLine = lines.map(tokenizeJsonLine);
  const blocksByStart = new Map<number, JsonFoldBlock>();
  const stack: StackFrame[] = [];
  let balanced = true;

  for (let lineIdx = 0; lineIdx < spansByLine.length && balanced; lineIdx++) {
    const spans = spansByLine[lineIdx];
    for (const span of spans) {
      if (span.kind === "ws") continue;

      if (span.kind === "punct" && (span.text === "{" || span.text === "[")) {
        const top = stack[stack.length - 1];
        if (top && !top.hasValueAtLevel) {
          top.hasValueAtLevel = true;
          top.childCount++;
        }
        const openChar = span.text as "{" | "[";
        stack.push({
          startLine: lineIdx,
          openChar,
          closeChar: openChar === "{" ? "}" : "]",
          depth: stack.length,
          childCount: 0,
          hasValueAtLevel: false,
        });
        continue;
      }

      if (span.kind === "punct" && (span.text === "}" || span.text === "]")) {
        const frame = stack.pop();
        if (!frame || frame.closeChar !== span.text) {
          balanced = false;
          break;
        }
        if (lineIdx > frame.startLine) {
          const existing = blocksByStart.get(frame.startLine);
          if (!existing || frame.depth < existing.depth) {
            blocksByStart.set(frame.startLine, {
              startLine: frame.startLine,
              endLine: lineIdx,
              openChar: frame.openChar,
              closeChar: frame.closeChar,
              depth: frame.depth,
              childCount: frame.childCount,
            });
          }
        }
        continue;
      }

      if (span.kind === "punct" && span.text === ",") {
        const top = stack[stack.length - 1];
        if (top) {
          top.hasValueAtLevel = false;
        }
        continue;
      }

      // Any value/key token inside an open container marks a child entry
      const top = stack[stack.length - 1];
      if (top && !top.hasValueAtLevel) {
        top.hasValueAtLevel = true;
        top.childCount++;
      }
    }
  }

  if (!balanced || stack.length > 0) {
    blocksByStart.clear();
  }

  return {
    lines,
    spansByLine,
    blocksByStart,
    foldableCount: blocksByStart.size,
  };
}

export function computeVisibleJsonRows(
  doc: JsonFoldDocument,
  collapsedStarts: ReadonlySet<number>,
): VisibleJsonRow[] {
  const rows: VisibleJsonRow[] = [];
  let i = 0;
  while (i < doc.lines.length) {
    const block = doc.blocksByStart.get(i);
    if (block && collapsedStarts.has(i)) {
      const lineSpans = doc.spansByLine[i];
      const openIdx = lineSpans.findIndex(
        (s) => s.kind === "punct" && s.text === block.openChar,
      );
      const prefixSpans = openIdx >= 0 ? lineSpans.slice(0, openIdx + 1) : lineSpans;
      const suffixText = doc.lines[block.endLine].trim();
      rows.push({
        lineIndex: i,
        lineNumber: i + 1,
        endLineNumber: block.endLine + 1,
        collapsed: true,
        block,
        prefixSpans,
        suffixText,
      });
      i = block.endLine + 1;
      continue;
    }

    rows.push({
      lineIndex: i,
      lineNumber: i + 1,
      collapsed: false,
      block,
      spans: doc.spansByLine[i],
    });
    i++;
  }
  return rows;
}

export function collapseBlocksFromDepth(
  doc: JsonFoldDocument,
  minDepth: number,
): Set<number> {
  const next = new Set<number>();
  for (const [startLine, block] of doc.blocksByStart.entries()) {
    if (block.depth >= minDepth) {
      next.add(startLine);
    }
  }
  return next;
}

function findPunctOffset(spans: JsonSpan[], ch: string, fromEnd: boolean): number {
  let offset = 0;
  let found = -1;
  for (const s of spans) {
    if (s.kind === "punct" && s.text === ch) {
      if (!fromEnd) return offset;
      found = offset;
    }
    offset += s.text.length;
  }
  return found;
}

export function extractBlockText(
  doc: JsonFoldDocument,
  block: JsonFoldBlock,
): string {
  const startRaw = doc.lines[block.startLine] ?? "";
  const endRaw = doc.lines[block.endLine] ?? "";
  const openPos = findPunctOffset(doc.spansByLine[block.startLine] ?? [], block.openChar, false);
  const closePos = findPunctOffset(doc.spansByLine[block.endLine] ?? [], block.closeChar, true);
  const firstLine = openPos >= 0 ? startRaw.slice(openPos) : startRaw;
  const lastLineRaw = closePos >= 0 ? endRaw.slice(0, closePos + 1) : endRaw;
  const baseIndent = endRaw.match(/^\s*/)?.[0] ?? "";

  const stripBaseIndent = (line: string): string =>
    baseIndent && line.startsWith(baseIndent) ? line.slice(baseIndent.length) : line;

  if (block.startLine === block.endLine) {
    return firstLine;
  }

  const out = [firstLine];
  for (let idx = block.startLine + 1; idx < block.endLine; idx++) {
    out.push(stripBaseIndent(doc.lines[idx] ?? ""));
  }
  out.push(stripBaseIndent(lastLineRaw));
  return out.join("\n");
}
