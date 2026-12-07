"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Match, Member } from "@/lib/types";
import { useLiff } from "@/components/LiffProvider";
import { compareMatchesDesc, todayJstString } from "@/lib/date";
import {
  isMatchIncomplete,
  isWithinCompletionWindow,
  partitionMembersForDate,
  rotateDoublesQuartet,
} from "@/lib/match-utils";
import MemberSlotPicker from "@/components/MemberSlotPicker";

type ScoreBoxProps = {
  label: string;
  accent?: boolean;
  value: string;
  onChange: (v: string) => void;
};

function ScoreBox({ label, accent = false, value, onChange }: ScoreBoxProps) {
  function adjust(delta: number) {
    const base = value === "" ? 0 : Number(value);
    if (Number.isNaN(base)) return;
    const next = Math.max(0, Math.min(99, base + delta));
    onChange(String(next));
  }

  return (
    <div className="flex-1 text-center space-y-1.5">
      <label
        className={`block text-xs font-semibold ${
          accent ? "text-green-400" : "text-gray-400"
        }`}
      >
        {label}
      </label>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => adjust(-1)}
          aria-label={`${label}のスコアを1減らす`}
          className="w-9 h-12 rounded-xl text-sm font-bold bg-gray-800 hover:bg-gray-700 border border-gray-700 text-gray-300 transition-colors shrink-0"
        >
          −
        </button>
        <input
          type="number"
          inputMode="numeric"
          pattern="[0-9]*"
          min="0"
          max="99"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={accent ? "21" : "17"}
          className="w-full min-w-0 bg-gray-800 border border-gray-700 rounded-xl px-2 py-2.5 text-white text-center text-3xl font-black focus:outline-none focus:border-green-500"
        />
        <button
          type="button"
          onClick={() => adjust(1)}
          aria-label={`${label}のスコアを1増やす`}
          className="w-9 h-12 rounded-xl text-sm font-bold bg-gray-800 hover:bg-gray-700 border border-gray-700 text-gray-300 transition-colors shrink-0"
        >
          ＋
        </button>
      </div>
    </div>
  );
}

type MatchFormProps =
  | {
      mode: "create";
      members: Member[];
      recentMatches: Match[];
      initialMyName: string;
    }
  | {
      mode: "edit";
      match: Match;
      members: Member[];
      recentMatches?: Match[];
      initialMyName: string;
    };

