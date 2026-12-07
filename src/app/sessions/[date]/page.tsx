import { Suspense } from "react";
import { getMatchesAndSessionNames } from "@/lib/sheets";
import { Match } from "@/lib/types";
import Link from "next/link";
import { ListSkeleton } from "@/components/Skeleton";
import SessionNameEditor from "@/components/SessionNameEditor";
import ChemistrySection from "@/components/ChemistrySection";
import DeleteMatchButton from "@/app/matches/DeleteMatchButton";
import { formatDateJa, todayJstString } from "@/lib/date";
import { calcChemistryStats } from "@/lib/stats";
import {
  isMatchIncomplete,
  isWithinCompletionWindow,
} from "@/lib/match-utils";
import { getCurrentMemberName } from "@/lib/current-member-server";

function calcPlayerStats(matches: Match[]) {
  const stats: Record<string, { wins: number; losses: number }> = {};
  for (const m of matches) {
    const team1Won = m.score1 > m.score2;
    for (const p of m.team1) {
      if (!stats[p]) stats[p] = { wins: 0, losses: 0 };
      if (team1Won) stats[p].wins++;
      else stats[p].losses++;
    }
    for (const p of m.team2) {
      if (!stats[p]) stats[p] = { wins: 0, losses: 0 };
      if (team1Won) stats[p].losses++;
      else stats[p].wins++;
    }
  }
  return Object.entries(stats)
    .map(([name, s]) => {
      const total = s.wins + s.losses;
      return {
        name,
        wins: s.wins,
        losses: s.losses,
        total,
        winRate: total > 0 ? Math.round((s.wins / total) * 100) : 0,
      };
    })
    .sort((a, b) => b.winRate - a.winRate || b.total - a.total);
}

