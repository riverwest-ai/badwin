import { Suspense } from "react";
import { getMatchesAndSessionNames } from "@/lib/sheets";
import { Match } from "@/lib/types";
import Link from "next/link";
import { ListSkeleton } from "@/components/Skeleton";
import { formatDateJa, getDayOfDateString } from "@/lib/date";
import { getCurrentMemberName } from "@/lib/current-member-server";

const DAY_NAMES = ["日", "月", "火", "水", "木", "金", "土"];

type Session = {
  date: string;
  myWins: number;
  myLosses: number;
  totalMatches: number;
  name: string;
};

type DayStats = {
  day: number;
  wins: number;
  losses: number;
  sessions: number;
};

function groupByDate(
  matches: Match[],
  sessionNames: Record<string, string>,
  myName: string
): Session[] {
  const map: Record<string, Match[]> = {};
  for (const m of matches) {
    if (!map[m.date]) map[m.date] = [];
    map[m.date].push(m);
  }
  return Object.entries(map)
    .map(([date, ms]) => {
      const myMatches = ms.filter((m) => m.team1.includes(myName) || m.team2.includes(myName));
      const myWins = myMatches.filter((m) =>
        m.team1.includes(myName) ? m.score1 > m.score2 : m.score2 > m.score1
      ).length;
      return {
        date,
        myWins,
        myLosses: myMatches.length - myWins,
        totalMatches: ms.length,
        name: sessionNames[date] ?? "",
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

function calcDayStats(sessions: Session[]): DayStats[] {
  const map: Record<number, DayStats> = {};
  for (const s of sessions) {
    if (s.myWins + s.myLosses === 0) continue;
    const day = getDayOfDateString(s.date);
    if (!map[day]) map[day] = { day, wins: 0, losses: 0, sessions: 0 };
    map[day].wins += s.myWins;
    map[day].losses += s.myLosses;
    map[day].sessions += 1;
  }
  return Object.values(map).sort((a, b) => a.day - b.day);
}

function winRateOf(wins: number, losses: number) {
  return Math.round((wins / (wins + losses)) * 100);
}

function DayStatsSection({ dayStats }: { dayStats: DayStats[] }) {
  if (dayStats.length === 0) return null;
  return (
    <section>
      <h2 className="text-sm font-semibold text-gray-400 mb-2">曜日別の勝率</h2>
      <div className="flex bg-gray-900 rounded-xl py-3">
        {dayStats.map((s) => (
          <div key={s.day} className="flex-1 text-center">
            <div className="text-xs text-gray-500">{DAY_NAMES[s.day]}</div>
            <div className="text-sm font-bold text-white mt-1 tabular-nums">
              {winRateOf(s.wins, s.losses)}%
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function SessionRow({ session }: { session: Session }) {
  const played = session.myWins + session.myLosses > 0;
  return (
    <Link
      href={`/sessions/${session.date}`}
      className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-gray-800/60 transition-colors"
    >
      <div className="min-w-0">
        <div className="text-sm font-semibold text-white">
          {formatDateJa(session.date, "yyyy年M月d日(E)")}
        </div>
        <div className="text-xs text-gray-500 mt-0.5 truncate">
          {session.name && `${session.name} · `}
          {session.totalMatches}試合
        </div>
      </div>
      {played && (
        <div className="text-right shrink-0">
          <div className="font-bold text-white tabular-nums">
            {winRateOf(session.myWins, session.myLosses)}%
          </div>
          <div className="text-xs text-gray-500 mt-0.5">
            {session.myWins}勝{session.myLosses}敗
          </div>
        </div>
      )}
    </Link>
  );
}

async function SessionList() {
  const myName = await getCurrentMemberName();
  let matches: Match[] = [];
  let sessionNames: Record<string, string> = {};
  try {
    ({ matches, sessionNames } = await getMatchesAndSessionNames());
  } catch {
    // 接続失敗時は空
  }
  const sessions = groupByDate(matches, sessionNames, myName);
  const dayStats = calcDayStats(sessions);

  if (sessions.length === 0) {
    return (
      <div className="text-center py-16 text-gray-600">
        <div className="text-4xl mb-3">📅</div>
        <p>まだ練習データがありません</p>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <DayStatsSection dayStats={dayStats} />
      <div className="bg-gray-900 rounded-xl divide-y divide-gray-800 overflow-hidden">
        {sessions.map((s) => <SessionRow key={s.date} session={s} />)}
      </div>
    </div>
  );
}

export default function SessionsPage() {
  return (
    <div className="space-y-5">
      <h1 className="text-xl font-bold text-white">練習セッション</h1>
      <Suspense fallback={<ListSkeleton count={3} />}>
        <SessionList />
      </Suspense>
    </div>
  );
}