export default function MatchForm(props: MatchFormProps) {
  const router = useRouter();
  const { myName: liffMyName } = useLiff();
  const effectiveMyName = liffMyName || props.initialMyName;

  const isEdit = props.mode === "edit";
  const initialDate = isEdit ? props.match.date : todayJstString();

  const [date, setDate] = useState(initialDate);
  const [team1p1Override, setTeam1p1] = useState<string | null>(
    isEdit ? (props.match.team1[0] ?? effectiveMyName) : null
  );
  const team1p1 = team1p1Override ?? effectiveMyName;
  const [team1p2, setTeam1p2] = useState(
    isEdit ? (props.match.team1[1] ?? "") : ""
  );
  const [team2p1, setTeam2p1] = useState(
    isEdit ? (props.match.team2[0] ?? "") : ""
  );
  const [team2p2, setTeam2p2] = useState(
    isEdit ? (props.match.team2[1] ?? "") : ""
  );
  const [score1, setScore1] = useState(isEdit ? String(props.match.score1) : "");
  const [score2, setScore2] = useState(isEdit ? String(props.match.score2) : "");

  // 21点マッチ / 15点マッチ切り替え（ワンタップ入力用）
  const initialFormat: 15 | 21 =
    isEdit && Math.max(props.match.score1, props.match.score2) <= 17 ? 15 : 21;
  const [gameFormat, setGameFormat] = useState<15 | 21>(initialFormat);
  const [quickSide, setQuickSide] = useState<"win" | "lose">(
    isEdit && props.match.score1 < props.match.score2 ? "lose" : "win"
  );

  // 新規作成時は「スコアだけ3秒入力」できるようメンバー欄をデフォルト折りたたみ
  const [membersOpen, setMembersOpen] = useState(isEdit);
  const [extraMembers, setExtraMembers] = useState<Member[]>([]);

  const [savingMode, setSavingMode] = useState<"finish" | "continue" | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [localMatches, setLocalMatches] = useState<Match[]>(
    props.mode === "create"
      ? props.recentMatches
      : (props.recentMatches ?? [])
  );

  const combinedMembers = useMemo(() => {
    const map = new Map<string, Member>();
    for (const m of props.members) map.set(m.name, m);
    for (const m of extraMembers) map.set(m.name, m);
    if (effectiveMyName && !map.has(effectiveMyName)) {
      map.set(effectiveMyName, {
        id: `__me_${effectiveMyName}`,
        name: effectiveMyName,
      });
    }
    for (const legacy of [team1p1, team1p2, team2p1, team2p2]) {
      if (legacy && !map.has(legacy)) {
        map.set(legacy, { id: `__legacy_${legacy}`, name: legacy });
      }
    }
    return Array.from(map.values());
  }, [
    props.members,
    extraMembers,
    effectiveMyName,
    team1p1,
    team1p2,
    team2p1,
    team2p2,
  ]);

  const { todayMembers, otherMembers } = useMemo(
    () =>
      partitionMembersForDate(combinedMembers, localMatches, date, [team1p1]),
    [combinedMembers, localMatches, date, team1p1]
  );

  const sameDateMatches = useMemo(
    () => localMatches.filter((m) => m.date === date),
    [localMatches, date]
  );
  const incompleteOnDateCount = useMemo(
    () =>
      isWithinCompletionWindow(date, todayJstString())
        ? sameDateMatches.filter(isMatchIncomplete).length
        : 0,
    [sameDateMatches, date]
  );

  const hasAnyOtherPlayer = Boolean(team1p2 || team2p1 || team2p2);
  const canRotatePairs = Boolean(team1p1 && team1p2 && team2p1 && team2p2);

  function selectQuickOutcome(side: "win" | "lose", fmt: 15 | 21 = gameFormat) {
    setQuickSide(side);
    const winStr = String(fmt);
    if (side === "win") {
      // 負け状態から勝ちに切り替えた場合、相手の21点を自分の点数と入れ替えるかリセット
      if (score2 === winStr && score1 !== "" && Number(score1) < fmt) {
        setScore2(score1);
        setScore1(winStr);
      } else {
        setScore1(winStr);
        if (score2 === winStr || Number(score2) >= fmt) setScore2("");
      }
    } else {
      if (score1 === winStr && score2 !== "" && Number(score2) < fmt) {
        setScore1(score2);
        setScore2(winStr);
      } else {
        setScore2(winStr);
        if (score1 === winStr || Number(score1) >= fmt) setScore1("");
      }
    }
  }

  function handleFormatChange(fmt: 15 | 21) {
    setGameFormat(fmt);
    // すでに片方が旧フォーマットの勝利点だった場合は新しい点数に追従
    if (score1 === String(gameFormat) && (score2 === "" || Number(score2) < fmt)) {
      setScore1(String(fmt));
    } else if (
      score2 === String(gameFormat) &&
      (score1 === "" || Number(score1) < fmt)
    ) {
      setScore2(String(fmt));
    }
  }

  function handleTapLoserScore(pt: number) {
    const winStr = String(gameFormat);
    const loseStr = String(pt);
    if (quickSide === "win") {
      setScore1(winStr);
      setScore2(loseStr);
    } else {
      setScore1(loseStr);
      setScore2(winStr);
    }
  }

  function handleTapDeuce(winnerPt: number, loserPt: number) {
    if (quickSide === "win") {
      setScore1(String(winnerPt));
      setScore2(String(loserPt));
    } else {
      setScore1(String(loserPt));
      setScore2(String(winnerPt));
    }
  }

  function swapScores() {
    setScore1(score2);
    setScore2(score1);
    setQuickSide((prev) => (prev === "win" ? "lose" : "win"));
  }

  function fillFromLastMatch() {
    setError("");
    setToast("");
    if (localMatches.length === 0) {
      setError("まだ試合の記録がありません");
      return;
    }
    const sorted = [...localMatches].sort(compareMatchesDesc);
    const anchor = team1p1 || effectiveMyName;
    const withPlayers = sorted.filter(
      (m) => m.team1.length > 1 || m.team2.length > 0
    );
    const pool = withPlayers.length > 0 ? withPlayers : sorted;
    const lastForAnchor = pool.find(
      (m) => m.team1.includes(anchor) || m.team2.includes(anchor)
    );
    const target = lastForAnchor ?? pool[0];

    if (target.team1.includes(anchor) || target.team2.includes(anchor)) {
      const inTeam1 = target.team1.includes(anchor);
      const myTeam = inTeam1 ? target.team1 : target.team2;
      const oppTeam = inTeam1 ? target.team2 : target.team1;
      setTeam1p1(anchor);
      setTeam1p2(myTeam.find((p) => p !== anchor) ?? "");
      setTeam2p1(oppTeam[0] ?? "");
      setTeam2p2(oppTeam[1] ?? "");
    } else {
      setTeam1p1(target.team1[0] ?? anchor);
      setTeam1p2(target.team1[1] ?? "");
      setTeam2p1(target.team2[0] ?? "");
      setTeam2p2(target.team2[1] ?? "");
    }
  }

  function rotatePairs() {
    if (!team1p1 || !team1p2 || !team2p1 || !team2p2) return;
    setError("");
    const rotated = rotateDoublesQuartet(team1p1, team1p2, team2p1, team2p2);
    setTeam1p2(rotated.partner);
    setTeam2p1(rotated.opp1);
    setTeam2p2(rotated.opp2);
  }

  const scorePreview = useMemo(() => {
    if (score1 === "" || score2 === "") return null;
    const s1 = Number(score1);
    const s2 = Number(score2);
    if (!Number.isFinite(s1) || !Number.isFinite(s2)) return null;
    if (s1 === s2) return { type: "tie" as const, text: "同点は記録できません" };
    const diff = s1 - s2;
    return diff > 0
      ? { type: "win" as const, text: `⭕ WIN (+${diff})` }
      : { type: "lose" as const, text: `● LOSE (${diff})` };
  }, [score1, score2]);

  const loserNumbers = useMemo(
    () => Array.from({ length: gameFormat - 1 }, (_, i) => i),
    [gameFormat]
  );

  const deucePresets = useMemo(
    () =>
      gameFormat === 21
        ? [
            [22, 20],
            [23, 21],
            [24, 22],
          ]
        : [
            [16, 14],
            [17, 15],
            [18, 16],
          ],
    [gameFormat]
  );

  const activeLoserScore =
    quickSide === "win" && score1 === String(gameFormat) && score2 !== ""
      ? Number(score2)
      : quickSide === "lose" && score2 === String(gameFormat) && score1 !== ""
      ? Number(score1)
      : null;

  async function submitMatch(modeAfterSave: "finish" | "continue") {
    const selected = [team1p1, team1p2, team2p1, team2p2].filter(Boolean);
    if (!team1p1) {
      setError("プレイヤー1を選択してください");
      return;
    }
    if (new Set(selected).size !== selected.length) {
      setError("同じプレイヤーを重複して選択できません");
      return;
    }
    if (score1 === "" || score2 === "") {
      setError("スコアを入力してください");
      return;
    }
    const s1 = Number(score1);
    const s2 = Number(score2);
    if (
      !Number.isInteger(s1) ||
      !Number.isInteger(s2) ||
      s1 < 0 ||
      s2 < 0 ||
      s1 > 99 ||
      s2 > 99
    ) {
      setError("スコアは0〜99の整数で入力してください");
      return;
    }
    if (s1 === s2) {
      setError("同点のスコアは記録できません");
      return;
    }

    const team1 = [team1p1, ...(team1p2 ? [team1p2] : [])];
    const team2 = [
      ...(team2p1 ? [team2p1] : []),
      ...(team2p2 ? [team2p2] : []),
    ];

    setSavingMode(modeAfterSave);
    setError("");
    setToast("");

    try {
      const res = await fetch("/api/matches", {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          isEdit
            ? { id: props.match.id, date, team1, team2, score1: s1, score2: s2 }
            : { date, team1, team2, score1: s1, score2: s2 }
        ),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        throw new Error(errBody?.error || "");
      }

      if (isEdit) {
        router.push("/matches");
        router.refresh();
        return;
      }

      const created: Match = await res.json();
      if (modeAfterSave === "continue") {
        const gameNo = sameDateMatches.length + 1;
        setLocalMatches((prev) => [created, ...prev]);
        setScore1("");
        setScore2("");
        setToast(
          `✓ 第${gameNo}試合を記録しました（${s1} - ${s2}）`
        );
        router.refresh();
      } else {
        router.push("/");
        router.refresh();
      }
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : null;
      setError(
        msg ??
          (isEdit
            ? "更新に失敗しました。もう一度試してください。"
            : "保存に失敗しました。もう一度試してください。")
      );
    } finally {
      setSavingMode(null);
    }
  }

  async function handleDelete() {
    if (!isEdit) return;
    setDeleting(true);
    setError("");
    try {
      const res = await fetch("/api/matches", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: props.match.id }),
      });
      if (!res.ok) throw new Error();
      router.push("/matches");
      router.refresh();
    } catch {
      setError("削除に失敗しました。もう一度試してください。");
      setDeleting(false);
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submitMatch("finish");
      }}
      className="space-y-4"
    >
      {toast && (
        <div className="bg-green-500/15 border border-green-500/40 rounded-xl px-4 py-3 text-green-300 text-sm font-medium flex items-center justify-between gap-2 flex-wrap">
          <span>{toast}</span>
          {incompleteOnDateCount > 0 && (
            <Link
              href={`/matches/complete?date=${encodeURIComponent(date)}`}
              className="text-xs font-bold text-amber-300 hover:text-amber-200 underline shrink-0"
            >
              未入力メンバーをまとめて補完 ({incompleteOnDateCount}件) →
            </Link>
          )}
        </div>
      )}

      {/* コンパクト日付ヘッダー */}
      <div className="flex items-center justify-between gap-3 bg-gray-900/80 border border-gray-800 rounded-xl px-3.5 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <label
            htmlFor="match-date"
            className="text-xs font-semibold text-gray-400 shrink-0"
          >
            📅 日付
          </label>
          <input
            id="match-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="bg-gray-800 border border-gray-700 rounded-lg px-2.5 py-1.5 text-white text-xs sm:text-sm focus:outline-none focus:border-green-500"
          />
        </div>
        {!isEdit && (
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-green-500/15 text-green-400 border border-green-500/30">
              第{sameDateMatches.length + 1}試合
            </span>
          </div>
        )}
      </div>

      {/* 1. スコア最優先カード（キーボードレス3秒入力） */}
      <div className="bg-gray-900 rounded-2xl p-4 border border-gray-800 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-gray-300 uppercase tracking-wider">
              スコア
            </span>
            {scorePreview && (
              <span
                className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                  scorePreview.type === "win"
                    ? "bg-green-500/20 text-green-400"
                    : scorePreview.type === "lose"
                    ? "bg-red-500/20 text-red-400"
                    : "bg-amber-500/20 text-amber-400"
                }`}
              >
                {scorePreview.text}
              </span>
            )}
          </div>
          {/* 21点 / 15点 形式トグル */}
          <div className="inline-flex rounded-lg bg-gray-800 p-0.5 border border-gray-700">
            {([21, 15] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => handleFormatChange(fmt)}
                className={`px-2.5 py-1 rounded-md text-xs font-bold transition-colors ${
                  gameFormat === fmt
                    ? "bg-green-500 text-black"
                    : "text-gray-400 hover:text-white"
                }`}
              >
                {fmt}点
              </button>
            ))}
          </div>
        </div>

        {/* ワンタップ勝敗ボタン */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => selectQuickOutcome("win")}
            className={`py-2.5 px-3 rounded-xl font-bold text-sm border transition-all flex items-center justify-center gap-1.5 ${
              quickSide === "win"
                ? "bg-green-500/20 border-green-500 text-green-300 shadow-sm"
                : "bg-gray-800/70 border-gray-700 text-gray-400 hover:text-gray-200"
            }`}
          >
            <span>⭕</span>
            <span>勝ち（自分 {gameFormat}）</span>
          </button>
          <button
            type="button"
            onClick={() => selectQuickOutcome("lose")}
            className={`py-2.5 px-3 rounded-xl font-bold text-sm border transition-all flex items-center justify-center gap-1.5 ${
              quickSide === "lose"
                ? "bg-red-500/20 border-red-500 text-red-300 shadow-sm"
                : "bg-gray-800/70 border-gray-700 text-gray-400 hover:text-gray-200"
            }`}
          >
            <span>●</span>
            <span>負け（相手 {gameFormat}）</span>
          </button>
        </div>

        {/* 敗者側スコア1タップ選択パッド */}
        <div className="bg-gray-950/60 rounded-xl p-2.5 border border-gray-800/80 space-y-2">
          <div className="text-[11px] text-gray-400 flex items-center justify-between">
            <span>
              {quickSide === "win"
                ? "相手の点数をタップするだけで入力完了"
                : "自分の点数をタップするだけで入力完了"}
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {loserNumbers.map((pt) => {
              const selected = activeLoserScore === pt;
              return (
                <button
                  key={pt}
                  type="button"
                  onClick={() => handleTapLoserScore(pt)}
                  className={`py-2 rounded-lg text-sm font-bold border transition-all active:scale-95 ${
                    selected
                      ? quickSide === "win"
                        ? "bg-green-500 text-black border-green-400"
                        : "bg-red-500 text-white border-red-400"
                      : "bg-gray-800/90 hover:bg-gray-700 border-gray-700/80 text-gray-200"
                  }`}
                >
                  {pt}
                </button>
              );
            })}
          </div>
          {/* デュース1タップ */}
          <div className="flex items-center gap-1.5 pt-0.5">
            <span className="text-[10px] text-gray-500 shrink-0">デュース:</span>
            {deucePresets.map(([w, l]) => {
              const label = quickSide === "win" ? `${w}-${l}` : `${l}-${w}`;
              const isSelected =
                quickSide === "win"
                  ? score1 === String(w) && score2 === String(l)
                  : score1 === String(l) && score2 === String(w);
              return (
                <button
                  key={`${w}-${l}`}
                  type="button"
                  onClick={() => handleTapDeuce(w, l)}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                    isSelected
                      ? "bg-amber-500/25 border-amber-400 text-amber-300"
                      : "bg-gray-800/70 hover:bg-gray-700 border-gray-700 text-gray-300"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 直接入力・微調整ボックス */}
        <div className="flex items-end gap-2">
          <ScoreBox
            label={team1p1 === effectiveMyName ? "あなたのチーム" : "チーム1"}
            accent
            value={score1}
            onChange={setScore1}
          />
          <button
            type="button"
            onClick={swapScores}
            title="スコアを入れ替える"
            aria-label="スコアを入れ替える"
            className="mb-1 px-2.5 h-12 rounded-xl bg-gray-800 hover:bg-gray-700 border border-gray-700 text-gray-400 hover:text-white text-sm font-bold transition-colors shrink-0"
          >
            ⇄
          </button>
          <ScoreBox
            label={team1p1 === effectiveMyName ? "相手チーム" : "チーム2"}
            value={score2}
            onChange={setScore2}
          />
        </div>
      </div>

      {/* 2. メンバー欄（任意・新規時はコンパクト折りたたみ） */}
      <div className="bg-gray-900 rounded-2xl border border-gray-800 overflow-hidden">
        <div className="px-4 py-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setMembersOpen((v) => !v)}
            className="flex-1 min-w-0 text-left flex items-center gap-2"
          >
            <span className="text-sm">👥</span>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-semibold text-white truncate">
                {hasAnyOtherPlayer
                  ? `${team1p1}${team1p2 ? ` & ${team1p2}` : ""} vs ${
                      [team2p1, team2p2].filter(Boolean).join(" & ") || "相手未選択"
                    }`
                  : "メンバー未指定（あとでまとめて入力OK）"}
              </div>
              {!hasAnyOtherPlayer && !membersOpen && (
                <div className="text-[11px] text-gray-500">
                  試合中はスコアだけ記録し、休憩・帰宅時に一括補完できます
                </div>
              )}
            </div>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            {!hasAnyOtherPlayer && !isEdit && localMatches.length > 0 && (
              <button
                type="button"
                onClick={fillFromLastMatch}
                className="px-2.5 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 border border-gray-700 text-gray-200 text-xs font-semibold"
              >
                ↩︎ 前回と同じ
              </button>
            )}
            {canRotatePairs && (
              <button
                type="button"
                onClick={rotatePairs}
                title="4人のペア組み合わせをローテーション"
                className="px-2.5 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 border border-gray-700 text-gray-200 text-xs font-semibold"
              >
                🔀 ペア替
              </button>
            )}
            {hasAnyOtherPlayer && !membersOpen && (
              <button
                type="button"
                onClick={() => {
                  setTeam1p2("");
                  setTeam2p1("");
                  setTeam2p2("");
                }}
                title="メンバー選択をクリア"
                className="px-2 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-400 hover:text-white text-xs"
              >
                ✕
              </button>
            )}
            <button
              type="button"
              onClick={() => setMembersOpen((v) => !v)}
              className="px-2.5 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 text-xs font-semibold text-green-400"
            >
              {membersOpen ? "閉じる ▲" : "選ぶ ▼"}
            </button>
          </div>
        </div>

        {membersOpen && (
          <div className="px-4 pb-4 pt-1 border-t border-gray-800/80 space-y-3">
            <div className="flex gap-2">
              {localMatches.length > 0 && (
                <button
                  type="button"
                  onClick={fillFromLastMatch}
                  className="flex-1 bg-gray-800 hover:bg-gray-700 border border-gray-700 text-gray-200 text-xs font-semibold py-2 px-3 rounded-lg transition-colors"
                >
                  ↩︎ 前回と同じメンバー
                </button>
              )}
              <button
                type="button"
                onClick={rotatePairs}
                disabled={!canRotatePairs}
                className="flex-1 bg-gray-800 hover:bg-gray-700 disabled:opacity-40 border border-gray-700 text-gray-200 text-xs font-semibold py-2 px-3 rounded-lg transition-colors"
              >
                🔀 ペア組み替え
              </button>
            </div>

            <MemberSlotPicker
              myName={effectiveMyName}
              team1p1={team1p1}
              onChangeTeam1p1={setTeam1p1}
              allMemberOptions={combinedMembers}
              partner={team1p2}
              opp1={team2p1}
              opp2={team2p2}
              onChangeSlots={({ partner, opp1, opp2 }) => {
                setTeam1p2(partner);
                setTeam2p1(opp1);
                setTeam2p2(opp2);
              }}
              todayMembers={todayMembers}
              otherMembers={otherMembers}
              onMemberAdded={(created) =>
                setExtraMembers((prev) => [...prev, created])
              }
            />
          </div>
        )}
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-3 text-red-400 text-sm">
          {error}
        </div>
      )}

      {/* 3. 保存アクション */}
      <div className="space-y-2.5">
        <button
          type="submit"
          disabled={savingMode !== null || deleting}
          className="w-full bg-green-500 hover:bg-green-400 disabled:opacity-50 text-black font-bold py-4 rounded-xl transition-colors text-lg shadow-lg shadow-green-950/40"
        >
          {savingMode === "finish"
            ? isEdit
              ? "更新中..."
              : "保存中..."
            : isEdit
            ? "更新する"
            : "記録する"}
        </button>

        {!isEdit && (
          <button
            type="button"
            disabled={savingMode !== null}
            onClick={() => submitMatch("continue")}
            className="w-full bg-gray-800 hover:bg-gray-700 disabled:opacity-50 border border-green-700/40 text-green-400 font-bold py-3.5 rounded-xl transition-colors text-sm"
          >
            {savingMode === "continue"
              ? "保存中..."
              : hasAnyOtherPlayer
              ? "＋ 保存して続けて記録（メンバー維持）"
              : "＋ 保存して続けて次のスコアも記録"}
          </button>
        )}

        {!isEdit && incompleteOnDateCount > 0 && (
          <Link
            href={`/matches/complete?date=${encodeURIComponent(date)}`}
            className="block w-full text-center py-2.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-300 text-xs font-semibold transition-colors"
          >
            👤 この日の未入力メンバーをまとめて補完する（{incompleteOnDateCount}試合） →
          </Link>
        )}

        {isEdit && (
          <div className="pt-2">
            {confirmDelete ? (
              <div className="flex items-center justify-between bg-red-950/30 border border-red-800/40 rounded-xl px-4 py-3">
                <span className="text-xs text-red-300">
                  この試合を削除しますか？
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleDelete}
                    disabled={deleting}
                    className="px-3 py-1.5 bg-red-500 hover:bg-red-400 disabled:opacity-50 text-white text-xs font-bold rounded-lg"
                  >
                    {deleting ? "削除中..." : "削除する"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    disabled={deleting}
                    className="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-gray-300 text-xs rounded-lg"
                  >
                    キャンセル
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="w-full py-2.5 text-xs text-gray-500 hover:text-red-400 transition-colors"
              >
                この試合を削除する
              </button>
            )}
          </div>
        )}
      </div>
    </form>
  );
}