async function SessionDetail({
  params,
}: {
  params: Promise<{ date: string }>;
}) {
  const [{ date: rawDate }, myName] = await Promise.all([
    params,
    getCurrentMemberName(),
  ]);
  const date = decodeURIComponent(rawDate);

  let allMatches: Match[] = [];
  let sessionNames: Record<string, string> = {};
  try {
    ({ matches: allMatches, sessionNames } = await getMatchesAndSessionNames());
  } catch {
    // 接続失敗時は空
  }
  const today = todayJstString();
  const withinWindow = isWithinCompletionWindow(date, today);
  const sessionName = sessionNames[date] ?? "";

  const matches = allMatches
    .filter((m) => m.date === date)
    .sort((a, b) => (a.createdAt ?? "").localeCompare(b.createdAt ?? ""));

  const playerStats = calcPlayerStats(matches);
  const dayChemistry = calcChemistryStats(matches, myName);
  const hasDayChemistry =
    dayChemistry.partners.length > 0 ||
    dayChemistry.opponentsIndividual.length > 0;
  const incompleteCount = withinWindow
    ? matches.filter(isMatchIncomplete).length
    : 0;

  return (
    <>
      <div>
        <h1 className="text-2xl font-bold text-white">
          {formatDateJa(date, "M月d日(E)の練習")}
        </h1>
        <SessionNameEditor date={date} initialName={sessionName} />
      </div>
      <div className="flex gap-3 text-sm text-gray-500">
        <span>{matches.length}試合</span>
        <span>·</span>
        <span>参加{playerStats.length}名</span>
      </div>

      {incompleteCount > 0 && (
        <Link
          href={`/matches/complete?date=${encodeURIComponent(date)}`}
          className="flex items-center justify-between gap-2 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 rounded-xl px-4 py-3 transition-colors"
        >
          <span className="text-xs sm:text-sm font-semibold text-amber-200">
            👤 この日のメンバー未入力が <strong>{incompleteCount}試合</strong>{" "}
            あります
          </span>
          <span className="text-xs font-bold text-amber-300 shrink-0">
            まとめて補完 →
          </span>
        </Link>
      )}

      {/* 参加者別勝率 */}
      {playerStats.length > 0 && (
        <div className="bg-gray-900 rounded-xl border border-gray-800 overflow-hidden">
          <div className="px-4 py-2.5 border-b border-gray-800">
            <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
              参加者の勝率
            </span>
          </div>
          <div className="divide-y divide-gray-800">
            {playerStats.map((s, i) => (
              <div
                key={s.name}
                className={`flex items-center gap-3 px-4 py-3 ${
                  s.name === myName ? "bg-green-500/5" : ""
                }`}
              >
                <span className="text-gray-600 text-sm w-5 text-right">
                  {i + 1}
                </span>
                <div className="w-7 h-7 rounded-full bg-gray-700 flex items-center justify-center text-xs font-bold text-gray-300 shrink-0">
                  {s.name[0]}
                </div>
                <span
                  className={`flex-1 text-sm font-medium ${
                    s.name === myName ? "text-green-400" : "text-white"
                  }`}
                >
                  {s.name}
                  {s.name === myName && (
                    <span className="ml-1.5 text-xs bg-green-500/20 px-1.5 py-0.5 rounded-full">
                      あなた
                    </span>
                  )}
                </span>
                <span className="text-xs text-gray-500">
                  {s.wins}勝{s.losses}敗
                </span>
                <div className="flex items-center gap-2 w-20">
                  <div className="flex-1 h-1.5 bg-gray-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        s.winRate >= 60
                          ? "bg-green-500"
                          : s.winRate >= 40
                          ? "bg-yellow-500"
                          : "bg-red-500"
                      }`}
                      style={{ width: `${s.winRate}%` }}
                    />
                  </div>
                  <span
                    className={`text-sm font-bold w-9 text-right ${
                      s.winRate >= 60
                        ? "text-green-400"
                        : s.winRate >= 40
                        ? "text-yellow-400"
                        : "text-red-400"
                    }`}
                  >
                    {s.winRate}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* この日のあなたのペア・対戦相性 */}
      {hasDayChemistry && (
        <ChemistrySection
          chemistry={dayChemistry}
          mode="full"
          incompleteCount={incompleteCount}
        />
      )}

      {/* 試合一覧 */}
      <div className="space-y-2">
        {matches.map((m, i) => {
          const team1Won = m.score1 > m.score2;
          const inTeam1 = m.team1.includes(myName);
          const inTeam2 = m.team2.includes(myName);
          const isMyMatch = inTeam1 || inTeam2;
          const myWon = (inTeam1 && team1Won) || (inTeam2 && !team1Won);
          const myDiff = inTeam1
            ? m.score1 - m.score2
            : inTeam2
            ? m.score2 - m.score1
            : 0;
          const incomplete = withinWindow && isMatchIncomplete(m);

          const borderAccent = isMyMatch
            ? myWon
              ? "border-l-4 border-l-green-500"
              : "border-l-4 border-l-red-500"
            : "border-l-4 border-l-gray-700";

          return (
            <div
              key={m.id}
              className={`bg-gray-900 rounded-xl p-4 border border-gray-800 ${borderAccent}`}
            >
              <div className="text-xs text-gray-500 mb-2 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span>第{i + 1}試合</span>
                  {isMyMatch && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                        myWon
                          ? "bg-green-500/20 text-green-400"
                          : "bg-red-500/20 text-red-400"
                      }`}
                    >
                      {myWon ? `○ 勝 (+${myDiff})` : `● 負 (${myDiff})`}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <Link
                    href={`/matches/${m.id}/edit`}
                    className="p-1 text-gray-500 hover:text-gray-300 transition-colors"
                    title="編集"
                  >
                    ✏️
                  </Link>
                  <DeleteMatchButton matchId={m.id} />
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div
                  className={`flex-1 text-sm font-semibold ${
                    team1Won ? "text-white" : "text-gray-400"
                  }`}
                >
                  {m.team1.join(" & ")}
                </div>
                <div className="text-center shrink-0">
                  <span
                    className={`text-lg font-black ${
                      team1Won ? "text-green-400" : "text-gray-400"
                    }`}
                  >
                    {m.score1}
                  </span>
                  <span className="text-gray-600 mx-1">-</span>
                  <span
                    className={`text-lg font-black ${
                      !team1Won ? "text-green-400" : "text-gray-400"
                    }`}
                  >
                    {m.score2}
                  </span>
                </div>
                <div
                  className={`flex-1 text-sm font-semibold text-right ${
                    !team1Won ? "text-white" : "text-gray-400"
                  }`}
                >
                  {m.team2.length > 0 ? (
                    m.team2.join(" & ")
                  ) : withinWindow ? (
                    <Link
                      href={`/matches/complete?date=${encodeURIComponent(
                        date
                      )}#match-${m.id}`}
                      className="inline-block text-xs text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-full px-2 py-0.5 hover:bg-amber-500/20 font-medium"
                    >
                      👤 相手を入力
                    </Link>
                  ) : (
                    <span className="text-xs text-gray-600 font-normal">
                      相手未記録
                    </span>
                  )}
                </div>
              </div>
              {incomplete && m.team2.length > 0 && (
                <div className="mt-2 text-right">
                  <Link
                    href={`/matches/complete?date=${encodeURIComponent(
                      date
                    )}#match-${m.id}`}
                    className="inline-block text-xs text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-full px-2 py-0.5 hover:bg-amber-500/20"
                  >
                    👤 残りのメンバーを補完
                  </Link>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

export default function SessionDetailPage({
  params,
}: {
  params: Promise<{ date: string }>;
}) {
  return (
    <div className="space-y-5">
      <div>
        <Link
          href="/sessions"
          className="text-sm text-gray-500 hover:text-gray-300 transition-colors"
        >
          ← セッション一覧
        </Link>
      </div>
      <Suspense fallback={<ListSkeleton count={3} />}>
        <SessionDetail params={params} />
      </Suspense>
    </div>
  );
}
