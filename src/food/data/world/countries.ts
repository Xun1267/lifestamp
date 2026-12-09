import type { CountryMeta } from "../../foodTypes";

const ISO_COUNTRY_CODES = `AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB
BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY
BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX
CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK
FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS
GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR
IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA
LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK
ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE
NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM
PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG
SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF
TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY
UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW`.split(/\s+/);

const ZH_OVERRIDES: Record<string, string> = {
  TW: "中国台湾",
  HK: "中国香港",
  MO: "中国澳门",
  PS: "巴勒斯坦",
  XK: "科索沃",
  EH: "西撒哈拉",
  FK: "福克兰群岛",
  TF: "法属南部领地",
  PR: "波多黎各",
  NC: "新喀里多尼亚",
  SZ: "斯威士兰",
  MK: "北马其顿",
  CD: "刚果（金）",
  CG: "刚果（布）",
  CI: "科特迪瓦",
};

const EN_OVERRIDES: Record<string, string> = {
  XK: "Kosovo",
  TW: "Taiwan",
  PS: "Palestine",
};

const displayZh = typeof Intl !== "undefined" && typeof Intl.DisplayNames === "function"
  ? new Intl.DisplayNames(["zh-CN"], { type: "region" })
  : undefined;

const displayEn = typeof Intl !== "undefined" && typeof Intl.DisplayNames === "function"
  ? new Intl.DisplayNames(["en"], { type: "region" })
  : undefined;

export function getCountryNameZh(code: string): string {
  const upper = code.toUpperCase();
  if (ZH_OVERRIDES[upper]) return ZH_OVERRIDES[upper];
  try {
    return displayZh?.of(upper) || upper;
  } catch {
    return upper;
  }
}

export function getCountryNameEn(code: string): string {
  const upper = code.toUpperCase();
  if (EN_OVERRIDES[upper]) return EN_OVERRIDES[upper];
  try {
    return displayEn?.of(upper) || upper;
  } catch {
    return upper;
  }
}

export function buildCountryList(codes: Iterable<string>, mapCodes: Set<string>): CountryMeta[] {
  const unique = new Set(ISO_COUNTRY_CODES);
  for (const c of codes) {
    if (c && /^[A-Z]{2}$/.test(c.toUpperCase())) unique.add(c.toUpperCase());
  }
  for (const c of mapCodes) {
    if (c && /^[A-Z]{2}$/.test(c.toUpperCase())) unique.add(c.toUpperCase());
  }
  return [...unique]
    .map(code => ({
      code,
      nameZh: getCountryNameZh(code),
      nameEn: getCountryNameEn(code),
      hasMapPolygon: mapCodes.has(code),
    }))
    .sort((a, b) => a.nameZh.localeCompare(b.nameZh, "zh-CN"));
}
