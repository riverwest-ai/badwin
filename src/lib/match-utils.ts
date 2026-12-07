import { differenceInCalendarDays, parseISO } from "date-fns";
import { Match, Member } from "./types";

/** あとからメンバー入力を促す対象期間（当日を含め過去7日間） */
export const COMPLETION_WINDOW_DAYS = 7;

/**
 * 指定された試合日が補完対象期間（過去1週間以内）かどうかを返す。
 * 1週間より前の試合は誰と組んだか忘れてしまうため、未入力催促の対象外にする。
 */
export function isWithinCompletionWindow(
  matchDate: string,
  todayJst: string,
  windowDays: number = COMPLETION_WINDOW_DAYS
): boolean {
  const today = parseISO(todayJst);
  const target = parseISO(matchDate);
  if (Number.isNaN(today.getTime()) || Number.isNaN(target.getTime())) {
    return false;
  }
  const diffDays = differenceInCalendarDays(today, target);
  return diffDays <= windowDays;
}

/**
 * メンバーが未入力かどうか（純粋な入力状態判定）。
 * - 相手チームが空（スコアのみ記録、またはパートナーのみ記録）
 * - ダブルス片方のみ3人入力されている（2人 vs 1人、1人 vs 2人）
 * ※ 1人 vs 1人（シングルス）や 2人 vs 2人（ダブルス）は完了扱い
 */
export function isMatchIncomplete(match: Match): boolean {
  if (match.team2.length === 0) return true;
  if (match.team1.length === 2 && match.team2.length < 2) return true;
  if (match.team2.length === 2 && match.team1.length < 2) return true;
  return false;
}

/** 過去1週間以内 かつ メンバー未入力（＝今補完を案内すべき試合）かどうか */
export function isCompletableMatch(match: Match, todayJst: string): boolean {
  return (
    isWithinCompletionWindow(match.date, todayJst) && isMatchIncomplete(match)
  );
}

/** 古い順（同日の場合は第1試合→第N試合の順）に並べる */
export function sortMatchesChronological(matches: Match[]): Match[] {
  return [...matches].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return (a.createdAt ?? "").localeCompare(b.createdAt ?? "");
  });
}

/** 各試合がその日の「第何試合目」か（1始まり）のマップを返す */
export function buildMatchOrderInDayMap(matches: Match[]): Record<string, number> {
  const asc = sortMatchesChronological(matches);
  const countByDate: Record<string, number> = {};
  const orderById: Record<string, number> = {};
  for (const m of asc) {
    countByDate[m.date] = (countByDate[m.date] ?? 0) + 1;
    orderById[m.id] = countByDate[m.date];
  }
  return orderById;
}

/**
 * チップ選択用にメンバーを「その日に既に出ているメンバー」と「その他（出場頻度順）」に分けて返す
 */
export function partitionMembersForDate(
  members: Member[],
  matches: Match[],
  date: string,
  excludeNames: string[] = []
): { todayMembers: Member[]; otherMembers: Member[] } {
  const excluded = new Set(excludeNames.filter(Boolean));
  const todaySet = new Set<string>();
  const freqMap: Record<string, number> = {};

  for (const m of matches) {
    const all = [...m.team1, ...m.team2];
    for (const name of all) {
      freqMap[name] = (freqMap[name] ?? 0) + 1;
      if (m.date === date) {
        todaySet.add(name);
      }
    }
  }

  // メンバーマスタに未登録でも同日の試合に登場している名前があれば補完
  const knownNames = new Set(members.map((m) => m.name));
  const mergedMembers: Member[] = [...members];
  for (const name of todaySet) {
    if (!knownNames.has(name)) {
      mergedMembers.push({ id: `__today_${name}`, name });
      knownNames.add(name);
    }
  }

  const available = mergedMembers.filter((m) => !excluded.has(m.name));

  const sortByFreq = (a: Member, b: Member) =>
    (freqMap[b.name] ?? 0) - (freqMap[a.name] ?? 0) ||
    a.name.localeCompare(b.name, "ja");

  const todayMembers = available.filter((m) => todaySet.has(m.name)).sort(sortByFreq);
  const otherMembers = available.filter((m) => !todaySet.has(m.name)).sort(sortByFreq);

  return { todayMembers, otherMembers };
}

/** 同じ4人で全3通りのダブルス組み合わせを順番にローテーションする */
export function rotateDoublesQuartet(
  anchor: string,
  partner: string,
  opp1: string,
  opp2: string
): { partner: string; opp1: string; opp2: string } {
  const others = [partner, opp1, opp2].sort((a, b) => a.localeCompare(b, "ja"));
  const currentIdx = others.indexOf(partner);
  const nextIdx = (currentIdx + 1) % 3;
  const nextPartner = others[nextIdx];
  const nextOpponents = others.filter((_, idx) => idx !== nextIdx);
  void anchor;
  return {
    partner: nextPartner,
    opp1: nextOpponents[0],
    opp2: nextOpponents[1],
  };
}
