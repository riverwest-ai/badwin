"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { searchByName } from "@/lib/member-search";
import { ChemistryEntry, ChemistryStats } from "@/lib/stats";

type TabKey = "partner" | "oppIndividual" | "oppPair";
type SortKey = "best" | "tough" | "most";

function EntryRow({
  entry,
  crossLabel,
  crossRate,
}: {
  entry: ChemistryEntry;
  crossLabel?: string;
  crossRate?: number | null;
}) {
  return (
    <div className="px-4 py-3 flex items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="text-sm font-semibold text-white truncate">{entry.name}</div>
        <div className="text-xs text-gray-500 mt-0.5">
          {entry.wins}勝{entry.losses}敗 · 平均点差 {entry.avgMargin > 0 ? "+" : ""}
          {entry.avgMargin.toFixed(1)}
          {crossLabel && crossRate != null && ` · ${crossLabel} ${crossRate}%`}
        </div>
      </div>
      <div className="text-lg font-bold tabular-nums shrink-0">{entry.winRate}%</div>
    </div>
  );
}

export default function ChemistrySection({
  chemistry,
  incompleteCount = 0,
}: {
  chemistry: ChemistryStats;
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
  const [query, setQuery] = useState("");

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
    return searchByName(sorted, query);
  }, [tab, sortBy, chemistry, query]);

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

  const highlights = [
    { label: "ベスト相棒", entry: chemistry.bestPartner },
    { label: "得意な相手", entry: chemistry.bestOpponent },
    { label: "ライバル", entry: chemistry.rivalOpponent },
  ].filter((h) => h.entry !== null);

  const tabs: [TabKey, string][] = [
    ["partner", "ペア"],
    ["oppIndividual", "相手"],
    ["oppPair", "相手ペア"],
  ];

  return (
    <div className="space-y-4">
      {highlights.length > 0 && (
        <div className="flex bg-gray-900 rounded-xl py-3">
          {highlights.map(({ label, entry }) => (
            <div key={label} className="flex-1 min-w-0 px-2 text-center">
              <div className="text-xs text-gray-500">{label}</div>
              <div className="text-sm font-bold text-white truncate mt-1">{entry!.name}</div>
              <div className="text-xs text-gray-400 mt-0.5">{entry!.winRate}%</div>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between gap-2">
        <div className="flex gap-1">
          {tabs.map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={tab === key}
              onClick={() => setTab(key)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                tab === key
                  ? "bg-gray-700 text-white"
                  : "text-gray-500 hover:text-gray-300"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <select
          aria-label="並び順"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortKey)}
          className="bg-transparent text-xs text-gray-400 py-1.5 focus:outline-none focus:text-white"
        >
          <option value="best" className="bg-gray-900">勝率が高い順</option>
          <option value="tough" className="bg-gray-900">勝率が低い順</option>
          <option value="most" className="bg-gray-900">試合数順</option>
        </select>
      </div>

      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="名前で検索"
        aria-label="名前で検索"
        className="w-full bg-gray-900 border border-gray-800 rounded-xl px-4 py-2 text-base text-white placeholder:text-sm placeholder:text-gray-500 focus:outline-none focus:border-green-500"
      />

      <div className="bg-gray-900 rounded-xl divide-y divide-gray-800">
        {activeEntries.length === 0 ? (
          <div className="px-4 py-8 text-center text-xs text-gray-500">
            {query.trim() ? "見つかりませんでした" : "まだ記録がありません"}
          </div>
        ) : (
          activeEntries.map((entry) => (
            <EntryRow
              key={entry.name}
              entry={entry}
              crossLabel={tab === "partner" ? "対戦時" : "ペア時"}
              crossRate={
                tab === "partner"
                  ? entry.asOpponentWinRate
                  : tab === "oppIndividual"
                  ? entry.asPartnerWinRate
                  : null
              }
            />
          ))
        )}
      </div>
    </div>
  );
}
