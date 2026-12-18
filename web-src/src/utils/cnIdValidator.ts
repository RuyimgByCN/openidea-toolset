export type CnIdKind = "auto" | "idcard" | "uscc" | "bankcard" | "phone";

export interface CnIdResult {
  lineNumber: number;
  kind: "idcard18" | "idcard15" | "uscc" | "bankcard" | "phone" | "unknown";
  kindLabelEn: string;
  kindLabelZh: string;
  valid: boolean;
  masked: string;
  detailsEn: string;
  detailsZh: string;
  errorEn?: string;
  errorZh?: string;
}

const PROVINCES: Record<string, string> = {
  "11": "北京", "12": "天津", "13": "河北", "14": "山西", "15": "内蒙古",
  "21": "辽宁", "22": "吉林", "23": "黑龙江",
  "31": "上海", "32": "江苏", "33": "浙江", "34": "安徽", "35": "福建", "36": "江西", "37": "山东",
  "41": "河南", "42": "湖北", "43": "湖南", "44": "广东", "45": "广西", "46": "海南",
  "50": "重庆", "51": "四川", "52": "贵州", "53": "云南", "54": "西藏",
  "61": "陕西", "62": "甘肃", "63": "青海", "64": "宁夏", "65": "新疆",
  "71": "台湾", "81": "香港", "82": "澳门", "91": "境外",
};

const ID18_WEIGHTS = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2];
const ID18_CHECKS = "10X98765432";

function computeId18CheckDigit(body17: string): string {
  let sum = 0;
  for (let i = 0; i < 17; i++) {
    sum += Number(body17[i]) * ID18_WEIGHTS[i];
  }
  return ID18_CHECKS[sum % 11];
}

