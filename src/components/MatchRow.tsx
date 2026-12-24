import Link from "next/link";
import { Match } from "@/lib/types";
import { isMatchIncomplete, isWithinCompletionWindow } from "@/lib/match-utils";

/** 試合1件をシンプルな1行で表示する。自分が出た試合は自分側を左(上)に寄せる */
export default function MatchRow({
  match,
  myName,
  todayJst,
  editable = false,
}: {
  match: Match;
  myName: string;
  todayJst: string;
  editable?: boolean;
}) {
  const inTeam2 = match.team2.includes(myName);
  const isMyMatch = inTeam2 || match.team1.includes(myName);
  const [left, right] = inTeam2
    ? [match.team2, match.team1]
    : [match.team1, match.team2];
  const [leftScore, rightScore] = inTeam2
    ? [match.score2, match.score1]
    : [match.score1, match.score2];
  const won = leftScore > rightScore;
  const canComplete =
    isMatchIncomplete(match) && isWithinCompletionWindow(match.date, todayJst);

  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <span
        className={`w-4 shrink-0 text-center font-bold ${
          !isMyMatch ? "text-gray-600" : won ? "text-green-400" : "text-red-400"
        }`}
        aria-label={!isMyMatch ? undefined : won ? "勝ち" : "負け"}
      >
        {!isMyMatch ? "-" : won ? "○" : "●"}
      </span>
      <div className="flex-1 min-w-0">
        <div className="text-sm text-white truncate">{left.join(" & ")}</div>
        <div className="text-xs text-gray-500 truncate mt-0.5">
          {right.length > 0 && <>vs {right.join(" & ")} </>}
          {canComplete ? (
            <Link
              href={`/matches/complete?date=${encodeURIComponent(match.date)}#match-${match.id}`}
              className="text-amber-300 hover:text-amber-200"
            >
              メンバーを入力
            </Link>
          ) : (
            right.length === 0 && "相手未記録"
          )}
        </div>
      </div>
      <div className="shrink-0 tabular-nums text-lg font-bold">
        <span className={won ? "text-white" : "text-gray-500"}>{leftScore}</span>
        <span className="text-gray-600 mx-1">-</span>
        <span className={won ? "text-gray-500" : "text-white"}>{rightScore}</span>
      </div>
      {editable && (
        <Link
          href={`/matches/${match.id}/edit`}
          className="shrink-0 -mr-2 px-2 py-2 text-xs text-gray-500 hover:text-white transition-colors"
        >
          編集
        </Link>
      )}
    </div>
  );
}
