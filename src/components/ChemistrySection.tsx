"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ChemistryEntry, ChemistryStats } from "@/lib/stats";

type TabKey = "partner" | "oppIndividual" | "oppPair";
type SortKey = "best" | "tough" | "most";

function HighlightCard({
  badge,
  title,
  sub,
  rate,
  tone,
}: {
  badge: string;
  title: string;
  sub: string;
  rate: number;
  tone: "green" | "emerald" | "rose";
}) {
  const toneStyles = {
    green: "from-green-950/50 to-gray-900 border-green-700/40 text-green-400",
    emerald: "from-sky-950/50 to-gray-900 border-sky-700/40 text-sky-400",
    rose: "from-rose-950/50 to-gray-900 border-rose-800/40 text-rose-400",
  }[tone];

  return (
    <div
      className={`bg-gradient-to-br ${toneStyles} rounded-xl p-3 border flex flex-col justify-between min-w-0`}
    >
      <div className="text-[11px] font-bold opacity-90 truncate">{badge}</div>
      <div className="mt-1.5 min-w-0">
        <div className="text-sm font-bold text-white truncate">{title}</div>
        <div className="flex items-baseline justify-between gap-1 mt-0.5">
          <span className="text-lg font-black leading-tight">{rate}%</span>
          <span className="text-[10px] text-gray-400 truncate">{sub}</span>
        </div>
      </div>
    </div>
  );
}

function EntryRow({
  entry,
  prefix,
  crossLabel,
  crossRate,
}: {
  entry: ChemistryEntry;
  prefix?: string;
  crossLabel?: string;
  crossRate?: number | null;
}) {
  const marginStr =
    entry.avgMargin > 0
      ? `+${entry.avgMargin.toFixed(1)}`
      : entry.avgMargin.toFixed(1);

  const rateColor =
    entry.winRate >= 60
      ? "text-green-400"
      : entry.winRate >= 45
      ? "text-yellow-400"
      : "text-red-400";

  const barColor =
    entry.winRate >= 60
      ? "bg-green-500"
      : entry.winRate >= 45
      ? "bg-yellow-500"
      : "bg-red-500";

  return (
    <div className="px-4 py-3 flex items-center justify-between gap-3">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-semibold text-white text-sm truncate">
            {prefix ? `${prefix}${entry.name}` : entry.name}
          </span>
          {/* 直近最大5試合の○● */}
          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold">
            {entry.recent.map((w, idx) => (
              <span
                key={idx}
                className={w ? "text-green-400" : "text-red-400"}
              >
                {w ? "○" : "●"}
              </span>
            ))}
          </span>
        </div>
        <div className="flex items-center gap-2 text-[11px] text-gray-500 mt-0.5 flex-wrap">
          <span>
            {entry.total}試合 ({entry.wins}勝{entry.losses}敗)
          </span>
          <span>·</span>
          <span
            className={
              entry.avgMargin >= 0 ? "text-gray-400" : "text-red-400/80"
            }
          >
            平均点差 {marginStr}
          </span>
          {crossLabel && crossRate != null && (
            <>
              <span>·</span>
              <span className="px-1.5 py-0.5 rounded bg-gray-800 text-gray-300 text-[10px]">
                {crossLabel} {crossRate}%
              </span>
            </>
          )}
        </div>
      </div>

      <div className="text-right shrink-0 w-20">
        <div className={`text-base font-black ${rateColor}`}>
          {entry.winRate}%
        </div>
        <div className="w-full h-1.5 bg-gray-800 rounded-full mt-1 overflow-hidden">
          <div
            className={`h-full rounded-full ${barColor}`}
            style={{ width: `${entry.winRate}%` }}
          />
        </div>
      </div>
    </div>
  );
}

