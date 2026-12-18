export type MojibakeMode =
  | "auto"
  | "utf8-as-gbk"
  | "utf8-as-latin1"
  | "utf8-as-cp1252"
  | "gbk-as-latin1"
  | "gbk-as-utf8";

export interface MojibakeLineResult {
  lineNumber: number;
  original: string;
  result: string;
  detected: string;
  status: "repaired" | "unchanged" | "damaged";
  note?: string;
}

export interface MojibakeReport {
  output: string;
  lines: MojibakeLineResult[];
  repairedCount: number;
  damagedCount: number;
}

let cachedGbkMap: Map<string, number> | null = null;
let cachedGbkDecoder: TextDecoder | null = null;
let cachedUtf8Decoder: TextDecoder | null = null;

function getGbkMap(): Map<string, number> {
  if (cachedGbkMap) return cachedGbkMap;
  const decoder = new TextDecoder("gbk");
  const codes: number[] = [];
  const buf = new Uint8Array(126 * 190 * 3);
  let pos = 0;
  for (let lead = 0x81; lead <= 0xfe; lead++) {
    for (let trail = 0x40; trail <= 0xfe; trail++) {
      if (trail === 0x7f) continue;
      codes.push((lead << 8) | trail);
      buf[pos++] = lead;
      buf[pos++] = trail;
      buf[pos++] = 0x0a;
    }
  }
  const decoded = decoder.decode(buf.subarray(0, pos)).split("\n");
  const map = new Map<string, number>();
  for (let i = 0; i < codes.length && i < decoded.length; i++) {
    const ch = decoded[i];
    if (ch && ch !== "\uFFFD" && !map.has(ch)) {
      map.set(ch, codes[i]);
    }
  }
  cachedGbkMap = map;
  return map;
}

function getGbkDecoder(): TextDecoder {
  if (!cachedGbkDecoder) cachedGbkDecoder = new TextDecoder("gbk", { fatal: true });
  return cachedGbkDecoder;
}

function getUtf8Decoder(): TextDecoder {
  if (!cachedUtf8Decoder) cachedUtf8Decoder = new TextDecoder("utf-8", { fatal: true });
  return cachedUtf8Decoder;
}

function encodeGbk(str: string): Uint8Array | null {
  const map = getGbkMap();
  const out: number[] = [];
  for (const ch of str) {
    const cp = ch.codePointAt(0)!;
    if (cp < 0x80) {
      out.push(cp);
    } else {
      const code = map.get(ch);
      if (code === undefined) return null;
      out.push((code >> 8) & 0xff, code & 0xff);
    }
  }
  return new Uint8Array(out);
}

const CP1252_REVERSE = new Map<number, number>([
  [0x20ac, 0x80],
  [0x201a, 0x82],
  [0x0192, 0x83],
  [0x201e, 0x84],
  [0x2026, 0x85],
  [0x2020, 0x86],
  [0x2021, 0x87],
  [0x02c6, 0x88],
  [0x2030, 0x89],
  [0x0160, 0x8a],
  [0x2039, 0x8b],
  [0x0152, 0x8c],
  [0x017d, 0x8e],
  [0x2018, 0x91],
  [0x2019, 0x92],
  [0x201c, 0x93],
  [0x201d, 0x94],
  [0x2022, 0x95],
  [0x2013, 0x96],
  [0x2014, 0x97],
  [0x02dc, 0x98],
  [0x2122, 0x99],
  [0x0161, 0x9a],
  [0x203a, 0x9b],
  [0x0153, 0x9c],
  [0x017e, 0x9e],
  [0x0178, 0x9f],
]);

function encodeLatin1OrCp1252(str: string, allowCp1252: boolean): Uint8Array | null {
  const out: number[] = [];
  for (const ch of str) {
    const cp = ch.codePointAt(0)!;
    if (cp <= 0xff) {
      out.push(cp);
    } else if (allowCp1252 && CP1252_REVERSE.has(cp)) {
      out.push(CP1252_REVERSE.get(cp)!);
    } else {
      return null;
    }
  }
  return new Uint8Array(out);
}

