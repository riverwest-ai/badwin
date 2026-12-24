import { Suspense } from "react";
import { getMatchesAndMembers } from "@/lib/sheets";
import { Match, Member } from "@/lib/types";
import { ListSkeleton } from "@/components/Skeleton";

function calcAllStats(matches: Match[], members: Member[]) {
  const statsMap: Record<string, { wins: number; losses: number }> = {};
  for (const member of members) {
    statsMap[member.name] = { wins: 0, losses: 0 };
  }
  for (const m of matches) {
    const team1Won = m.score1 > m.score2;
    for (const name of m.team1) {
      if (!statsMap[name]) statsMap[name] = { wins: 0, losses: 0 };
      if (team1Won) statsMap[name].wins++;
      else statsMap[name].losses++;
    }
    for (const name of m.team2) {
      if (!statsMap[name]) statsMap[name] = { wins: 0, losses: 0 };
      if (team1Won) statsMap[name].losses++;
      else statsMap[name].wins++;
    }
  }
  return Object.entries(statsMap)
    .map(([name, s]) => {
      const total = s.wins + s.losses;
      return { name, wins: s.wins, losses: s.losses, total, winRate: total > 0 ? Math.round((s.wins / total) * 100) : 0 };
    })
    .sort((a, b) => b.winRate !== a.winRate ? b.winRate - a.winRate : b.total - a.total);
}

const MEDALS = ["🥇", "🥈", "🥉"];

async function RankingList() {
  let matches: Match[] = [];
  let members: Member[] = [];
  try {
    ({ matches, members } = await getMatchesAndMembers());
  } catch {
    // 接続失敗時は空
  }

  const stats = calcAllStats(matches, members);
  const playedStats = stats.filter((s) => s.total > 0);
  const noGameStats = stats.filter((s) => s.total === 0);

  if (playedStats.length === 0) {
    return (
      <div className="text-center py-16 text-gray-600">
        <div className="text-4xl mb-3">🏆</div>
        <p>まだ試合データがありません</p>
      </div>
    );
  }

  return (
    <>
      <div className="bg-gray-900 rounded-xl divide-y divide-gray-800">
        {playedStats.map((s, i) => (
          <div key={s.name} className="flex items-center gap-3 px-4 py-3">
            <span className="w-7 shrink-0 text-center text-gray-500 font-bold">
              {MEDALS[i] ?? i + 1}
            </span>
            <span className="flex-1 min-w-0 truncate font-semibold text-white">{s.name}</span>
            <span className="text-xs text-gray-500">{s.wins}勝{s.losses}敗</span>
            <span className="w-14 text-right text-lg font-bold tabular-nums">{s.winRate}%</span>
          </div>
        ))}
      </div>
      {noGameStats.length > 0 && (
        <p className="text-xs text-gray-500">
          未出場: {noGameStats.map((s) => s.name).join("、")}
        </p>
      )}
    </>
  );
}

export default function RankingPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold text-white">勝率ランキング</h1>
      <Suspense fallback={<ListSkeleton count={4} />}>
        <RankingList />
      </Suspense>
    </div>
  );
}
