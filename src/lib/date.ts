import { format, getDay, parseISO } from "date-fns";
import { ja } from "date-fns/locale";

/**
 * "YYYY-MM-DD" 形式の日付文字列をタイムゾーンずれなし(ローカル00:00)で Date に変換する。
 * `new Date("YYYY-MM-DD")` は UTC 00:00 扱いになりタイムゾーン次第で前日にずれるため使用しない。
 */
export function parseDateString(dateStr: string): Date {
  return parseISO(dateStr);
}

export function formatDateJa(dateStr: string, pattern: string): string {
  const parsed = parseISO(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return format(parsed, pattern, { locale: ja });
}

export function getDayOfDateString(dateStr: string): number {
  return getDay(parseISO(dateStr));
}

/** 新しい日付順（同日の場合は createdAt の新しい順）で比較する */
export function compareMatchesDesc(
  a: { date: string; createdAt?: string },
  b: { date: string; createdAt?: string }
): number {
  if (a.date !== b.date) return b.date.localeCompare(a.date);
  return (b.createdAt ?? "").localeCompare(a.createdAt ?? "");
}

/** サーバー(UTC)とクライアント(JST)の双方で一致する日本時間の YYYY-MM-DD を返す */
export function todayJstString(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === "year")?.value ?? "1970";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}