function isValidYmd(y: number, m: number, d: number): boolean {
  if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function maskId18(id18: string): string {
  return `${id18.slice(0, 6)}********${id18.slice(14)}`;
}

function validateIdCard(raw: string): CnIdResult {
  const s = raw.replace(/\s+/g, "").toUpperCase();
  if (/^\d{15}$/.test(s)) {
    const provCode = s.slice(0, 2);
    const prov = PROVINCES[provCode];
    const yy = Number(s.slice(6, 8));
    const mm = Number(s.slice(8, 10));
    const dd = Number(s.slice(10, 12));
    const yyyy = 1900 + yy;
    const birthOk = isValidYmd(yyyy, mm, dd);
    const body17 = `${s.slice(0, 6)}19${s.slice(6)}`;
    const check = computeId18CheckDigit(body17);
    const upgraded = `${body17}${check}`;
    const genderSeq = Number(s[14]);
    const genderZh = genderSeq % 2 === 1 ? "男" : "女";
    const genderEn = genderSeq % 2 === 1 ? "Male" : "Female";
    const valid = Boolean(prov) && birthOk;
    return {
      lineNumber: 0,
      kind: "idcard15",
      kindLabelEn: "CN ID (15→18)",
      kindLabelZh: "15位身份证 (升18位)",
      valid,
      masked: maskId18(upgraded),
      detailsEn: valid
        ? `Region: ${prov} · Birth: ${yyyy}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")} · ${genderEn} · Check digit: ${check}`
        : "Invalid 15-digit ID",
      detailsZh: valid
        ? `地区: ${prov} · 出生: ${yyyy}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")} · 性别: ${genderZh} · 校验位: ${check}`
        : "15位身份证格式或日期无效",
      errorEn: valid ? undefined : !prov ? `Unknown province code ${provCode}` : "Invalid birth date",
      errorZh: valid ? undefined : !prov ? `未知省份代码 ${provCode}` : "出生日期不合法",
    };
  }

  if (/^\d{17}[\dX]$/.test(s)) {
    const provCode = s.slice(0, 2);
    const prov = PROVINCES[provCode];
    const yyyy = Number(s.slice(6, 10));
    const mm = Number(s.slice(10, 12));
    const dd = Number(s.slice(12, 14));
    const birthOk = isValidYmd(yyyy, mm, dd);
    const expected = computeId18CheckDigit(s.slice(0, 17));
    const checkOk = s[17] === expected;
    const genderSeq = Number(s[16]);
    const genderZh = genderSeq % 2 === 1 ? "男" : "女";
    const genderEn = genderSeq % 2 === 1 ? "Male" : "Female";
    const valid = Boolean(prov) && birthOk && checkOk;
    return {
      lineNumber: 0,
      kind: "idcard18",
      kindLabelEn: "CN ID (18)",
      kindLabelZh: "18位身份证",
      valid,
      masked: maskId18(s),
      detailsEn: valid
        ? `Region: ${prov} · Birth: ${yyyy}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")} · ${genderEn}`
        : "Invalid 18-digit ID",
      detailsZh: valid
        ? `地区: ${prov} · 出生: ${yyyy}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")} · 性别: ${genderZh}`
        : "18位身份证校验失败",
      errorEn: valid
        ? undefined
        : !prov
          ? `Unknown province code ${provCode}`
          : !birthOk
            ? "Invalid birth date"
            : `Check digit mismatch (expected ${expected}, got ${s[17]})`,
      errorZh: valid
        ? undefined
        : !prov
          ? `未知省份代码 ${provCode}`
          : !birthOk
            ? "出生日期不合法"
            : `校验位不匹配（应为 ${expected}，实际 ${s[17]}）`,
    };
  }

  return {
    lineNumber: 0,
    kind: "idcard18",
    kindLabelEn: "CN ID",
    kindLabelZh: "身份证号",
    valid: false,
    masked: maskGeneric(s),
    detailsEn: "Invalid format",
    detailsZh: "格式错误",
    errorEn: "Expected 15 or 18 digit Chinese Resident ID",
    errorZh: "需为 15 位或 18 位中国居民身份证号",
  };
}

const USCC_CHARS = "0123456789ABCDEFGHJKLMNPQRTUWXY";
const USCC_WEIGHTS = [1, 3, 9, 27, 19, 26, 16, 17, 20, 29, 25, 13, 8, 24, 10, 30, 28];
const USCC_REG_DEPTS: Record<string, string> = {
  "1": "机构编制",
  "5": "民政",
  "9": "工商/市场监管",
  Y: "其他",
};

function validateUscc(raw: string): CnIdResult {
  const s = raw.replace(/\s+/g, "").toUpperCase();
  if (!/^[0-9A-HJ-NPQRTUWXY]{18}$/.test(s)) {
    return {
      lineNumber: 0,
      kind: "uscc",
      kindLabelEn: "USCC (18)",
      kindLabelZh: "统一社会信用代码",
      valid: false,
      masked: maskGeneric(s),
      detailsEn: "Invalid USCC format",
      detailsZh: "统一社会信用代码格式错误",
      errorEn: "Must be 18 chars in GB 32100-2015 alphabet",
      errorZh: "须为 18 位有效统一社会信用代码字符",
    };
  }

  let sum = 0;
  for (let i = 0; i < 17; i++) {
    const val = USCC_CHARS.indexOf(s[i]);
    sum += val * USCC_WEIGHTS[i];
  }
  const rem = 31 - (sum % 31);
  const expected = USCC_CHARS[rem === 31 ? 0 : rem];
  const valid = s[17] === expected;
  const dept = USCC_REG_DEPTS[s[0]] ?? `登记部门(${s[0]})`;

  return {
    lineNumber: 0,
    kind: "uscc",
    kindLabelEn: "USCC (18)",
    kindLabelZh: "统一社会信用代码",
    valid,
    masked: `${s.slice(0, 6)}**********${s.slice(16)}`,
    detailsEn: valid ? `Dept: ${dept} · Region: ${s.slice(2, 8)}` : "USCC checksum failed",
    detailsZh: valid ? `登记管理部门: ${dept} · 行政区划: ${s.slice(2, 8)}` : "统一社会信用代码校验失败",
    errorEn: valid ? undefined : `Check char mismatch (expected ${expected}, got ${s[17]})`,
    errorZh: valid ? undefined : `校验码错误（应为 ${expected}，实际 ${s[17]}）`,
  };
}

function luhnCheck(digits: string): boolean {
  let sum = 0;
  let dbl = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = Number(digits[i]);
    if (dbl) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    dbl = !dbl;
  }
  return sum % 10 === 0;
}

function detectCardNetwork(digits: string): string {
  if (digits.startsWith("62")) return "UnionPay (银联)";
  if (digits.startsWith("4")) return "Visa";
  if (/^5[1-5]/.test(digits) || /^2(2[2-9]|[3-6]\d|7[01]|720)/.test(digits)) return "Mastercard";
  if (/^3[47]/.test(digits)) return "American Express";
  if (/^35(2[89]|[3-8]\d)/.test(digits)) return "JCB";
  if (/^6(?:011|5)/.test(digits)) return "Discover";
  return "Bank Card";
}

function maskCard(digits: string): string {
  if (digits.length <= 8) return maskGeneric(digits);
  return `${digits.slice(0, 4)} **** **** ${digits.slice(-4)}`;
}

function validateBankCard(raw: string): CnIdResult {
  const digits = raw.replace(/[\s-]+/g, "");
  if (!/^\d{12,19}$/.test(digits)) {
    return {
      lineNumber: 0,
      kind: "bankcard",
      kindLabelEn: "Bank Card",
      kindLabelZh: "银行卡号",
      valid: false,
      masked: maskGeneric(digits),
      detailsEn: "Invalid bank card length",
      detailsZh: "银行卡号长度错误",
      errorEn: "Bank card must be 12–19 digits",
      errorZh: "银行卡号须为 12–19 位数字",
    };
  }
  const valid = luhnCheck(digits);
  const net = detectCardNetwork(digits);
  return {
    lineNumber: 0,
    kind: "bankcard",
    kindLabelEn: "Bank Card",
    kindLabelZh: "银行卡号",
    valid,
    masked: maskCard(digits),
    detailsEn: valid ? `Network: ${net} · ${digits.length} digits (Luhn OK)` : `Network: ${net} · Luhn failed`,
    detailsZh: valid ? `卡组织: ${net} · ${digits.length} 位 (Luhn 校验通过)` : `卡组织: ${net} · Luhn 校验失败`,
    errorEn: valid ? undefined : "Luhn check digit failed",
    errorZh: valid ? undefined : "Luhn 校验位未通过",
  };
}

