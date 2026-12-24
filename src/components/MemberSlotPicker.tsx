"use client";

import { useState } from "react";
import { Member } from "@/lib/types";
import { normalizeName, searchByName } from "@/lib/member-search";

// 検索していない時に「よく出るメンバー」として並べる人数
const OTHER_LIMIT = 8;

type SlotKey = "partner" | "opp1" | "opp2";

type MemberSlotPickerProps = {
  myName: string;
  team1p1: string;
  onChangeTeam1p1?: (v: string) => void;
  allMemberOptions?: Member[];
  partner: string;
  opp1: string;
  opp2: string;
  onChangeSlots: (next: { partner: string; opp1: string; opp2: string }) => void;
  todayMembers: Member[];
  otherMembers: Member[];
  onMemberAdded?: (member: Member) => void;
};

export default function MemberSlotPicker({
  myName,
  team1p1,
  onChangeTeam1p1,
  allMemberOptions,
  partner,
  opp1,
  opp2,
  onChangeSlots,
  todayMembers,
  otherMembers,
  onMemberAdded,
}: MemberSlotPickerProps) {
  const [manualSlot, setManualSlot] = useState<SlotKey | null>(null);
  const [editingAnchor, setEditingAnchor] = useState(false);
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [addingBusy, setAddingBusy] = useState(false);
  const [addError, setAddError] = useState("");

  // 未入力スロットがあればそこへ自動フォーカス、手動指定があれば優先
  const firstEmptySlot: SlotKey | null = !partner
    ? "partner"
    : !opp1
    ? "opp1"
    : !opp2
    ? "opp2"
    : null;

  const activeSlot: SlotKey | null = manualSlot ?? firstEmptySlot;

  function findNextEmpty(next: {
    partner: string;
    opp1: string;
    opp2: string;
  }): SlotKey | null {
    if (!next.partner) return "partner";
    if (!next.opp1) return "opp1";
    if (!next.opp2) return "opp2";
    return null;
  }

  function handleChipTap(name: string) {
    if (name === team1p1) return;

    // すでに選択済みなら解除してその枠にフォーカスを戻す
    if (partner === name) {
      onChangeSlots({ partner: "", opp1, opp2 });
      setManualSlot("partner");
      return;
    }
    if (opp1 === name) {
      onChangeSlots({ partner, opp1: "", opp2 });
      setManualSlot("opp1");
      return;
    }
    if (opp2 === name) {
      onChangeSlots({ partner, opp1, opp2: "" });
      setManualSlot("opp2");
      return;
    }

    const target = activeSlot;
    if (!target) return;

    const next = {
      partner: target === "partner" ? name : partner,
      opp1: target === "opp1" ? name : opp1,
      opp2: target === "opp2" ? name : opp2,
    };
    onChangeSlots(next);
    setManualSlot(findNextEmpty(next));
  }

  function clearSlot(slot: SlotKey) {
    const next = {
      partner: slot === "partner" ? "" : partner,
      opp1: slot === "opp1" ? "" : opp1,
      opp2: slot === "opp2" ? "" : opp2,
    };
    onChangeSlots(next);
    setManualSlot(slot);
  }

  async function handleCreateMember() {
    const trimmed = query.trim();
    if (!trimmed || addingBusy) return;
    setAddingBusy(true);
    setAddError("");
    try {
      const res = await fetch("/api/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      if (!res.ok) throw new Error();
      const created: Member = await res.json();
      onMemberAdded?.(created);
      setQuery("");
      handleChipTap(created.name);
    } catch {
      setAddError("追加できませんでした。もう一度試してください。");
    } finally {
      setAddingBusy(false);
    }
  }

  function renderChip(m: Member) {
    const isPartner = partner === m.name;
    const isOpp = opp1 === m.name || opp2 === m.name;

    let style =
      "bg-gray-800/90 hover:bg-gray-700 border-gray-700 text-gray-200";
    let badge: string | null = null;

    if (isPartner) {
      style =
        "bg-green-500/20 border-green-500 text-green-300 ring-1 ring-green-500/40";
      badge = "味方";
    } else if (isOpp) {
      style =
        "bg-sky-500/20 border-sky-500 text-sky-300 ring-1 ring-sky-500/40";
      badge = "相手";
    }

    return (
      <button
        key={m.id}
        type="button"
        onClick={() => {
          handleChipTap(m.name);
          setQuery("");
        }}
        className={`px-3 py-2 rounded-xl border text-xs sm:text-sm font-semibold transition-all active:scale-95 flex items-center gap-1.5 ${style}`}
      >
        {badge && (
          <span
            className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
              isPartner
                ? "bg-green-500/30 text-green-200"
                : "bg-sky-500/30 text-sky-200"
            }`}
          >
            {badge}
          </span>
        )}
        <span>{m.name}</span>
      </button>
    );
  }

  function renderSlotButton(
    slot: SlotKey,
    label: string,
    value: string,
    teamTone: "ally" | "opp"
  ) {
    const isActive = activeSlot === slot;
    const filledStyle =
      teamTone === "ally"
        ? "bg-green-950/40 border-green-600/50 text-green-200"
        : "bg-sky-950/40 border-sky-600/50 text-sky-200";
    const emptyStyle = isActive
      ? "bg-gray-800/90 border-green-400 text-green-300 ring-1 ring-green-400/40"
      : "bg-gray-900 border-gray-700 border-dashed text-gray-500 hover:border-gray-600";

    return (
      <div
        role="button"
        tabIndex={0}
        onClick={() => setManualSlot(slot)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setManualSlot(slot);
          }
        }}
        className={`flex-1 min-w-0 rounded-xl px-3 py-2.5 border text-left transition-all cursor-pointer flex items-center justify-between gap-1.5 ${
          value ? filledStyle : emptyStyle
        } ${isActive && value ? "ring-2 ring-green-400/60" : ""}`}
      >
        <div className="min-w-0">
          <div className="text-[10px] text-gray-400 leading-tight">{label}</div>
          <div className="text-sm font-bold truncate mt-0.5">
            {value || (isActive ? "👇 下から選ぶ" : "未選択")}
          </div>
        </div>
        {value && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              clearSlot(slot);
            }}
            aria-label={`${label}をクリア`}
            className="w-6 h-6 rounded-full bg-gray-800/80 hover:bg-gray-700 text-gray-400 hover:text-white text-xs flex items-center justify-center shrink-0"
          >
            ✕
          </button>
        )}
      </div>
    );
  }

  const selected = [team1p1, partner, opp1, opp2].filter(Boolean);
  const allMembers = [...todayMembers, ...otherMembers];
  const hasAnyChip = allMembers.length > 0;
  const trimmedQuery = query.trim();
  const suggestions = trimmedQuery
    ? searchByName(
        allMembers.filter((m) => !selected.includes(m.name)),
        trimmedQuery
      )
    : [];
  const alreadyExists = [...selected, ...allMembers.map((m) => m.name)].some(
    (name) => normalizeName(name) === normalizeName(trimmedQuery)
  );
  const visibleOthers = showAll
    ? otherMembers
    : otherMembers.slice(0, OTHER_LIMIT);

  return (
    <div className="space-y-3">
      {/* 4人スロット表示 */}
      <div className="space-y-2">
        {/* 味方チーム */}
        <div className="flex items-stretch gap-2">
          <div className="flex-1 min-w-0 rounded-xl px-3 py-2.5 border border-green-800/50 bg-green-950/25 flex items-center justify-between gap-1">
            <div className="min-w-0 flex-1">
              <div className="text-[10px] text-green-400/80 leading-tight">
                {team1p1 === myName ? "あなた" : "プレイヤー1"}
              </div>
              {editingAnchor && onChangeTeam1p1 && allMemberOptions ? (
                <select
                  value={team1p1}
                  onChange={(e) => {
                    onChangeTeam1p1(e.target.value);
                    setEditingAnchor(false);
                  }}
                  onBlur={() => setEditingAnchor(false)}
                  autoFocus
                  className="mt-0.5 w-full bg-gray-800 border border-gray-600 rounded px-1.5 py-0.5 text-xs text-white"
                >
                  {allMemberOptions
                    .filter((m) => ![partner, opp1, opp2].includes(m.name))
                    .map((m) => (
                      <option key={m.id} value={m.name}>
                        {m.name}
                      </option>
                    ))}
                </select>
              ) : (
                <div className="text-sm font-bold text-white truncate mt-0.5">
                  {team1p1}
                </div>
              )}
            </div>
            {onChangeTeam1p1 && allMemberOptions && !editingAnchor && (
              <button
                type="button"
                onClick={() => setEditingAnchor(true)}
                className="text-[10px] text-gray-500 hover:text-gray-300 px-1.5 py-0.5 rounded bg-gray-800/70 shrink-0"
              >
                変更
              </button>
            )}
          </div>
          {renderSlotButton("partner", "パートナー", partner, "ally")}
        </div>

        <div className="text-center text-[10px] font-bold text-gray-600 tracking-widest">
          VS
        </div>

        {/* 相手チーム */}
        <div className="flex items-stretch gap-2">
          {renderSlotButton("opp1", "相手1", opp1, "opp")}
          {renderSlotButton("opp2", "相手2", opp2, "opp")}
        </div>
      </div>

      {/* ワンタップ・メンバーチップ */}
      <div className="bg-gray-950/60 rounded-xl p-3 border border-gray-800/80 space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-gray-400">
            {activeSlot === "partner" && "1人目タップ → パートナーに入ります"}
            {activeSlot === "opp1" && "タップ → 相手1に入ります"}
            {activeSlot === "opp2" && "タップ → 相手2に入ります"}
            {activeSlot === null && "✓ 4人選択済み（タップで解除・入れ替え）"}
          </span>
          {(partner || opp1 || opp2) && (
            <button
              type="button"
              onClick={() => {
                onChangeSlots({ partner: "", opp1: "", opp2: "" });
                setManualSlot("partner");
              }}
              className="text-gray-500 hover:text-gray-300 text-xs shrink-0 ml-2"
            >
              クリア
            </button>
          )}
        </div>

        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setAddError("");
          }}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            // 試合フォームの送信を防ぐ。日本語変換の確定Enterでは選択しない
            e.preventDefault();
            if (e.nativeEvent.isComposing || !suggestions[0]) return;
            handleChipTap(suggestions[0].name);
            setQuery("");
          }}
          disabled={activeSlot === null}
          placeholder={
            activeSlot === null
              ? "変えたい枠をタップしてください"
              : "名前を1文字入力して検索・追加"
          }
          aria-label="メンバーを検索"
          autoComplete="off"
          enterKeyHint="done"
          className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-base text-white placeholder:text-sm placeholder:text-gray-500 focus:outline-none focus:border-green-500 disabled:opacity-50"
        />

        {trimmedQuery ? (
          <div className="space-y-2">
            {suggestions.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {suggestions.map(renderChip)}
              </div>
            ) : (
              <p className="text-xs text-gray-500">
                {alreadyExists ? "すでに選択されています" : "見つかりませんでした"}
              </p>
            )}
            {!alreadyExists && (
              <button
                type="button"
                disabled={addingBusy}
                onClick={handleCreateMember}
                className="block py-1 text-xs text-gray-400 hover:text-green-400 disabled:opacity-50 transition-colors"
              >
                {addingBusy ? "追加中..." : `＋「${trimmedQuery}」を新しいメンバーとして追加`}
              </button>
            )}
            {addError && <p className="text-xs text-red-400">{addError}</p>}
          </div>
        ) : (
          <>
            {todayMembers.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-gray-400">
                  この日の参加メンバー
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {todayMembers.map(renderChip)}
                </div>
              </div>
            )}

            {otherMembers.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-gray-400">
                  {showAll || otherMembers.length <= OTHER_LIMIT
                    ? "その他のメンバー"
                    : "よく出るメンバー"}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {visibleOthers.map(renderChip)}
                </div>
                {otherMembers.length > OTHER_LIMIT && (
                  <button
                    type="button"
                    onClick={() => setShowAll((v) => !v)}
                    className="py-1 text-xs text-gray-400 hover:text-white transition-colors"
                  >
                    {showAll
                      ? "少なく表示"
                      : `ほか${otherMembers.length - OTHER_LIMIT}人を表示`}
                  </button>
                )}
              </div>
            )}

            {!hasAnyChip && (
              <p className="text-xs text-gray-500 py-1">
                名前を入力すると、新しいメンバーを追加できます。
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
