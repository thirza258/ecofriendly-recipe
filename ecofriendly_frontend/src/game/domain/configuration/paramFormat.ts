/** Text for configuration values, shared by forms, comparisons, and messages. */
import { t } from "../../i18n";
import type { ParamDefinition, ParamUnit, ParamValue } from "./paramRegistry";

const trim = (value: number, digits: number) => String(Number(value.toFixed(digits)));

/** Restaurant time on a 24-hour clock, for example 08:00. */
export function clockText(minutes: number): string {
  const wrapped = minutes === 1440 ? 1440 : ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(wrapped / 60)).padStart(2, "0")}:${String(wrapped % 60).padStart(2, "0")}`;
}

const GROUPED = /^-?\d{1,3}(?:(?:,\d{2,3})*,\d{3}|(?:\.\d{2,3})*\.\d{3})$/;
const GROUPED_WITH_DECIMALS = /^-?\d{1,3}(?:(?:,\d{2,3})+\.\d*|(?:\.\d{2,3})+,\d*)$/;

/**
 * A typed number, or null when the text is not one. Understands full-width and
 * Hindi digits, a comma or a point as decimal mark, and thousands grouped as
 * in "1,500", "1.500", "1 500", or "1,00,000".
 *
 * One mark before three digits can mean either. It separates thousands where
 * so large a number is allowed, and decimals where it is not.
 */
export function readNumber(typed: string, max: number): number | null {
  const text = typed
    .normalize("NFKC")
    .replace(/[\u0966-\u096f]/g, (digit) => String(digit.charCodeAt(0) - 0x966))
    .replace(/[\s'’]/g, "")
    .replace(/、/g, ",")
    .replace(/−/g, "-");
  const single = /^-?\d*[.,]?\d*$/.test(text);
  const joined = text.replace(/[.,]/g, "");
  let plain: string;
  if (GROUPED.test(text) && (!single || (!/^-?0/.test(text) && Math.abs(Number(joined)) <= max))) plain = joined;
  else if (single) plain = text.replace(",", ".");
  else if (GROUPED_WITH_DECIMALS.test(text)) {
    const at = Math.max(text.lastIndexOf("."), text.lastIndexOf(","));
    plain = `${text.slice(0, at).replace(/[.,]/g, "")}.${text.slice(at + 1)}`;
  } else return null;
  return /\d/.test(plain) ? Number(plain) : null;
}

export function formatUnit(value: number, unit: ParamUnit): string {
  switch (unit) {
    case "clock":
      return clockText(value);
    case "percent":
      return `${trim(value * 100, 1)}%`;
    case "factor":
      return `×${trim(value, 3)}`;
    case "coins":
      return t("{count} coins", { count: trim(value, 2) });
    case "minutes":
      return t("{count} min", { count: trim(value, 2) });
    case "seconds":
      return t("{count} s", { count: trim(value, 2) });
    case "days":
      return t("{count} days", { count: trim(value, 2) });
    default:
      return trim(value, 3);
  }
}

/** The allowed range of a number, for example "0% to 100%". */
export const rangeText = (min: number, max: number, unit: ParamUnit): string =>
  t("{min} to {max}", { min: formatUnit(min, unit), max: formatUnit(max, unit) });

export function formatParam(definition: ParamDefinition, value: ParamValue): string {
  if (typeof value === "boolean") return value ? t("On") : t("Off");
  if (typeof value === "number") {
    return definition.kind === "number" ? formatUnit(value, definition.unit) : String(value);
  }
  if (definition.kind === "choice") {
    return t((definition.options as Record<string, string>)[value] ?? value);
  }
  return value || t("Empty");
}