function tryConvertLine(
  line: string,
  mode: Exclude<MojibakeMode, "auto">,
): { text: string; bytes: Uint8Array } | null {
  try {
    if (mode === "utf8-as-gbk") {
      const bytes = encodeGbk(line);
      return bytes ? { text: getUtf8Decoder().decode(bytes), bytes } : null;
    }
    if (mode === "utf8-as-latin1") {
      const bytes = encodeLatin1OrCp1252(line, false);
      return bytes ? { text: getUtf8Decoder().decode(bytes), bytes } : null;
    }
    if (mode === "utf8-as-cp1252") {
      const bytes = encodeLatin1OrCp1252(line, true);
      return bytes ? { text: getUtf8Decoder().decode(bytes), bytes } : null;
    }
    if (mode === "gbk-as-latin1") {
      const bytes = encodeLatin1OrCp1252(line, false);
      return bytes ? { text: getGbkDecoder().decode(bytes), bytes } : null;
    }
    if (mode === "gbk-as-utf8") {
      const bytes = new TextEncoder().encode(line);
      return { text: getGbkDecoder().decode(bytes), bytes };
    }
  } catch {
    return null;
  }
  return null;
}

function countUtf8MultibyteSeqs(bytes: Uint8Array): number {
  let count = 0;
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b >= 0xc2 && b <= 0xdf && i + 1 < bytes.length) {
      count++;
      i += 1;
    } else if (b >= 0xe0 && b <= 0xef && i + 2 < bytes.length) {
      count++;
      i += 2;
    } else if (b >= 0xf0 && b <= 0xf4 && i + 3 < bytes.length) {
      count++;
      i += 3;
    }
  }
  return count;
}

// Common high-frequency Chinese characters + Latin-1 mojibake detector
const MOJIBAKE_LATIN_MARKERS = /[À-ÿÃÂÐÞþæçåäöüïð]/;
// Common chars that appear frequently in UTF-8-as-GBK mojibake ("锟斤拷", "娴犮", "鐎", "鍙", "璇", "鎵", "鏄", "涓", "浜", "鍒", etc.)
const UTF8_AS_GBK_COMMON_ARTIFACTS = new Set([
  "锟", "斤", "拷", "娴", "犮", "鐎", "鍙", "璇", "鎵", "鏄", "鍒", "涳", "缂", "闇", "夐", "湴",
  "袘", "閸", "閻", "缁", "鎼", "閰", "鐠", "閺", "閿", "鐟", "鐣", "濞", "婵", "濡", "傦",
]);

function readabilityScore(s: string): number {
  let sum = 0;
  let count = 0;
  let nonAscii = 0;
  let hasLatinMojibake = false;
  let artifactCount = 0;

  for (const ch of s) {
    count++;
    const cp = ch.codePointAt(0)!;
    if (cp < 0x80) {
      if (cp < 0x20 && cp !== 0x09 && cp !== 0x0a && cp !== 0x0d) {
        sum -= 20;
      } else {
        sum += 2;
      }
      continue;
    }
    nonAscii++;
    if (cp === 0xfffd) {
      sum -= 40;
      continue;
    }
    if (UTF8_AS_GBK_COMMON_ARTIFACTS.has(ch)) {
      artifactCount++;
      sum -= 4;
    }
    if (cp >= 0x4e00 && cp <= 0x9fff) {
      // GB2312 Level-1 Hanzi range gets higher confidence than rare CJK extensions
      const code = getGbkMap().get(ch);
      if (code !== undefined && code >= 0xb0a1 && code <= 0xd7f9) {
        sum += 8;
      } else {
        sum += 2;
      }
    } else if (
      (cp >= 0x3000 && cp <= 0x303f) ||
      (cp >= 0xff01 && cp <= 0xff5e)
    ) {
      sum += 6;
    } else if (MOJIBAKE_LATIN_MARKERS.test(ch)) {
      hasLatinMojibake = true;
      sum -= 8;
    } else {
      sum -= 2;
    }
  }
  if (count === 0) return 0;
  let mean = (sum * 10) / count;
  if (hasLatinMojibake && nonAscii > 0) mean -= 25;
  if (artifactCount >= 2) mean -= Math.min(40, artifactCount * 8);
  return mean;
}

function hasIrrecoverableDamage(line: string): string | null {
  if (line.includes("\uFFFD")) {
    return "Contains replacement char U+FFFD (bytes already lost)";
  }
  if (line.includes("锟斤拷")) {
    return "Contains 锟斤拷 (double-corrupted U+FFFD UTF-8 bytes)";
  }
  return null;
}

