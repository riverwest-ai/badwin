import { Suspense } from "react";
import Link from "next/link";
import { getMatchesAndSessionNames } from "@/lib/sheets";
import { Match } from "@/lib/types";
import { StatsSkeleton, ListSkeleton } from "@/components/Skeleton";
import {
  toMyMatches,
  calcFormScore,
  calcRecentForm,
  calcStreaks,
  calcChemistryStats,
  FORM_START,
} from "@/lib/stats";
import {
  compareMatchesDesc,
  formatDateJa,
  todayJstString,
} from "@/lib/date";
import {
  buildMatchOrderInDayMap,
  isCompletableMatch,
  isMatchIncomplete,
  isWithinCompletionWindow,
  sortMatchesChronological,
} from "@/lib/match-utils";
import { getCurrentMemberName } from "@/lib/current-member-server";
import { CurrentMemberName } from "@/components/LiffProvider";
import ChemistrySection from "@/components/ChemistrySection";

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

function calcStats(matches: Match[], myName: string) {
  const myMatches = matches.filter(
    (m) => m.team1.includes(myName) || m.team2.includes(myName)
  );
  const wins = myMatches.filter((m) =>
    m.team1.includes(myName) ? m.score1 > m.score2 : m.score2 > m.score1
  ).length;
  const losses = myMatches.length - wins;
  const winRate =
    myMatches.length > 0 ? Math.round((wins / myMatches.length) * 100) : 0;
  return { total: myMatches.length, wins, losses, winRate };
}

