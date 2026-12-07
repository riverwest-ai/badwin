"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Match, Member } from "@/lib/types";
import { useLiff } from "@/components/LiffProvider";
import { formatDateJa, todayJstString } from "@/lib/date";
import {
  buildMatchOrderInDayMap,
  isCompletableMatch,
  isMatchIncomplete,
  isWithinCompletionWindow,
  partitionMembersForDate,
  rotateDoublesQuartet,
  sortMatchesChronological,
} from "@/lib/match-utils";
import MemberSlotPicker from "@/components/MemberSlotPicker";

type NormalizedDraft = {
  anchor: string;
  partner: string;
  opp1: string;
  opp2: string;
  myScore: number;
  oppScore: number;
};

function toNormalizedDraft(match: Match, myName: string): NormalizedDraft {
  const inTeam1 = match.team1.includes(myName);
  const inTeam2 = !inTeam1 && match.team2.includes(myName);

  if (inTeam2) {
    return {
      anchor: myName,
      partner: match.team2.find((p) => p !== myName) ?? "",
      opp1: match.team1[0] ?? "",
      opp2: match.team1[1] ?? "",
      myScore: match.score2,
      oppScore: match.score1,
    };
  }

  const anchor = match.team1[0] || myName;
  return {
    anchor,
    partner: match.team1[1] ?? "",
    opp1: match.team2[0] ?? "",
    opp2: match.team2[1] ?? "",
    myScore: match.score1,
    oppScore: match.score2,
  };
}