function detectCnCarrier(phone: string): string {
  const p3 = phone.slice(0, 3);
  const p4 = phone.slice(0, 4);
  if (["134", "135", "136", "137", "138", "139", "147", "148", "150", "151", "152", "157", "158", "159", "172", "178", "182", "183", "184", "187", "188", "195", "197", "198"].includes(p3) && p4 !== "1349") {
    return "中国移动";
  }
  if (["130", "131", "132", "145", "146", "155", "156", "166", "167", "175", "176", "185", "186", "196"].includes(p3)) {
    return "中国联通";
  }
  if (["133", "149", "153", "173", "177", "180", "181", "189", "190", "191", "193", "199"].includes(p3)) {
    return "中国电信";
  }
  if (p3 === "192") return "中国广电";
  if (["170", "171", "162", "165"].includes(p3)) return "虚拟运营商";
  return "中国大陆号段";
}

function validatePhone(raw: string): CnIdResult {
  const stripped = raw.replace(/[\s-]+/g, "").replace(/^\+?86/, "");
  const valid = /^1[3-9]\d{9}$/.test(stripped);
  const carrier = valid ? detectCnCarrier(stripped) : "";
  return {
    lineNumber: 0,
    kind: "phone",
    kindLabelEn: "CN Mobile",
    kindLabelZh: "中国手机号",
    valid,
    masked: valid ? `${stripped.slice(0, 3)}****${stripped.slice(7)}` : maskGeneric(stripped),
    detailsEn: valid ? `Carrier: ${carrier}` : "Invalid CN mobile number",
    detailsZh: valid ? `运营商: ${carrier}` : "手机号格式无效",
    errorEn: valid ? undefined : "Expected 11-digit mainland China mobile number",
    errorZh: valid ? undefined : "需为 11 位中国大陆手机号 (1[3-9]xxxxxxxxx)",
  };
}

function maskGeneric(s: string): string {
  if (s.length <= 4) return "*".repeat(s.length);
  return `${s.slice(0, 2)}${"*".repeat(s.length - 4)}${s.slice(-2)}`;
}

export function validateAndMaskLine(raw: string, forcedKind: CnIdKind = "auto"): CnIdResult {
  const trimmed = raw.trim();
  const compact = trimmed.replace(/[\s-]+/g, "").toUpperCase();

  let res: CnIdResult;
  if (forcedKind === "idcard") {
    res = validateIdCard(trimmed);
  } else if (forcedKind === "uscc") {
    res = validateUscc(trimmed);
  } else if (forcedKind === "bankcard") {
    res = validateBankCard(trimmed);
  } else if (forcedKind === "phone") {
    res = validatePhone(trimmed);
  } else {
    // Auto-detect
    const no86 = compact.replace(/^\+?86/, "");
    if (/^1[3-9]\d{9}$/.test(no86)) {
      res = validatePhone(trimmed);
    } else if (/^\d{15}$/.test(compact) || /^\d{17}[\dX]$/.test(compact)) {
      res = validateIdCard(trimmed);
    } else if (/^[0-9A-HJ-NPQRTUWXY]{18}$/.test(compact) && /[A-Z]/.test(compact.slice(0, 17))) {
      res = validateUscc(trimmed);
    } else if (/^\d{12,19}$/.test(compact)) {
      res = validateBankCard(trimmed);
    } else {
      res = {
        lineNumber: 0,
        kind: "unknown",
        kindLabelEn: "Unknown",
        kindLabelZh: "未识别",
        valid: false,
        masked: maskGeneric(compact),
        detailsEn: "Unrecognized ID/card/phone pattern",
        detailsZh: "未识别的证件/卡号/手机号格式",
        errorEn: "Select a specific type or check length/characters",
        errorZh: "请手动指定校验类型或检查输入位数与字符",
      };
    }
  }
  return res;
}

export function validateAndMaskBatch(
  text: string,
  forcedKind: CnIdKind = "auto",
): { items: CnIdResult[]; maskedText: string } {
  const rawLines = text.split(/\r?\n/);
  const items: CnIdResult[] = [];
  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i].trim();
    if (!line) continue;
    const r = validateAndMaskLine(line, forcedKind);
    r.lineNumber = i + 1;
    items.push(r);
  }
  return {
    items,
    maskedText: items.map((item) => item.masked).join("\n"),
  };
}