function LatestSessionCard({
  sessionDate,
  sessionName,
  isToday,
  sessionMatches,
  myName,
  incompleteOnDate,
}: {
  sessionDate: string;
  sessionName: string;
  isToday: boolean;
  sessionMatches: Match[];
  myName: string;
  incompleteOnDate: number;
}) {
  const chronMatches = sortMatchesChronological(sessionMatches);

  const items = chronMatches.map((m, idx) => {
    const inTeam1 = m.team1.includes(myName);
    const myScore = inTeam1 ? m.score1 : m.score2;
    const oppScore = inTeam1 ? m.score2 : m.score1;
    const myTeam = inTeam1 ? m.team1 : m.team2;
    const partner = myTeam.find((p) => p !== myName) ?? null;
    const won = myScore > oppScore;
    return {
      match: m,
      gameNo: idx + 1,
      myScore,
      oppScore,
      diff: myScore - oppScore,
      won,
      partner,
      incomplete: isMatchIncomplete(m),
    };
  });

  const wins = items.filter((x) => x.won).length;
  const losses = items.length - wins;
  const winRate = Math.round((wins / items.length) * 100);
  const pointsFor = items.reduce((s, x) => s + x.myScore, 0);
  const pointsAgainst = items.reduce((s, x) => s + x.oppScore, 0);
  const pointDiff = pointsFor - pointsAgainst;

  return (
    <div className="bg-gradient-to-br from-gray-900 via-gray-900 to-green-950/30 rounded-2xl p-5 border border-gray-800 space-y-4">
      {/* ヘッダー */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`text-xs font-bold px-2.5 py-0.5 rounded-full shrink-0 ${
              isToday
                ? "bg-green-500/20 text-green-400 border border-green-500/30"
                : "bg-gray-800 text-gray-300 border border-gray-700"
            }`}
          >
            {isToday ? "🟢 今日の戦績" : "📅 直近の練習"}
          </span>
          <span className="text-sm font-bold text-white truncate">
            {formatDateJa(sessionDate, "M月d日(E)")}
            {sessionName ? ` · ${sessionName}` : ""}
          </span>
        </div>
        <Link
          href={`/sessions/${encodeURIComponent(sessionDate)}`}
          className="text-xs text-green-400 hover:text-green-300 shrink-0"
        >
          詳細 →
        </Link>
      </div>

      {/* メイン勝敗・得失点 */}
      <div className="flex items-end justify-between gap-3">
        <div className="flex items-baseline gap-2.5">
          <div>
            <span className="text-5xl font-black text-green-400">{wins}</span>
            <span className="text-base font-bold text-green-400/80 ml-0.5">
              勝
            </span>
          </div>
          <span className="text-2xl font-bold text-gray-700">-</span>
          <div>
            <span className="text-5xl font-black text-red-400">{losses}</span>
            <span className="text-base font-bold text-red-400/80 ml-0.5">
              敗
            </span>
          </div>
        </div>

        <div className="flex items-stretch gap-2">
          <div className="bg-gray-800/80 rounded-xl px-3 py-2 text-right border border-gray-700/60">
            <div className="text-[10px] text-gray-400">勝率</div>
            <div
              className={`text-lg font-black leading-tight ${
                winRate >= 50 ? "text-green-400" : "text-red-400"
              }`}
            >
              {winRate}%
            </div>
          </div>
          <div className="bg-gray-800/80 rounded-xl px-3 py-2 text-right border border-gray-700/60">
            <div className="text-[10px] text-gray-400">得失点</div>
            <div
              className={`text-lg font-black leading-tight ${
                pointDiff >= 0 ? "text-green-400" : "text-red-400"
              }`}
            >
              {pointDiff >= 0 ? `+${pointDiff}` : pointDiff}
            </div>
            <div className="text-[10px] text-gray-500 leading-none mt-0.5">
              {pointsFor}-{pointsAgainst}
            </div>
          </div>
        </div>
      </div>

      {/* 勝敗の流れ（○●タイムライン） */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-gray-400 font-semibold">
            勝敗の流れ（全{items.length}試合）
          </span>
          <span className="text-[11px] text-gray-500">
            ○ 勝ち · ● 負け
          </span>
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {items.map((item) => (
            <div
              key={item.match.id}
              className={`min-w-[54px] rounded-xl px-2 py-2 border text-center shrink-0 ${
                item.won
                  ? "bg-green-950/30 border-green-700/40"
                  : "bg-red-950/30 border-red-800/40"
              }`}
            >
              <div className="text-[10px] text-gray-500 leading-none">
                第{item.gameNo}
              </div>
              <div
                className={`text-lg font-black leading-tight my-0.5 ${
                  item.won ? "text-green-400" : "text-red-400"
                }`}
              >
                {item.won ? "○" : "●"}
              </div>
              <div className="text-[11px] font-bold text-gray-200 leading-none">
                {item.myScore}-{item.oppScore}
              </div>
              {item.partner && (
                <div className="text-[9px] text-gray-400 truncate max-w-[48px] mx-auto mt-1 leading-none">
                  &{item.partner}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* 未入力メンバーの一括補完導線 */}
      {incompleteOnDate > 0 && (
        <Link
          href={`/matches/complete?date=${encodeURIComponent(sessionDate)}`}
          className="flex items-center justify-between gap-2 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 rounded-xl px-3.5 py-2.5 transition-colors"
        >
          <span className="text-xs font-semibold text-amber-200">
            👤 メンバー未入力の試合が{" "}
            <strong className="text-amber-300">{incompleteOnDate}件</strong>{" "}
            あります
          </span>
          <span className="text-xs font-bold text-amber-300 shrink-0">
            まとめて入力 →
          </span>
        </Link>
      )}
    </div>
  );
}

function MatchCard({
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
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-400 font-medium">
            {formatDateJa(match.date, "M月d日(E)")}
          </span>
          {gameNoInDay && (
            <span className="text-[11px] text-gray-500">
              第{gameNoInDay}試合
            </span>
          )}
        </div>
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
        <div className="flex-1 min-w-0 text-sm">
          <div className="font-semibold text-white truncate">
            {leftTeam.join(" & ")}
          </div>
          <div className="mt-0.5">
            {canPromptComplete ? (
              <div className="flex items-center gap-2 flex-wrap">
                {rightTeam.length > 0 && (
                  <span className="text-gray-400 text-xs">
                    vs {rightTeam.join(" & ")}
                  </span>
                )}
                <Link
                  href={`/matches/complete?date=${encodeURIComponent(
                    match.date
                  )}#match-${match.id}`}
                  className="inline-block text-xs text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-full px-2 py-0.5 hover:bg-amber-500/20 transition-colors"
                >
                  👤 メンバー補完
                </Link>
              </div>
            ) : rightTeam.length > 0 ? (
              <span className="text-gray-400 text-xs">
                vs {rightTeam.join(" & ")}
              </span>
            ) : (
              <span className="text-gray-600 text-xs">相手未記録</span>
            )}
          </div>
        </div>
        <div className="text-right shrink-0">
          <span
            className={`text-2xl font-black ${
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
            className={`text-xl font-semibold ${
              !isMyMatch && !leftWon ? "text-green-400" : "text-gray-400"
            }`}
          >
            {rightScore}
          </span>
        </div>
      </div>
    </div>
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

  const today = todayJstString();
  const sorted = [...matches].sort(compareMatchesDesc);
  const orderInDayMap = buildMatchOrderInDayMap(matches);

  const myMatchesRaw = sorted.filter(
    (m) => m.team1.includes(myName) || m.team2.includes(myName)
  );
  const hasTodayMyMatches = myMatchesRaw.some((m) => m.date === today);
  const latestSessionDate = hasTodayMyMatches
    ? today
    : (myMatchesRaw[0]?.date ?? null);
  const latestSessionMyMatches = latestSessionDate
    ? myMatchesRaw.filter((m) => m.date === latestSessionDate)
    : [];

  const incompleteOnLatest =
    latestSessionDate && isWithinCompletionWindow(latestSessionDate, today)
      ? matches.filter(
          (m) => m.date === latestSessionDate && isMatchIncomplete(m)
        ).length
      : 0;
  const totalCompletableWindow = matches.filter((m) =>
    isCompletableMatch(m, today)
  ).length;

  const stats = calcStats(matches, myName);
  const chemistry = calcChemistryStats(matches, myName);
  const recent = sorted.slice(0, 5);

  const my = toMyMatches(matches, myName);
  const form = calcFormScore(my);
  const current = form.at(-1);
  const recent10 = calcRecentForm(my, 10);
  const streaks = calcStreaks(my);

  return (
    <>
      {/* 1. 今日（または直近の練習日）の戦績サマリー＆勝敗の流れ */}
      {latestSessionDate && latestSessionMyMatches.length > 0 && (
        <LatestSessionCard
          sessionDate={latestSessionDate}
          sessionName={sessionNames[latestSessionDate] ?? ""}
          isToday={latestSessionDate === today}
          sessionMatches={latestSessionMyMatches}
          myName={myName}
          incompleteOnDate={incompleteOnLatest}
        />
      )}

      {/* 直近1週間以内の他セッションに残っている未入力試合があれば通知 */}
      {totalCompletableWindow > incompleteOnLatest && (
        <Link
          href="/matches/complete"
          className="flex items-center justify-between gap-2 bg-gray-900 hover:bg-gray-800/80 border border-amber-500/30 rounded-xl px-4 py-3 transition-colors"
        >
          <span className="text-xs text-amber-200">
            👤 直近1週間の練習にも未入力の試合が{" "}
            <strong>{totalCompletableWindow - incompleteOnLatest}件</strong>{" "}
            あります
          </span>
          <span className="text-xs font-bold text-amber-300 shrink-0">
            まとめて補完 →
          </span>
        </Link>
      )}

      {/* 2. フォームスコア＆通算コンディション */}
      {matches.length > 0 && (
        <Link
          href="/stats"
          className="block bg-gradient-to-br from-green-900/35 to-gray-900 rounded-2xl p-5 border border-green-800/30 hover:border-green-700/50 transition-colors"
        >
          <div className="flex items-start justify-between">
            <div>
              <p className="text-gray-400 text-xs font-medium mb-1">
                フォームスコア（通算コンディション）
              </p>
              <div className="flex items-end gap-2.5">
                <span className="text-4xl font-black text-green-400">
                  {current?.score ?? FORM_START}
                </span>
                {current && (
                  <span
                    className={`mb-1 text-xs font-bold ${
                      current.won ? "text-green-400" : "text-red-400"
                    }`}
                  >
                    前試合 {current.delta >= 0 ? "+" : ""}
                    {current.delta}
                  </span>
                )}
              </div>
            </div>
            <Sparkline values={form.slice(-20).map((p) => p.score)} />
          </div>
          <div className="flex items-center gap-2 mt-3 flex-wrap">
            <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-gray-800 text-gray-300">
              直近10試合 {recent10.winRate}%
            </span>
            {my.length > 0 && (
              <span
                className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                  streaks.currentType === "win"
                    ? "bg-green-500/20 text-green-400"
                    : "bg-red-500/20 text-red-400"
                }`}
              >
                {streaks.currentType === "win" ? "🔥 " : ""}
                {streaks.current}
                {streaks.currentType === "win" ? "連勝中" : "連敗中"}
              </span>
            )}
            <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-gray-800 text-gray-300">
              通算 {stats.winRate}% ({stats.wins}勝{stats.losses}敗)
            </span>
            <span className="ml-auto text-xs text-green-400">詳しい分析 →</span>
          </div>
        </Link>
      )}

      {/* 3. 相性・対戦分析 */}
      {matches.length > 0 && (
        <ChemistrySection
          chemistry={chemistry}
          mode="compact"
          incompleteCount={totalCompletableWindow}
        />
      )}

      {/* 4. 直近の試合 */}
      {recent.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider">
              最近の試合
            </h2>
            <Link
              href="/matches"
              className="text-xs text-green-400 hover:text-green-300"
            >
              すべて見る →
            </Link>
          </div>
          <div className="space-y-2">
            {recent.map((m) => (
              <MatchCard
                key={m.id}
                match={m}
                myName={myName}
                todayJst={today}
                gameNoInDay={orderInDayMap[m.id]}
              />
            ))}
          </div>
        </div>
      )}

      {matches.length === 0 && (
        <div className="text-center py-12 text-gray-600">
          <div className="text-4xl mb-3">🏸</div>
          <p>まだ試合が記録されていません</p>
          <p className="text-sm mt-1">最初の試合を記録しよう！</p>
        </div>
      )}
    </>
  );
}

export default function HomePage() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-white">
          こんにちは、
          <span className="text-green-400">
            <CurrentMemberName />
          </span>{" "}
          さん 👋
        </h1>
        <p className="text-gray-500 text-sm mt-1">あなたの戦績をチェックしよう</p>
      </div>
      <Link
        href="/matches/new"
        className="block w-full text-center bg-green-500 hover:bg-green-400 text-black font-bold py-4 rounded-xl transition-colors text-lg shadow-lg shadow-green-950/40"
      >
        🏸 試合結果を記録する
      </Link>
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
