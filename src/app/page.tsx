import { Suspense } from "react";
import Link from "next/link";
import { getMatchesAndSessionNames } from "@/lib/sheets";
import { Match } from "@/lib/types";
import { StatsSkeleton, ListSkeleton } from "@/components/Skeleton";
import {
  MyMatch,
  toMyMatches,
  calcFormScore,
  calcRecentForm,
  calcStreaks,
} from "@/lib/stats";
import { compareMatchesDesc, formatDateJa, todayJstString } from "@/lib/date";
import { isCompletableMatch } from "@/lib/match-utils";
import { getCurrentMemberName } from "@/lib/current-member-server";
import { CurrentMemberName } from "@/components/LiffProvider";
import IncompleteNotice from "@/components/IncompleteNotice";
import MatchRow from "@/components/MatchRow";

function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const w = 110;
  const h = 32;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(max - min, 1);
  const pts = values
    .map(
      (v, i) =>
        `${((i / (values.length - 1)) * w).toFixed(1)},${(
          h -
          3 -
          ((v - min) / span) * (h - 6)
        ).toFixed(1)}`
    )
    .join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-24 h-8" aria-hidden>
      <polyline
        points={pts}
        fill="none"
        stroke="#4ade80"
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

function LatestSessionCard({
  date,
  name,
  isToday,
  matches,
}: {
  date: string;
  name: string;
  isToday: boolean;
  matches: MyMatch[];
}) {
  const wins = matches.filter((m) => m.won).length;
  const pointDiff = matches.reduce((s, m) => s + m.margin, 0);

  return (
    <Link
      href={`/sessions/${encodeURIComponent(date)}`}
      className="block bg-gray-900 rounded-2xl p-5 hover:bg-gray-800/80 transition-colors"
    >
      <div className="text-xs text-gray-400 truncate">
        {isToday ? "今日" : "直近の練習"} · {formatDateJa(date, "M月d日(E)")}
        {name && ` · ${name}`}
      </div>
      <div className="flex items-end justify-between mt-2">
        <div className="font-black text-5xl">
          {wins}
          <span className="text-base font-bold text-gray-400 ml-1 mr-3">勝</span>
          {matches.length - wins}
          <span className="text-base font-bold text-gray-400 ml-1">敗</span>
        </div>
        <div className="text-sm text-gray-400">
          得失点 {pointDiff > 0 ? "+" : ""}
          {pointDiff}
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5 mt-3 text-sm font-bold">
        {matches.map((m) => (
          <span key={m.id} className={m.won ? "text-green-400" : "text-red-400"}>
            {m.won ? "○" : "●"}
          </span>
        ))}
      </div>
    </Link>
  );
}

async function DashboardContent() {
  const myName = await getCurrentMemberName();
  let matches: Match[] = [];
  let sessionNames: Record<string, string> = {};
  try {
    ({ matches, sessionNames } = await getMatchesAndSessionNames());
  } catch {
    // 接続失敗時は空配列
  }

  if (matches.length === 0) {
    return (
      <div className="text-center py-12 text-gray-500">
        <div className="text-4xl mb-3">🏸</div>
        <p>まだ試合が記録されていません</p>
        <Link
          href="/matches/new"
          className="inline-block mt-5 px-6 py-3 rounded-xl bg-green-500 hover:bg-green-400 text-black font-bold transition-colors"
        >
          最初の試合を記録する
        </Link>
      </div>
    );
  }

  const today = todayJstString();
  const recent = [...matches].sort(compareMatchesDesc).slice(0, 3);
  const incompleteCount = matches.filter((m) =>
    isCompletableMatch(m, today)
  ).length;

  const my = toMyMatches(matches, myName);
  const latestDate = my.at(-1)?.date;
  const form = calcFormScore(my);
  const total = calcRecentForm(my, my.length);
  const recent10 = calcRecentForm(my, 10);
  const streaks = calcStreaks(my);

  return (
    <>
      {latestDate && (
        <LatestSessionCard
          date={latestDate}
          name={sessionNames[latestDate] ?? ""}
          isToday={latestDate === today}
          matches={my.filter((m) => m.date === latestDate)}
        />
      )}

      <IncompleteNotice count={incompleteCount} />

      {my.length > 0 && (
        <Link
          href="/stats"
          className="block bg-gray-900 rounded-2xl p-5 hover:bg-gray-800/80 transition-colors"
        >
          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="text-xs text-gray-400">通算勝率</div>
              <div className="text-3xl font-black text-white mt-1">
                {total.winRate}%
              </div>
              <div className="text-xs text-gray-400 mt-1">
                {total.wins}勝{total.losses}敗
              </div>
            </div>
            <div>
              <div className="text-xs text-gray-400">フォームスコア</div>
              <div className="text-3xl font-black text-green-400 mt-1">
                {form.at(-1)?.score}
              </div>
              <Sparkline values={form.slice(-20).map((p) => p.score)} />
            </div>
          </div>
          <div className="text-xs text-gray-400 mt-3 pt-3 border-t border-gray-800">
            直近{recent10.games}試合 {recent10.winRate}% · {streaks.current}
            {streaks.currentType === "win" ? "連勝中" : "連敗中"}
          </div>
        </Link>
      )}

      <section>
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-sm font-semibold text-gray-400">最近の試合</h2>
          <Link
            href="/matches"
            className="text-xs text-green-400 hover:text-green-300"
          >
            すべて見る →
          </Link>
        </div>
        <div className="bg-gray-900 rounded-xl divide-y divide-gray-800">
          {recent.map((m) => (
            <MatchRow key={m.id} match={m} myName={myName} todayJst={today} />
          ))}
        </div>
      </section>
    </>
  );
}

export default function HomePage() {
  return (
    <div className="space-y-5">
      <h1 className="text-xl font-bold text-white">
        <CurrentMemberName /> さんの戦績
      </h1>
      <Suspense
        fallback={
          <>
            <StatsSkeleton />
            <ListSkeleton count={2} />
          </>
        }
      >
        <DashboardContent />
      </Suspense>
    </div>
  );
}
