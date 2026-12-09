import type { RecipeIngredient } from "../foodTypes";

const UNICODE_FRACTIONS: Record<string, string> = {
  "½": "1/2",
  "⅓": "1/3",
  "⅔": "2/3",
  "¼": "1/4",
  "¾": "3/4",
  "⅕": "1/5",
  "⅛": "1/8",
};

function replaceUnicodeFractions(text: string) {
  return text.replace(/[½⅓⅔¼¾⅕⅛]/g, ch => ` ${UNICODE_FRACTIONS[ch] ?? ch} `).replace(/\s+/g, " ").trim();
}

function parseScalar(raw: string): number | undefined {
  const normalized = replaceUnicodeFractions(raw);
  const mixed = normalized.match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)$/);
  if (mixed) {
    const whole = Number(mixed[1]);
    const num = Number(mixed[2]);
    const den = Number(mixed[3]);
    return den > 0 ? whole + num / den : undefined;
  }
  const frac = normalized.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
  if (frac) {
    const num = Number(frac[1]);
    const den = Number(frac[2]);
    return den > 0 ? num / den : undefined;
  }
  if (/^\d+(?:\.\d+)?$/.test(normalized)) {
    const val = Number(normalized);
    return Number.isFinite(val) ? val : undefined;
  }
  return undefined;
}

export function formatScaledNumber(value: number): string {
  if (!Number.isFinite(value)) return "";
  return String(Number(value.toPrecision(6)));
}

export function scaleAmount(
  amount: RecipeIngredient["amount"],
  baseServings?: number,
  targetServings?: number,
): string {
  if (amount === undefined || amount === null) return "";
  const ratio =
    baseServings && targetServings && baseServings > 0 && targetServings > 0
      ? targetServings / baseServings
      : 1;

  if (typeof amount === "number") {
    if (!Number.isFinite(amount)) return "";
    return formatScaledNumber(amount * ratio);
  }

  const trimmed = String(amount).trim();
  if (!trimmed) return "";
  if (ratio === 1) return trimmed;

  const rangeMatch = trimmed.match(/^(.+?)\s*([-–—~～])\s*(.+)$/);
  if (rangeMatch) {
    const left = parseScalar(rangeMatch[1]);
    const right = parseScalar(rangeMatch[3]);
    if (left !== undefined && right !== undefined) {
      return `${formatScaledNumber(left * ratio)}${rangeMatch[2]}${formatScaledNumber(right * ratio)}`;
    }
    return trimmed;
  }

  const scalar = parseScalar(trimmed);
  if (scalar !== undefined) {
    return formatScaledNumber(scalar * ratio);
  }

  // Non-numeric quantities such as "适量" or "少许" remain verbatim.
  return trimmed;
}

export function formatIngredientLine(
  ingredient: RecipeIngredient,
  baseServings?: number,
  targetServings?: number,
): string {
  const scaled = scaleAmount(ingredient.amount, baseServings, targetServings);
  const unit = ingredient.unit?.trim() ?? "";
  if (!scaled && !unit) return "";
  return unit ? `${scaled}${scaled && /^[a-zA-Z]/.test(unit) ? " " : ""}${unit}` : scaled;
}

export function hasScalableAmount({ amount }: RecipeIngredient): boolean {
  if (typeof amount === "number") return Number.isFinite(amount) && amount > 0;
  if (!amount) return false;
  const ends = amount.trim().split(/\s*[-–—~～]\s*/);
  return ends.length <= 2 && ends.every(end => (parseScalar(end) ?? 0) > 0);
}
