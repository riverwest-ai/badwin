import { Suspense } from "react";
import { getMatchesAndSessionNames } from "@/lib/sheets";
import { Match } from "@/lib/types";
import Link from "next/link";
import { ListSkeleton } from "@/components/Skeleton";
import SessionNameEditor from "@/components/SessionNameEditor";
import Tabs from "@/components/Tabs";
import ChemistrySection from "@/components/ChemistrySection";
import IncompleteNotice from "@/components/IncompleteNotice";
import MatchRow from "@/components/MatchRow";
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
        <h1 className="text-xl font-bold text-white">
          {formatDateJa(date, "M月d日(E)の練習")}
        </h1>
        <SessionNameEditor date={date} initialName={sessionName} />
      </div>
      <div className="flex gap-3 text-sm text-gray-500">
        <span>{matches.length}試合</span>
        <span>·</span>
        <span>参加{playerStats.length}名</span>
      </div>

      <IncompleteNotice count={incompleteCount} date={date} />

      <Tabs
        tabs={[
          {
            key: "matches",
            label: "試合",
            content: (
              <div className="bg-gray-900 rounded-xl divide-y divide-gray-800">
                {matches.map((m) => (
                  <MatchRow
                    key={m.id}
                    match={m}
                    myName={myName}
                    todayJst={today}
                    editable
                  />
                ))}
              </div>
            ),
          },
          {
            key: "players",
            label: "参加者",
            content: (
              <div className="bg-gray-900 rounded-xl divide-y divide-gray-800">
                {playerStats.map((s) => (
                  <div key={s.name} className="flex items-center gap-3 px-4 py-3">
                    <span
                      className={`flex-1 text-sm ${
                        s.name === myName ? "text-green-400 font-semibold" : "text-white"
                      }`}
                    >
                      {s.name}
                    </span>
                    <span className="text-xs text-gray-500">
                      {s.wins}勝{s.losses}敗
                    </span>
                    <span className="w-12 text-right font-bold tabular-nums">
                      {s.winRate}%
                    </span>
                  </div>
                ))}
              </div>
            ),
          },
          ...(hasDayChemistry
            ? [
                {
                  key: "chemistry",
                  label: "相性",
                  content: (
                    <ChemistrySection
                      chemistry={dayChemistry}
                      incompleteCount={incompleteCount}
                    />
                  ),
                },
              ]
            : []),
        ]}
      />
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