export function repairMojibake(text: string, mode: MojibakeMode = "auto"): MojibakeReport {
  const rawLines = text.split(/\r?\n/);
  const lines: MojibakeLineResult[] = [];
  let repairedCount = 0;
  let damagedCount = 0;

  const modes: Array<{ id: Exclude<MojibakeMode, "auto">; label: string }> = [
    { id: "utf8-as-gbk", label: "UTF-8 → GBK" },
    { id: "utf8-as-latin1", label: "UTF-8 → Latin-1" },
    { id: "utf8-as-cp1252", label: "UTF-8 → Windows-1252" },
    { id: "gbk-as-latin1", label: "GBK → Latin-1" },
    { id: "gbk-as-utf8", label: "GBK → UTF-8" },
  ];

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i];
    if (!line.trim() || /^[\x00-\x7f]*$/.test(line)) {
      lines.push({
        lineNumber: i + 1,
        original: line,
        result: line,
        detected: "ASCII / Empty",
        status: "unchanged",
      });
      continue;
    }

    const damageNote = hasIrrecoverableDamage(line);
    if (damageNote) {
      damagedCount++;
      lines.push({
        lineNumber: i + 1,
        original: line,
        result: line,
        detected: "Damaged",
        status: "damaged",
        note: damageNote,
      });
      continue;
    }

    if (mode !== "auto") {
      const converted = tryConvertLine(line, mode);
      if (converted && converted.text !== line) {
        repairedCount++;
        lines.push({
          lineNumber: i + 1,
          original: line,
          result: converted.text,
          detected: mode,
          status: "repaired",
        });
      } else {
        const failed = converted === null;
        if (failed) damagedCount++;
        lines.push({
          lineNumber: i + 1,
          original: line,
          result: line,
          detected: failed ? "Incompatible bytes" : "Unchanged",
          status: failed ? "damaged" : "unchanged",
          note: failed ? `Cannot decode cleanly as ${mode} (bytes may be damaged)` : undefined,
        });
      }
      continue;
    }

    // Auto mode: compare original vs candidate repairs
    const hasAboveLatin1 = Array.from(line).some((ch) => ch.codePointAt(0)! > 0xff);
    const candidateModes = hasAboveLatin1
      ? modes.filter((m) => m.id === "utf8-as-gbk" || m.id === "utf8-as-cp1252" || m.id === "gbk-as-utf8")
      : modes.filter((m) => m.id === "utf8-as-latin1" || m.id === "utf8-as-cp1252" || m.id === "gbk-as-latin1");

    const origScore = readabilityScore(line);
    let bestText = line;
    let bestLabel = "Clean";
    let bestScore = origScore;

    for (const m of candidateModes) {
      const cand = tryConvertLine(line, m.id);
      if (!cand || cand.text === line) continue;
      // Strict multi-byte UTF-8 sequences are structurally rare by chance, so reward them
      // over raw GBK 2-byte density when UTF-8 decoding succeeds cleanly.
      const utf8Seqs = m.id.startsWith("utf8-") ? countUtf8MultibyteSeqs(cand.bytes) : 0;
      const utf8Bonus = utf8Seqs > 0 ? 45 : 0;
      const candScore = readabilityScore(cand.text) + utf8Bonus;
      if (candScore > bestScore + 5) {
        bestScore = candScore;
        bestText = cand.text;
        bestLabel = m.label;
      }
    }

    if (bestText !== line) {
      repairedCount++;
      lines.push({
        lineNumber: i + 1,
        original: line,
        result: bestText,
        detected: bestLabel,
        status: "repaired",
      });
    } else {
      lines.push({
        lineNumber: i + 1,
        original: line,
        result: line,
        detected: "Clean",
        status: "unchanged",
      });
    }
  }

  return {
    output: lines.map((l) => l.result).join("\n"),
    lines,
    repairedCount,
    damagedCount,
  };
}

// GB2312 Level-1 Hanzi boundary codes (inclusive lower bound of each initial letter)
const GB2312_BOUNDARIES: Array<[number, string]> = [
  [0xb0a1, "A"], // 啊
  [0xb0c5, "B"], // 芭
  [0xb2c1, "C"], // 擦
  [0xb4ee, "D"], // 搭
  [0xb6ea, "E"], // 蛾
  [0xb7a2, "F"], // 发
  [0xb8c1, "G"], // 噶
  [0xb9fe, "H"], // 哈
  [0xbbf7, "J"], // 击
  [0xbfa6, "K"], // 喀
  [0xc0ac, "L"], // 垃
  [0xc2e8, "M"], // 妈
  [0xc4c3, "N"], // 拿
  [0xc5b6, "O"], // 哦
  [0xc5be, "P"], // 啪
  [0xc6da, "Q"], // 期
  [0xc8bb, "R"], // 然
  [0xc8f6, "S"], // 撒
  [0xcbfa, "T"], // 塌
  [0xcdda, "W"], // 挖
  [0xcef4, "X"], // 昔
  [0xd1b9, "Y"], // 压
  [0xd4d1, "Z"], // 匝
];