export default function BatchCompleteClient({
  initialMatches,
  initialMembers,
  initialMyName,
  initialDate,
  todayJst: initialTodayJst,
}: {
  initialMatches: Match[];
  initialMembers: Member[];
  initialMyName: string;
  initialDate?: string;
  todayJst?: string;
}) {
  const router = useRouter();
  const { myName: liffMyName } = useLiff();
  const effectiveMyName = liffMyName || initialMyName;
  const todayJst = initialTodayJst ?? todayJstString();

  const [localMatches, setLocalMatches] = useState<Match[]>(initialMatches);
  const [extraMembers, setExtraMembers] = useState<Member[]>([]);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [justSavedIds, setJustSavedIds] = useState<Set<string>>(new Set());

  // 補完対象となる過去1週間以内の練習日リスト（新しい順）
  const sessionDates = useMemo(() => {
    const dates = Array.from(
      new Set(
        localMatches
          .filter((m) => isWithinCompletionWindow(m.date, todayJst))
          .map((m) => m.date)
      )
    );
    return dates.sort((a, b) => b.localeCompare(a));
  }, [localMatches, todayJst]);

  // 初期表示する練習日を決定
  const defaultScope = useMemo(() => {
    if (initialDate && sessionDates.includes(initialDate)) {
      return initialDate;
    }
    const latestWithIncomplete = sessionDates.find((d) =>
      localMatches.some((m) => m.date === d && isMatchIncomplete(m))
    );
    return latestWithIncomplete ?? sessionDates[0] ?? "all";
  }, [initialDate, sessionDates, localMatches]);

  const [selectedScope, setSelectedScope] = useState<string>(defaultScope);

  const orderInDayMap = useMemo(
    () => buildMatchOrderInDayMap(localMatches),
    [localMatches]
  );

  // 表示対象の試合リスト（過去1週間以内のみ。単一日の場合は第1試合→第N試合の時系列順）
  const visibleMatches = useMemo(() => {
    if (selectedScope === "all") {
      return sortMatchesChronological(
        localMatches.filter(
          (m) =>
            isWithinCompletionWindow(m.date, todayJst) &&
            (isMatchIncomplete(m) || justSavedIds.has(m.id))
        )
      );
    }
    return sortMatchesChronological(
      localMatches.filter(
        (m) =>
          m.date === selectedScope &&
          isWithinCompletionWindow(m.date, todayJst)
      )
    );
  }, [localMatches, selectedScope, justSavedIds, todayJst]);

  const firstIncompleteId = useMemo(
    () => visibleMatches.find((m) => isMatchIncomplete(m))?.id ?? null,
    [visibleMatches]
  );

  const [manualActiveId, setManualActiveId] = useState<string | null>(null);
  const activeMatchId =
    manualActiveId && visibleMatches.some((m) => m.id === manualActiveId)
      ? manualActiveId
      : firstIncompleteId;

  // 各カードの編集ドラフト（開いた試合ごとに保持）
  const [drafts, setDrafts] = useState<
    Record<string, { anchor: string; partner: string; opp1: string; opp2: string }>
  >({});

  function getDraftForMatch(match: Match) {
    const existing = drafts[match.id];
    if (existing) return existing;
    const base = toNormalizedDraft(match, effectiveMyName);
    return {
      anchor: base.anchor,
      partner: base.partner,
      opp1: base.opp1,
      opp2: base.opp2,
    };
  }

  function setDraftForMatch(
    match: Match,
    next: { anchor?: string; partner: string; opp1: string; opp2: string }
  ) {
    const current = getDraftForMatch(match);
    setDrafts((prev) => ({
      ...prev,
      [match.id]: {
        anchor: next.anchor ?? current.anchor,
        partner: next.partner,
        opp1: next.opp1,
        opp2: next.opp2,
      },
    }));
  }

  // 直前の入力済み試合（同じ日の前の試合を最優先、なければ直近の入力済み試合）を探す
  function findReferenceMatch(target: Match): Match | null {
    const idx = visibleMatches.findIndex((m) => m.id === target.id);
    for (let i = idx - 1; i >= 0; i--) {
      const cand = visibleMatches[i];
      if (!isMatchIncomplete(cand)) return cand;
    }
    for (let i = idx + 1; i < visibleMatches.length; i++) {
      const cand = visibleMatches[i];
      if (!isMatchIncomplete(cand)) return cand;
    }
    const anyFilled = [...localMatches]
      .sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt ?? "").localeCompare(a.createdAt ?? ""))
      .find((m) => m.id !== target.id && !isMatchIncomplete(m));
    return anyFilled ?? null;
  }

  function handleCopyPrevious(match: Match) {
    setError("");
    const ref = findReferenceMatch(match);
    if (!ref) return;
    const norm = toNormalizedDraft(ref, getDraftForMatch(match).anchor);
    setDraftForMatch(match, {
      partner: norm.partner,
      opp1: norm.opp1,
      opp2: norm.opp2,
    });
  }

  function handleRotateFromPreviousOrSelf(match: Match) {
    setError("");
    const cur = getDraftForMatch(match);
    if (cur.anchor && cur.partner && cur.opp1 && cur.opp2) {
      const rotated = rotateDoublesQuartet(
        cur.anchor,
        cur.partner,
        cur.opp1,
        cur.opp2
      );
      setDraftForMatch(match, rotated);
      return;
    }
    const ref = findReferenceMatch(match);
    if (!ref) return;
    const norm = toNormalizedDraft(ref, cur.anchor);
    if (norm.partner && norm.opp1 && norm.opp2) {
      const rotated = rotateDoublesQuartet(
        cur.anchor,
        norm.partner,
        norm.opp1,
        norm.opp2
      );
      setDraftForMatch(match, rotated);
    } else {
      setDraftForMatch(match, {
        partner: norm.partner,
        opp1: norm.opp1,
        opp2: norm.opp2,
      });
    }
  }

  async function saveMatchAndAdvance(match: Match) {
    const draft = getDraftForMatch(match);
    const baseScores = toNormalizedDraft(match, effectiveMyName);
    const selected = [draft.anchor, draft.partner, draft.opp1, draft.opp2].filter(
      Boolean
    );
    if (new Set(selected).size !== selected.length) {
      setError("同じプレイヤーを重複して選択できません");
      return;
    }

    const team1 = [draft.anchor, ...(draft.partner ? [draft.partner] : [])];
    const team2 = [
      ...(draft.opp1 ? [draft.opp1] : []),
      ...(draft.opp2 ? [draft.opp2] : []),
    ];

    setSavingId(match.id);
    setError("");

    try {
      const res = await fetch("/api/matches", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: match.id,
          date: match.date,
          team1,
          team2,
          score1: baseScores.myScore,
          score2: baseScores.oppScore,
        }),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        throw new Error(errBody?.error || "");
      }

      const updatedMatch: Match = {
        ...match,
        team1,
        team2,
        score1: baseScores.myScore,
        score2: baseScores.oppScore,
      };

      const nextMatches = localMatches.map((m) =>
        m.id === match.id ? updatedMatch : m
      );
      setLocalMatches(nextMatches);
      setJustSavedIds((prev) => new Set(prev).add(match.id));

      // 次の未入力試合へ自動フォーカス
      const currentIdx = visibleMatches.findIndex((m) => m.id === match.id);
      const nextTarget =
        visibleMatches
          .slice(currentIdx + 1)
          .find((m) => m.id !== match.id && isMatchIncomplete(m)) ??
        visibleMatches
          .slice(0, currentIdx)
          .find((m) => m.id !== match.id && isMatchIncomplete(m)) ??
        null;

      setManualActiveId(nextTarget?.id ?? null);
      router.refresh();
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : null;
      setError(msg ?? "保存に失敗しました。もう一度試してください。");
    } finally {
      setSavingId(null);
    }
  }

  function skipToNext(match: Match) {
    const idx = visibleMatches.findIndex((m) => m.id === match.id);
    const candidates = [
      ...visibleMatches.slice(idx + 1),
      ...visibleMatches.slice(0, idx),
    ].filter((m) => isMatchIncomplete(m));
    if (candidates[0]) {
      setManualActiveId(candidates[0].id);
    }
  }

  const combinedMembers = useMemo(() => {
    const map = new Map<string, Member>();
    for (const m of initialMembers) map.set(m.name, m);
    for (const m of extraMembers) map.set(m.name, m);
    if (effectiveMyName && !map.has(effectiveMyName)) {
      map.set(effectiveMyName, {
        id: `__me_${effectiveMyName}`,
        name: effectiveMyName,
      });
    }
    return Array.from(map.values());
  }, [initialMembers, extraMembers, effectiveMyName]);

  const totalIncompleteWindow = useMemo(
    () => localMatches.filter((m) => isCompletableMatch(m, todayJst)).length,
    [localMatches, todayJst]
  );

  const incompleteByDate = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const m of localMatches) {
      if (isCompletableMatch(m, todayJst)) {
        counts[m.date] = (counts[m.date] ?? 0) + 1;
      }
    }
    return counts;
  }, [localMatches, todayJst]);

  // タブに出す日付（過去1週間以内の練習日のみ）
  const pillDates = sessionDates;

  const completedInView = visibleMatches.filter((m) => !isMatchIncomplete(m)).length;
  const remainingInView = visibleMatches.length - completedInView;

  if (sessionDates.length === 0) {
    return (
      <div className="text-center py-14 text-gray-400 space-y-3 bg-gray-900/60 rounded-2xl border border-gray-800 px-4">
        <div className="text-4xl">📅</div>
        <p className="font-semibold text-white">
          直近1週間の補完対象はありません
        </p>
        <p className="text-xs text-gray-500">
          覚えているうちにサッと入力できるよう、過去1週間以内の試合のみここに表示されます。
        </p>
        <div className="flex items-center justify-center gap-2 pt-1">
          <Link
            href="/matches/new"
            className="inline-block px-4 py-2.5 rounded-xl bg-green-500 text-black font-bold text-xs"
          >
            試合を記録する
          </Link>
          <Link
            href="/"
            className="inline-block px-4 py-2.5 rounded-xl bg-gray-800 border border-gray-700 text-gray-200 font-semibold text-xs"
          >
            ホームへ戻る
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* 練習日切り替えピル（過去1週間分） */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {pillDates.map((d) => {
          const rem = incompleteByDate[d] ?? 0;
          const active = selectedScope === d;
          return (
            <button
              key={d}
              type="button"
              onClick={() => {
                setSelectedScope(d);
                setManualActiveId(null);
              }}
              className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border transition-colors flex items-center gap-1.5 ${
                active
                  ? "bg-green-500 text-black border-green-400"
                  : "bg-gray-900 border-gray-800 text-gray-300 hover:border-gray-700"
              }`}
            >
              <span>{formatDateJa(d, "M/d(E)")}</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                  active
                    ? "bg-black/20 text-black"
                    : rem > 0
                    ? "bg-amber-500/20 text-amber-300"
                    : "bg-green-500/20 text-green-400"
                }`}
              >
                {rem > 0 ? `未入力 ${rem}` : "✓"}
              </span>
            </button>
          );
        })}
        {pillDates.length > 1 && totalIncompleteWindow > 0 && (
          <button
            type="button"
            onClick={() => {
              setSelectedScope("all");
              setManualActiveId(null);
            }}
            className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border transition-colors ${
              selectedScope === "all"
                ? "bg-green-500 text-black border-green-400"
                : "bg-gray-900 border-gray-800 text-gray-400 hover:border-gray-700"
            }`}
          >
            直近1週間の未入力 ({totalIncompleteWindow})
          </button>
        )}
      </div>

      {/* 進捗バー */}
      {visibleMatches.length > 0 && (
        <div className="bg-gray-900 rounded-xl px-4 py-3 border border-gray-800 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-gray-300 font-semibold">
              {selectedScope === "all"
                ? "直近1週間の未入力試合"
                : `${formatDateJa(selectedScope, "M月d日(E)")}の入力進捗`}
            </span>
            <span className="font-bold text-green-400">
              {completedInView} / {visibleMatches.length} 試合完了
            </span>
          </div>
          <div className="h-2 bg-gray-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-green-500 rounded-full transition-all duration-300"
              style={{
                width: `${Math.round(
                  (completedInView / Math.max(visibleMatches.length, 1)) * 100
                )}%`,
              }}
            />
          </div>
        </div>
      )}

      {/* 全件完了バナー */}
      {remainingInView === 0 && (
        <div className="bg-gradient-to-br from-green-900/35 to-gray-900 rounded-2xl p-5 border border-green-700/40 text-center space-y-3">
          <div className="text-3xl">🎉</div>
          <div className="font-bold text-white">
            {selectedScope === "all"
              ? "直近1週間のメンバー入力はすべて完了しています！"
              : `${formatDateJa(selectedScope, "M月d日(E)")}のメンバー入力はすべて完了です！`}
          </div>
          <p className="text-xs text-gray-400">
            ペア相性・対戦相手別の勝率にも反映されました。下のカードをタップすると再編集もできます。
          </p>
          <div className="flex items-center justify-center gap-2 pt-1 flex-wrap">
            <Link
              href="/"
              className="px-4 py-2 rounded-xl bg-green-500 hover:bg-green-400 text-black font-bold text-xs transition-colors"
            >
              ホームで戦績を見る
            </Link>
            {selectedScope !== "all" && (
              <Link
                href={`/sessions/${encodeURIComponent(selectedScope)}`}
                className="px-4 py-2 rounded-xl bg-gray-800 hover:bg-gray-700 border border-gray-700 text-gray-200 font-semibold text-xs transition-colors"
              >
                この日の参加者別勝率を見る →
              </Link>
            )}
          </div>
        </div>
      )}

      {error && (
        <div className="bg-red-500/10 border border-red-500/30 rounded-xl px-4 py-3 text-red-400 text-sm">
          {error}
        </div>
      )}

      {/* 試合カード一覧（時系列） */}
      <div className="space-y-2.5">
        {visibleMatches.map((match) => {
          const isExpanded = activeMatchId === match.id;
          const incomplete = isMatchIncomplete(match);
          const norm = toNormalizedDraft(match, effectiveMyName);
          const won = norm.myScore > norm.oppScore;
          const diff = norm.myScore - norm.oppScore;
          const gameNo = orderInDayMap[match.id] ?? 1;

          if (!isExpanded) {
            const leftLabel = [norm.anchor, norm.partner]
              .filter(Boolean)
              .join(" & ");
            const rightLabel = [norm.opp1, norm.opp2]
              .filter(Boolean)
              .join(" & ");

            return (
              <button
                key={match.id}
                type="button"
                onClick={() => setManualActiveId(match.id)}
                className={`w-full text-left rounded-xl px-4 py-3 border border-l-4 transition-colors flex items-center justify-between gap-3 ${
                  won ? "border-l-green-500" : "border-l-red-500"
                } ${
                  incomplete
                    ? "bg-gray-900 border-amber-500/30 hover:border-amber-400/50"
                    : "bg-gray-900/60 border-gray-800/80 hover:border-gray-700"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-xs">
                    {selectedScope === "all" && (
                      <span className="text-gray-500">
                        {formatDateJa(match.date, "M/d(E)")}
                      </span>
                    )}
                    <span className="text-gray-400 font-semibold">
                      第{gameNo}試合
                    </span>
                    <span
                      className={`font-bold ${
                        won ? "text-green-400" : "text-red-400"
                      }`}
                    >
                      {won ? "⭕" : "●"} {norm.myScore}-{norm.oppScore} (
                      {diff >= 0 ? `+${diff}` : diff})
                    </span>
                    {justSavedIds.has(match.id) && !incomplete && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-green-500/20 text-green-300 font-bold">
                        ✓ 保存済み
                      </span>
                    )}
                  </div>
                  <div className="text-xs mt-1 truncate">
                    {incomplete ? (
                      <span className="text-amber-300 font-semibold">
                        👤 タップしてメンバーを入力
                      </span>
                    ) : (
                      <span className="text-gray-300">
                        {leftLabel}{" "}
                        <span className="text-gray-500">vs</span> {rightLabel}
                      </span>
                    )}
                  </div>
                </div>
                <span className="text-xs text-gray-400 shrink-0">
                  {incomplete ? "入力 ▼" : "編集"}
                </span>
              </button>
            );
          }

          // 展開中のアクティブカード
          const draft = getDraftForMatch(match);
          const refMatch = findReferenceMatch(match);
          const canRotate =
            Boolean(draft.anchor && draft.partner && draft.opp1 && draft.opp2) ||
            Boolean(refMatch);
          const { todayMembers, otherMembers } = partitionMembersForDate(
            combinedMembers,
            localMatches,
            match.date,
            [draft.anchor]
          );

          return (
            <div
              key={match.id}
              id={`match-${match.id}`}
              className={`bg-gray-900 rounded-2xl p-4 border-2 shadow-lg space-y-3.5 ${
                won ? "border-green-500/50" : "border-red-500/50"
              }`}
            >
              {/* カードヘッダー */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {selectedScope === "all" && (
                    <span className="text-xs text-gray-400">
                      {formatDateJa(match.date, "M/d(E)")}
                    </span>
                  )}
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-gray-800 text-white">
                    第{gameNo}試合
                  </span>
                  <span
                    className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                      won
                        ? "bg-green-500/20 text-green-400"
                        : "bg-red-500/20 text-red-400"
                    }`}
                  >
                    {won ? "⭕ WIN" : "● LOSE"} ({diff >= 0 ? `+${diff}` : diff})
                  </span>
                </div>
                <div className="text-right">
                  <span
                    className={`text-2xl font-black ${
                      won ? "text-green-400" : "text-red-400"
                    }`}
                  >
                    {norm.myScore}
                  </span>
                  <span className="text-gray-600 mx-1">-</span>
                  <span className="text-xl font-bold text-gray-400">
                    {norm.oppScore}
                  </span>
                </div>
              </div>

              {/* 1タップ引き継ぎ・ペア組み替えショートカット */}
              {(refMatch || canRotate) && (
                <div className="flex gap-2">
                  {refMatch && (
                    <button
                      type="button"
                      onClick={() => handleCopyPrevious(match)}
                      className="flex-1 bg-gray-800 hover:bg-gray-700 border border-gray-700 text-gray-200 text-xs font-semibold py-2 px-2.5 rounded-xl transition-colors"
                    >
                      ↩︎ 前の試合と同じメンバー
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!canRotate}
                    onClick={() => handleRotateFromPreviousOrSelf(match)}
                    className="flex-1 bg-gray-800 hover:bg-gray-700 disabled:opacity-40 border border-gray-700 text-gray-200 text-xs font-semibold py-2 px-2.5 rounded-xl transition-colors"
                  >
                    🔀 ペア組み替え
                  </button>
                </div>
              )}

              {/* 3タップ・スロットピッカー */}
              <MemberSlotPicker
                myName={effectiveMyName}
                team1p1={draft.anchor}
                onChangeTeam1p1={(newAnchor) =>
                  setDraftForMatch(match, {
                    anchor: newAnchor,
                    partner: draft.partner === newAnchor ? "" : draft.partner,
                    opp1: draft.opp1 === newAnchor ? "" : draft.opp1,
                    opp2: draft.opp2 === newAnchor ? "" : draft.opp2,
                  })
                }
                allMemberOptions={combinedMembers}
                partner={draft.partner}
                opp1={draft.opp1}
                opp2={draft.opp2}
                onChangeSlots={(slots) => setDraftForMatch(match, slots)}
                todayMembers={todayMembers}
                otherMembers={otherMembers}
                onMemberAdded={(created) =>
                  setExtraMembers((prev) => [...prev, created])
                }
              />

              {/* 保存＆スキップバー */}
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={savingId !== null}
                  onClick={() => saveMatchAndAdvance(match)}
                  className="flex-1 bg-green-500 hover:bg-green-400 disabled:opacity-50 text-black font-bold py-3 rounded-xl text-sm transition-colors"
                >
                  {savingId === match.id
                    ? "保存中..."
                    : remainingInView > 1 && incomplete
                    ? "✓ 保存して次の試合へ"
                    : "✓ 保存する"}
                </button>
                {remainingInView > 1 && incomplete && (
                  <button
                    type="button"
                    onClick={() => skipToNext(match)}
                    className="px-3.5 py-3 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-400 hover:text-gray-200 text-xs font-semibold transition-colors shrink-0"
                  >
                    次へ →
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
