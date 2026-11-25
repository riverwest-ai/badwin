"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Match, Member } from "@/lib/types";
import { useLiff } from "@/components/LiffProvider";
import { compareMatchesDesc, todayJstString } from "@/lib/date";

type PlayerSelectProps = {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: Member[];
  exclude?: string[];
  required?: boolean;
};

function PlayerSelect({
  label,
  value,
  onChange,
  options,
  exclude = [],
  required = false,
}: PlayerSelectProps) {
  const excludedSet = new Set(exclude.filter(Boolean));
  const filtered = options.filter((m) => m.name === value || !excludedSet.has(m.name));
  // 過去試合に削除済みメンバーが含まれている場合でも名前が消えないよう選択肢を補完
  const hasCurrent = !value || filtered.some((m) => m.name === value);
  const finalOptions = hasCurrent
    ? filtered
    : [{ id: `__legacy_${value}`, name: value }, ...filtered];

  return (
    <div className="flex-1 min-w-0">
      <label className="block text-xs text-gray-500 mb-1">{label}</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 text-white text-sm focus:outline-none focus:border-green-500"
      >
        {!required && <option value="">選択なし</option>}
        {finalOptions.map((m) => (
          <option key={m.id} value={m.name}>
            {m.name}
          </option>
        ))}
      </select>
    </div>
  );
}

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
    <div className="flex-1 text-center space-y-2">
      <label className={`block text-xs font-medium ${accent ? "text-green-400" : "text-gray-400"}`}>
        {label}
      </label>
      <input
        type="number"
        inputMode="numeric"
        pattern="[0-9]*"
        min="0"
        max="99"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={accent ? "21" : "15"}
        className="w-full bg-gray-800 border border-gray-700 rounded-xl px-3 py-3 text-white text-center text-3xl font-black focus:outline-none focus:border-green-500"
      />
      <div className="grid grid-cols-4 gap-1">
        <button
          type="button"
          onClick={() => onChange("21")}
          className={`py-1.5 rounded-lg text-xs font-bold border transition-colors ${
            value === "21"
              ? "bg-green-500/20 border-green-500/50 text-green-400"
              : "bg-gray-800 hover:bg-gray-700 border-gray-700 text-gray-300"
          }`}
        >
          21
        </button>
        <button
          type="button"
          onClick={() => onChange("15")}
          className={`py-1.5 rounded-lg text-xs font-bold border transition-colors ${
            value === "15"
              ? "bg-green-500/20 border-green-500/50 text-green-400"
              : "bg-gray-800 hover:bg-gray-700 border-gray-700 text-gray-300"
          }`}
        >
          15
        </button>
        <button
          type="button"
          onClick={() => adjust(-1)}
          aria-label={`${label}のスコアを1減らす`}
          className="py-1.5 rounded-lg text-xs font-bold bg-gray-800 hover:bg-gray-700 border border-gray-700 text-gray-400 transition-colors"
        >
          -1
        </button>
        <button
          type="button"
          onClick={() => adjust(1)}
          aria-label={`${label}のスコアを1増やす`}
          className="py-1.5 rounded-lg text-xs font-bold bg-gray-800 hover:bg-gray-700 border border-gray-700 text-gray-400 transition-colors"
        >
          +1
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
  const [team1p2, setTeam1p2] = useState(isEdit ? (props.match.team1[1] ?? "") : "");
  const [team2p1, setTeam2p1] = useState(isEdit ? (props.match.team2[0] ?? "") : "");
  const [team2p2, setTeam2p2] = useState(isEdit ? (props.match.team2[1] ?? "") : "");
  const [score1, setScore1] = useState(isEdit ? String(props.match.score1) : "");
  const [score2, setScore2] = useState(isEdit ? String(props.match.score2) : "");

  const [savingMode, setSavingMode] = useState<"finish" | "continue" | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [localMatches, setLocalMatches] = useState<Match[]>(
    props.mode === "create" ? props.recentMatches : []
  );

  const allMemberOptions = useMemo(() => {
    const exists = props.members.some((m) => m.name === effectiveMyName);
    return exists
      ? props.members
      : [{ id: `__me_${effectiveMyName}`, name: effectiveMyName }, ...props.members];
  }, [props.members, effectiveMyName]);

  const canRotatePairs = Boolean(team1p1 && team1p2 && team2p1 && team2p2);

  function fillFromLastMatch() {
    setError("");
    setToast("");
    if (localMatches.length === 0) {
      setError("まだ試合の記録がありません");
      return;
    }
    const sorted = [...localMatches].sort(compareMatchesDesc);
    const anchor = team1p1 || effectiveMyName;
    const lastForAnchor = sorted.find(
      (m) => m.team1.includes(anchor) || m.team2.includes(anchor)
    );
    const target = lastForAnchor ?? sorted[0];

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

  // 同じ4人で全3通りのダブルス組み合わせを順番にローテーションする
  function rotatePairs() {
    if (!team1p1 || !team1p2 || !team2p1 || !team2p2) return;
    setError("");
    const others = [team1p2, team2p1, team2p2].sort((a, b) => a.localeCompare(b, "ja"));
    const currentIdx = others.indexOf(team1p2);
    const nextIdx = (currentIdx + 1) % 3;
    const nextPartner = others[nextIdx];
    const nextOpponents = others.filter((_, idx) => idx !== nextIdx);
    setTeam1p2(nextPartner);
    setTeam2p1(nextOpponents[0]);
    setTeam2p2(nextOpponents[1]);
  }

  function swapScores() {
    setScore1(score2);
    setScore2(score1);
  }

  const scorePreview = useMemo(() => {
    if (score1 === "" || score2 === "") return null;
    const s1 = Number(score1);
    const s2 = Number(score2);
    if (!Number.isFinite(s1) || !Number.isFinite(s2)) return null;
    if (s1 === s2) return { type: "tie" as const, text: "同点は記録できません" };
    const diff = s1 - s2;
    return diff > 0
      ? { type: "win" as const, text: `WIN (+${diff})` }
      : { type: "lose" as const, text: `LOSE (${diff})` };
  }, [score1, score2]);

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
    if (!Number.isInteger(s1) || !Number.isInteger(s2) || s1 < 0 || s2 < 0 || s1 > 99 || s2 > 99) {
      setError("スコアは0〜99の整数で入力してください");
      return;
    }
    if (s1 === s2) {
      setError("同点のスコアは記録できません");
      return;
    }

    const team1 = [team1p1, ...(team1p2 ? [team1p2] : [])];
    const team2 = [...(team2p1 ? [team2p1] : []), ...(team2p2 ? [team2p2] : [])];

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
        setLocalMatches((prev) => [created, ...prev]);
        setScore1("");
        setScore2("");
        setToast(`✓ 記録しました（${s1} - ${s2}）— 続けて次の試合を入力できます`);
        router.refresh();
      } else {
        router.push("/");
        router.refresh();
      }
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : null;
      setError(
        msg ?? (isEdit ? "更新に失敗しました。もう一度試してください。" : "保存に失敗しました。もう一度試してください。")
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
      className="space-y-5"
    >
      {toast && (
        <div className="bg-green-500/15 border border-green-500/40 rounded-xl px-4 py-3 text-green-300 text-sm font-medium">
          {toast}
        </div>
      )}

      {/* 日付 */}
      <div>
        <label className="block text-sm font-medium text-gray-400 mb-1">日付</label>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 text-white text-sm focus:outline-none focus:border-green-500"
        />
      </div>

      {/* クイック編成バー */}
      <div className="flex gap-2">
        {!isEdit && (
          <button
            type="button"
            onClick={fillFromLastMatch}
            disabled={localMatches.length === 0}
            className="flex-1 bg-gray-800 hover:bg-gray-700 disabled:opacity-40 border border-gray-700 text-gray-200 text-xs sm:text-sm font-semibold py-2.5 px-3 rounded-lg transition-colors"
          >
            ↩︎ 前回と同じメンバー
          </button>
        )}
        <button
          type="button"
          onClick={rotatePairs}
          disabled={!canRotatePairs}
          title="4人揃っているときにペアの組み合わせをローテーションします"
          className="flex-1 bg-gray-800 hover:bg-gray-700 disabled:opacity-40 border border-gray-700 text-gray-200 text-xs sm:text-sm font-semibold py-2.5 px-3 rounded-lg transition-colors"
        >
          🔀 ペア組み替え
        </button>
      </div>

      {/* チーム1 */}
      <div className="bg-gray-900 rounded-xl p-4 border border-green-800/40">
        <div className="text-xs font-semibold text-green-400 uppercase tracking-wider mb-3">
          {team1p1 === effectiveMyName ? "あなたのチーム" : "チーム1"}
        </div>
        <div className="flex gap-3">
          <PlayerSelect
            label={team1p1 === effectiveMyName ? "プレイヤー1（あなた）" : "プレイヤー1"}
            value={team1p1}
            onChange={setTeam1p1}
            options={allMemberOptions}
            exclude={[team1p2, team2p1, team2p2]}
            required
          />
          <PlayerSelect
            label="パートナー（任意）"
            value={team1p2}
            onChange={setTeam1p2}
            options={allMemberOptions}
            exclude={[team1p1, team2p1, team2p2]}
          />
        </div>
      </div>

      {/* vs */}
      <div className="text-center text-gray-600 font-bold text-xs tracking-widest">VS</div>

      {/* チーム2 */}
      <div className="bg-gray-900 rounded-xl p-4 border border-gray-800">
        <div className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">
          {team1p1 === effectiveMyName ? "相手チーム" : "チーム2"}
        </div>
        <div className="flex gap-3">
          <PlayerSelect
            label="相手1（任意）"
            value={team2p1}
            onChange={setTeam2p1}
            options={allMemberOptions}
            exclude={[team1p1, team1p2, team2p2]}
          />
          <PlayerSelect
            label="相手2（任意）"
            value={team2p2}
            onChange={setTeam2p2}
            options={allMemberOptions}
            exclude={[team1p1, team1p2, team2p1]}
          />
        </div>
      </div>

      {/* スコア */}
      <div className="bg-gray-900 rounded-xl p-4 border border-gray-800">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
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
        <div className="flex items-start gap-2 sm:gap-3">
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
            className="mt-8 px-2 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 border border-gray-700 text-gray-400 hover:text-white text-sm font-bold transition-colors shrink-0"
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

      {error && (
        <div className="bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-3 text-red-400 text-sm">
          {error}
        </div>
      )}

      <div className="space-y-2.5">
        <button
          type="submit"
          disabled={savingMode !== null || deleting}
          className="w-full bg-green-500 hover:bg-green-400 disabled:opacity-50 text-black font-bold py-4 rounded-xl transition-colors text-lg"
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
            {savingMode === "continue" ? "保存中..." : "＋ 保存して続けて記録（メンバー維持）"}
          </button>
        )}

        {isEdit && (
          <div className="pt-2">
            {confirmDelete ? (
              <div className="flex items-center justify-between bg-red-950/30 border border-red-800/40 rounded-xl px-4 py-3">
                <span className="text-xs text-red-300">この試合を削除しますか？</span>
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
