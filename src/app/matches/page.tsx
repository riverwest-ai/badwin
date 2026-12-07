import { Suspense } from "react";
import { getMatches } from "@/lib/sheets";
import { Match } from "@/lib/types";
import Link from "next/link";
import DeleteMatchButton from "./DeleteMatchButton";
import { ListSkeleton } from "@/components/Skeleton";
import { compareMatchesDesc, formatDateJa, todayJstString } from "@/lib/date";
import {
  buildMatchOrderInDayMap,
  isCompletableMatch,
  isMatchIncomplete,
  isWithinCompletionWindow,
} from "@/lib/match-utils";
import { getCurrentMemberName } from "@/lib/current-member-server";

function MatchRow({
  match,
  myName,
  todayJst,
  gameNoInDay,
}: {
  match: Match;
  myName: string;
  todayJst: string;
  gameNoInDay?: number;
}) {
  const inTeam1 = match.team1.includes(myName);
  const inTeam2 = match.team2.includes(myName);
  const isMyMatch = inTeam1 || inTeam2;

  const leftTeam = isMyMatch
    ? inTeam1
      ? match.team1
      : match.team2
    : match.team1;
  const rightTeam = isMyMatch
    ? inTeam1
      ? match.team2
      : match.team1
    : match.team2;
  const leftScore = isMyMatch
    ? inTeam1
      ? match.score1
      : match.score2
    : match.score1;
  const rightScore = isMyMatch
    ? inTeam1
      ? match.score2
      : match.score1
    : match.score2;
  const leftWon = leftScore > rightScore;
  const diff = leftScore - rightScore;
  const incomplete = isMatchIncomplete(match);
  const canPromptComplete =
    incomplete && isWithinCompletionWindow(match.date, todayJst);

  const borderAccent = isMyMatch
    ? leftWon
      ? "border-l-4 border-l-green-500"
      : "border-l-4 border-l-red-500"
    : "border-l-4 border-l-gray-700";

  return (
    <div
      className={`bg-gray-900 rounded-xl p-4 border border-gray-800 ${borderAccent}`}
    >
      <div className="flex items-start justify-between">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-2 flex-wrap">
            <span className="text-xs text-gray-400">
              {formatDateJa(match.date, "yyyy年M月d日(E)")}
            </span>
            {gameNoInDay && (
              <span className="text-[11px] text-gray-500">
                第{gameNoInDay}試合
              </span>
            )}
            {isMyMatch && (
              <span
                className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                  leftWon
                    ? "bg-green-500/20 text-green-400"
                    : "bg-red-500/20 text-red-400"
                }`}
              >
                {leftWon ? `○ WIN (+${diff})` : `● LOSE (${diff})`}
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <div className="flex-1 min-w-0 space-y-1">
              <div className="text-sm font-semibold text-white truncate">
                {leftTeam.join(" & ")}
              </div>
              {canPromptComplete ? (
                <div className="flex items-center gap-2 flex-wrap">
                  {rightTeam.length > 0 && (
                    <span className="text-xs text-gray-400">
                      vs {rightTeam.join(" & ")}
                    </span>
                  )}
                  <Link
                    href={`/matches/complete?date=${encodeURIComponent(
                      match.date
                    )}#match-${match.id}`}
                    className="inline-block text-xs text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-full px-2 py-0.5 hover:bg-amber-500/20 transition-colors"
                  >
                    👤 メンバーを追加
                  </Link>
                </div>
              ) : rightTeam.length > 0 ? (
                <div className="text-xs text-gray-400">
                  vs {rightTeam.join(" & ")}
                </div>
              ) : (
                <div className="text-xs text-gray-600">相手未記録</div>
              )}
            </div>
            <div className="text-right shrink-0">
              <span
                className={`text-xl font-black ${
                  isMyMatch
                    ? leftWon
                      ? "text-green-400"
                      : "text-red-400"
                    : leftWon
                    ? "text-green-400"
                    : "text-gray-300"
                }`}
              >
                {leftScore}
              </span>
              <span className="text-gray-600 mx-1">-</span>
              <span
                className={`text-lg font-semibold ${
                  !isMyMatch && !leftWon ? "text-green-400" : "text-gray-400"
                }`}
              >
                {rightScore}
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 ml-2 shrink-0">
          <Link
            href={`/matches/${match.id}/edit`}
            className="p-2 rounded-lg text-gray-500 hover:text-gray-300 hover:bg-gray-800 transition-colors"
            title="編集"
          >
            ✏️
          </Link>
          <DeleteMatchButton matchId={match.id} />
        </div>
      </div>
    </div>
  );
}

async function MatchList() {
  const myName = await getCurrentMemberName();
  let matches: Match[] = [];
  try {
    matches = await getMatches();
  } catch {
    // 接続失敗時は空
  }
  const today = todayJstString();
  const sorted = [...matches].sort(compareMatchesDesc);
  const orderInDayMap = buildMatchOrderInDayMap(matches);
  const completableCount = matches.filter((m) =>
    isCompletableMatch(m, today)
  ).length;

  if (sorted.length === 0) {
    return (
      <div className="text-center py-16 text-gray-600">
        <div className="text-4xl mb-3">🏸</div>
        <p>まだ試合が記録されていません</p>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {completableCount > 0 && (
        <Link
          href="/matches/complete"
          className="flex items-center justify-between gap-2 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 rounded-xl px-4 py-3 transition-colors"
        >
          <span className="text-xs sm:text-sm font-semibold text-amber-200">
            👤 直近1週間でメンバー未入力の試合が{" "}
            <strong>{completableCount}件</strong> あります
          </span>
          <span className="text-xs font-bold text-amber-300 shrink-0">
            まとめて補完 →
          </span>
        </Link>
      )}
      <div className="space-y-2">
        {sorted.map((m) => (
          <MatchRow
            key={m.id}
            match={m}
            myName={myName}
            todayJst={today}
            gameNoInDay={orderInDayMap[m.id]}
          />
        ))}
      </div>
    </div>
  );
}

export default function MatchesPage() {
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">試合履歴</h1>
        </div>
        <Link
          href="/matches/new"
          className="px-4 py-2 bg-green-500 hover:bg-green-400 text-black font-semibold rounded-lg text-sm transition-colors"
        >
          + 記録
        </Link>
      </div>
      <Suspense fallback={<ListSkeleton count={5} />}>
        <MatchList />
      </Suspense>
    </div>
  );
}
