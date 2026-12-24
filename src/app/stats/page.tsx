import { Suspense } from "react";
import { getMatches } from "@/lib/sheets";
import { Match } from "@/lib/types";
import {
  toMyMatches,
  calcFormScore,
  calcRecentForm,
  calcStreaks,
  calcMarginStats,
  calcMarginBuckets,
  calcChemistryStats,
  FORM_START,
} from "@/lib/stats";
import { isCompletableMatch } from "@/lib/match-utils";
import { calcAchievements } from "@/lib/achievements";
import AchievementsSection from "@/components/AchievementsSection";
import Tabs from "@/components/Tabs";
import FormScoreChart from "@/components/FormScoreChart";
import ChemistrySection from "@/components/ChemistrySection";
import { StatsSkeleton, ListSkeleton } from "@/components/Skeleton";
import { todayJstString } from "@/lib/date";
import { getCurrentMemberName } from "@/lib/current-member-server";

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="bg-gray-900 rounded-xl px-4 py-3">
      <div className="text-xs text-gray-500">{label}</div>
      <div className="text-xl font-bold text-white mt-1">{value}</div>
      {sub && <div className="text-xs text-gray-500 mt-0.5">{sub}</div>}
    </div>
  );
}

async function StatsContent() {
  const myName = await getCurrentMemberName();
  let matches: Match[] = [];
  try {
    matches = await getMatches();
  } catch {
    // 接続失敗時は空配列
  }

  const today = todayJstString();
  const my = toMyMatches(matches, myName);

  if (my.length === 0) {
    return (
      <div className="text-center py-16 text-gray-600">
        <div className="text-4xl mb-3">📊</div>
        <p>まだ試合データがありません</p>
        <p className="text-sm mt-1">試合を記録すると分析が表示されます</p>
      </div>
    );
  }

  const form = calcFormScore(my);
  const current = form.at(-1)!;
  const best = form.reduce((a, b) => (b.score > a.score ? b : a));
  const total = calcRecentForm(my, my.length);
  const recent10 = calcRecentForm(my, 10);
  const streaks = calcStreaks(my);
  const chemistry = calcChemistryStats(matches, myName);
  const incompleteCount = matches.filter((m) =>
    isCompletableMatch(m, today)
  ).length;
  const margin = calcMarginStats(my);
  const buckets = calcMarginBuckets(my);
  const maxBucket = Math.max(...buckets.map((b) => b.count), 1);
  const achievements = calcAchievements(my, today);

  const condition = (
    <div className="space-y-3">
      <div className="bg-gray-900 rounded-2xl p-5">
        <p className="text-gray-400 text-xs">フォームスコア</p>
        <div className="flex items-end justify-between mb-2">
          <span className="text-5xl font-black text-green-400">{current.score}</span>
          <span className="text-xs text-gray-500 mb-1">自己ベスト {best.score}</span>
        </div>
        <FormScoreChart points={form} />
        <p className="text-xs text-gray-500 mt-1">勝敗と点差で毎試合変動します(開始値 {FORM_START})</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Tile
          label="通算"
          value={`${total.winRate}%`}
          sub={`${total.wins}勝${total.losses}敗`}
        />
        <Tile
          label={`直近${recent10.games}試合`}
          value={`${recent10.winRate}%`}
          sub={`${recent10.wins}勝${recent10.losses}敗`}
        />
        <Tile
          label="いま"
          value={`${streaks.current}${streaks.currentType === "win" ? "連勝中" : "連敗中"}`}
        />
        <Tile label="最多連勝" value={`${streaks.bestWin}連勝`} />
      </div>
    </div>
  );

  const marginPanel = (
    <div className="space-y-5">
      <div>
        {margin.byFormat.map((f) => (
          <div key={f.format} className="mb-2">
            <div className="text-xs text-gray-600 mb-1">{f.format}点マッチ({f.count}試合)</div>
            <div className="grid grid-cols-3 gap-2">
              <Tile label="平均得点" value={f.avgFor.toFixed(1)} />
              <Tile label="平均失点" value={f.avgAgainst.toFixed(1)} />
              <Tile label="平均点差" value={`${f.avgMargin >= 0 ? "+" : ""}${f.avgMargin.toFixed(1)}`} />
            </div>
          </div>
        ))}
        <div className="grid grid-cols-3 gap-2">
          <Tile
            label="接戦勝率"
            value={`${margin.close.winRate}%`}
            sub={`2点差以内 ${margin.close.wins}勝${margin.close.count - margin.close.wins}敗`}
          />
          <Tile
            label="デュース"
            value={margin.deuce.count > 0 ? `${margin.deuce.winRate}%` : "—"}
            sub={margin.deuce.count > 0 ? `${margin.deuce.wins}勝${margin.deuce.count - margin.deuce.wins}敗` : "まだなし"}
          />
          <Tile label="完封級の勝利" value={`${margin.shutoutWins}回`} />
        </div>
      </div>
      <div>
        <h2 className="text-sm font-semibold text-gray-400 mb-2">点差の分布</h2>
        <div className="bg-gray-900 rounded-xl p-4 space-y-1.5">
          {buckets.map((b, i) => (
            <div
              key={`${b.side}-${b.label}`}
              className={`flex items-center gap-2 text-xs ${i === 4 ? "border-t border-gray-800 pt-1.5" : ""}`}
            >
              <span className="w-24 shrink-0 text-gray-500 text-right whitespace-nowrap">
                {b.side === "win" ? "勝ち" : "負け"} {b.label}
              </span>
              <div className="flex-1 h-4 flex items-center">
                <div
                  className={`h-4 rounded-r ${b.side === "win" ? "bg-green-500" : "bg-red-500"}`}
                  style={{ width: `${(b.count / maxBucket) * 100}%`, minWidth: b.count > 0 ? "4px" : "0" }}
                />
                <span className="ml-2 text-gray-400 font-semibold">{b.count}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <Tabs
      tabs={[
        { key: "form", label: "調子", content: condition },
        {
          key: "chemistry",
          label: "相性",
          content: (
            <ChemistrySection chemistry={chemistry} incompleteCount={incompleteCount} />
          ),
        },
        { key: "margin", label: "点差", content: marginPanel },
        {
          key: "achievements",
          label: "実績",
          content: <AchievementsSection achievements={achievements} />,
        },
      ]}
    />
  );
}

export default function StatsPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-white">分析</h1>
      <Suspense fallback={<><StatsSkeleton /><ListSkeleton count={3} /></>}>
        <StatsContent />
      </Suspense>
    </div>
  );
}