export default function ChemistrySection({
  chemistry,
  mode = "full",
  incompleteCount = 0,
}: {
  chemistry: ChemistryStats;
  mode?: "full" | "compact";
  incompleteCount?: number;
}) {
  const defaultTab: TabKey =
    chemistry.partners.length > 0
      ? "partner"
      : chemistry.opponentsIndividual.length > 0
      ? "oppIndividual"
      : "oppPair";

  const [tab, setTab] = useState<TabKey>(defaultTab);
  const [sortBy, setSortBy] = useState<SortKey>("best");

  const hasAnyData =
    chemistry.partners.length > 0 ||
    chemistry.opponentsIndividual.length > 0 ||
    chemistry.opponentPairs.length > 0;

  const activeEntries = useMemo(() => {
    const raw =
      tab === "partner"
        ? chemistry.partners
        : tab === "oppIndividual"
        ? chemistry.opponentsIndividual
        : chemistry.opponentPairs;

    const sorted = [...raw];
    if (sortBy === "best") {
      sorted.sort(
        (a, b) =>
          b.winRate - a.winRate ||
          b.avgMargin - a.avgMargin ||
          b.total - a.total
      );
    } else if (sortBy === "tough") {
      sorted.sort(
        (a, b) =>
          a.winRate - b.winRate ||
          a.avgMargin - b.avgMargin ||
          b.total - a.total
      );
    } else {
      sorted.sort(
        (a, b) =>
          b.total - a.total ||
          b.winRate - a.winRate ||
          b.avgMargin - a.avgMargin
      );
    }
    return sorted;
  }, [tab, sortBy, chemistry]);

  if (!hasAnyData) {
    return (
      <div
        id="chemistry"
        className="bg-gray-900 rounded-2xl p-5 border border-gray-800 space-y-2.5"
      >
        <div className="text-sm font-bold text-white flex items-center gap-1.5">
          <span>🤝</span>
          <span>相性分析（ペア・対戦相手）</span>
        </div>
        <p className="text-xs text-gray-400">
          試合にパートナーや対戦相手を入力すると、「ベスト相棒」「得意な相手」「ライバル（天敵）」などの相性データが表示されます。
        </p>
        {incompleteCount > 0 && (
          <Link
            href="/matches/complete"
            className="inline-block text-xs font-bold text-amber-300 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 rounded-xl px-3.5 py-2 transition-colors"
          >
            👤 直近1週間の未入力試合（{incompleteCount}件）にメンバーを入れる →
          </Link>
        )}
      </div>
    );
  }

  const displayedEntries =
    mode === "compact" ? activeEntries.slice(0, 4) : activeEntries;
  const hasMore = mode === "compact" && activeEntries.length > 4;

  const highlights = [
    chemistry.bestPartner && {
      key: "partner",
      badge: "🤝 ベスト相棒",
      title: chemistry.bestPartner.name,
      sub: `${chemistry.bestPartner.wins}勝${chemistry.bestPartner.losses}敗`,
      rate: chemistry.bestPartner.winRate,
      tone: "green" as const,
    },
    chemistry.bestOpponent && {
      key: "bestOpp",
      badge: "🔥 相性◎の相手",
      title: `vs ${chemistry.bestOpponent.name}`,
      sub: `${chemistry.bestOpponent.wins}勝${chemistry.bestOpponent.losses}敗`,
      rate: chemistry.bestOpponent.winRate,
      tone: "emerald" as const,
    },
    chemistry.rivalOpponent && {
      key: "rival",
      badge: "⚡ ライバル・天敵",
      title: `vs ${chemistry.rivalOpponent.name}`,
      sub: `${chemistry.rivalOpponent.wins}勝${chemistry.rivalOpponent.losses}敗`,
      rate: chemistry.rivalOpponent.winRate,
      tone: "rose" as const,
    },
  ].filter((x): x is NonNullable<typeof x> => Boolean(x));

  return (
    <div id="chemistry" className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider">
          🤝 相性・対戦分析
        </h2>
        {mode === "compact" ? (
          <Link
            href="/stats#chemistry"
            className="text-xs text-green-400 hover:text-green-300"
          >
            すべて見る →
          </Link>
        ) : (
          chemistry.minGamesForHighlight >= 2 && (
            <span className="text-[11px] text-gray-500">
              ハイライトは2試合以上から選出
            </span>
          )
        )}
      </div>

      {/* ハイライト3枠 */}
      {highlights.length > 0 && (
        <div
          className={`grid gap-2 ${
            highlights.length === 1
              ? "grid-cols-1"
              : highlights.length === 2
              ? "grid-cols-2"
              : "grid-cols-3"
          }`}
        >
          {highlights.map((h) => (
            <HighlightCard
              key={h.key}
              badge={h.badge}
              title={h.title}
              sub={h.sub}
              rate={h.rate}
              tone={h.tone}
            />
          ))}
        </div>
      )}

      {/* タブ＆リスト */}
      <div className="bg-gray-900 rounded-2xl border border-gray-800 overflow-hidden">
        <div className="p-2 border-b border-gray-800 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex gap-1 bg-gray-950/70 p-1 rounded-xl flex-1 min-w-[240px]">
            <button
              type="button"
              onClick={() => setTab("partner")}
              className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                tab === "partner"
                  ? "bg-green-500 text-black"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              🤝 ペア ({chemistry.partners.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("oppIndividual")}
              className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                tab === "oppIndividual"
                  ? "bg-green-500 text-black"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              🎯 相手個人 ({chemistry.opponentsIndividual.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("oppPair")}
              className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                tab === "oppPair"
                  ? "bg-green-500 text-black"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              ⚔️ 相手ペア ({chemistry.opponentPairs.length})
            </button>
          </div>

          {mode === "full" && activeEntries.length > 1 && (
            <div className="flex gap-1 text-[11px]">
              {(
                [
                  ["best", "相性◎順"],
                  ["tough", "手強い順"],
                  ["most", "試合数順"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSortBy(key)}
                  className={`px-2 py-1 rounded-lg font-semibold border transition-colors ${
                    sortBy === key
                      ? "bg-gray-800 border-gray-600 text-white"
                      : "border-transparent text-gray-500 hover:text-gray-300"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        {displayedEntries.length === 0 ? (
          <div className="px-4 py-8 text-center text-xs text-gray-500">
            このカテゴリの記録がまだありません
          </div>
        ) : (
          <div className="divide-y divide-gray-800">
            {displayedEntries.map((entry) => (
              <EntryRow
                key={entry.name}
                entry={entry}
                prefix={tab === "partner" ? "& " : "vs "}
                crossLabel={
                  tab === "partner"
                    ? "敵時"
                    : tab === "oppIndividual"
                    ? "味方時"
                    : undefined
                }
                crossRate={
                  tab === "partner"
                    ? entry.asOpponentWinRate
                    : tab === "oppIndividual"
                    ? entry.asPartnerWinRate
                    : null
                }
              />
            ))}
          </div>
        )}

        {hasMore && (
          <Link
            href="/stats#chemistry"
            className="block text-center py-2.5 text-xs font-semibold text-green-400 hover:text-green-300 bg-gray-950/40 border-t border-gray-800 transition-colors"
          >
            残り {activeEntries.length - 4}件も含めて相性を詳しく見る →
          </Link>
        )}
      </div>
    </div>
  );
}