// Supplement for common Level-2 Hanzi / surnames / names not in GB2312 Level-1
const LEVEL2_PINYIN_INITIALS: Record<string, string> = {
  皓: "H", 屿: "Y", 鑫: "X", 淼: "M", 喆: "Z", 睿: "R", 昊: "H", 晟: "S",
  梓: "Z", 轩: "X", 宸: "C", 沐: "M", 熙: "X", 妍: "Y", 婷: "T", 琪: "Q",
  萱: "X", 茗: "M", 岚: "L", 琨: "K", 翊: "Y", 煜: "Y", 炜: "W", 烨: "Y",
  奕: "Y", 丞: "C", 铭: "M", 钰: "Y", 麒: "Q", 麟: "L", 鲲: "K", 嫣: "Y",
  婕: "J", 婧: "J", 娴: "X", 媛: "Y", 姝: "S", 怡: "Y", 恺: "K", 瀚: "H",
  澜: "L", 潇: "X", 澈: "C", 泓: "H", 潼: "T", 澄: "C", 璀: "C", 璨: "C",
  筱: "X", 笙: "S", 筠: "J", 臻: "Z", 芷: "Z", 芸: "Y", 茜: "Q", 菡: "H",
  菁: "J", 蓉: "R", 薇: "W", 蔚: "W", 蕴: "Y", 蕾: "L", 蕊: "R", 裴: "P",
  覃: "Q", 詹: "Z", 闫: "Y", 阙: "Q", 隽: "J", 雯: "W", 霏: "F", 霖: "L",
  霄: "X", 霆: "T", 韬: "T", 飒: "S", 骥: "J", 窦: "D", 褚: "C", 缪: "M",
  滕: "T", 岑: "C", 嵇: "J", 邢: "X", 荀: "X", 甄: "Z", 芮: "R", 羿: "Y",
  靳: "J", 邴: "B", 糜: "M", 隗: "W", 宓: "M", 郗: "X", 栾: "L", 钭: "T",
  郜: "G", 蓟: "J", 邰: "T", 蔺: "L", 胥: "X", 莘: "S", 翟: "Z", 逄: "P",
  郦: "L", 璩: "Q", 濮: "P", 扈: "H", 郏: "J", 瞿: "Q", 庾: "Y", 暨: "J",
  厍: "S", 晁: "C", 訾: "Z", 阚: "K", 乜: "N", 蒯: "K", 竺: "Z", 逯: "L",
  亓: "Q", 仉: "Z", 颛: "Z", 驷: "S", 跋: "B", 鄢: "Y", 缑: "G", 佘: "S",
  佴: "N", 谯: "Q", 笪: "D", 佟: "T", 吒: "Z", 珺: "J", 琦: "Q", 瑾: "J",
};

function charPinyinInitial(ch: string): string | null {
  if (LEVEL2_PINYIN_INITIALS[ch]) {
    return LEVEL2_PINYIN_INITIALS[ch];
  }
  const code = getGbkMap().get(ch);
  if (code === undefined) return null;
  if (code < 0xb0a1 || code > 0xd7f9) return null;
  for (let i = GB2312_BOUNDARIES.length - 1; i >= 0; i--) {
    if (code >= GB2312_BOUNDARIES[i][0]) {
      return GB2312_BOUNDARIES[i][1];
    }
  }
  return null;
}

export function hanziToPinyinInitials(
  text: string,
  options: {
    uppercase?: boolean;
    separator?: string;
    keepNonHanzi?: boolean;
  } = {},
): string {
  const uppercase = options.uppercase ?? true;
  const separator = options.separator ?? "";
  const keepNonHanzi = options.keepNonHanzi ?? true;

  return text
    .split(/\r?\n/)
    .map((line) => {
      const tokens: string[] = [];
      for (const ch of line) {
        const py = charPinyinInitial(ch);
        if (py) {
          tokens.push(uppercase ? py : py.toLowerCase());
        } else if (keepNonHanzi) {
          tokens.push(ch);
        }
      }
      return separator ? tokens.join(separator) : tokens.join("");
    })
    .join("\n");
}
